use reqwest::{Client, Method};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

#[derive(Clone)]
pub struct SupabaseConfig {
    pub base_url: String,
    pub anon_key: String,
}

impl SupabaseConfig {
    pub fn from_env() -> Option<Self> {
        let base_url = std::env::var("SUPABASE_URL")
            .ok()
            .or_else(|| option_env!("SUPABASE_URL").map(str::to_string))?;
        let anon_key = std::env::var("SUPABASE_ANON_KEY")
            .ok()
            .or_else(|| option_env!("SUPABASE_ANON_KEY").map(str::to_string))?;
        let base_url = base_url.trim().trim_end_matches('/').to_string();
        let anon_key = anon_key.trim().to_string();
        if base_url.is_empty() || anon_key.is_empty() {
            None
        } else {
            Some(Self { base_url, anon_key })
        }
    }
}

#[derive(Clone, Default)]
struct Tokens {
    access_token: Option<String>,
    refresh_token: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredSession {
    access_token: String,
    refresh_token: String,
}

#[derive(Debug)]
pub struct SupabaseError {
    pub status: u16,
    pub message: String,
}

impl SupabaseError {
    fn new(status: u16, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    pub fn is_unauthorized(&self) -> bool {
        self.status == 401
    }
}

impl std::fmt::Display for SupabaseError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for SupabaseError {}

pub struct SupabaseClient {
    config: SupabaseConfig,
    http: Client,
    tokens: Mutex<Tokens>,
    session_path: PathBuf,
}

impl SupabaseClient {
    pub fn new(config: SupabaseConfig, session_path: PathBuf) -> Self {
        let tokens = read_stored_session(&session_path)
            .map(|session| Tokens {
                access_token: Some(session.access_token),
                refresh_token: Some(session.refresh_token),
            })
            .unwrap_or_default();
        let http = Client::builder()
            .timeout(Duration::from_secs(22))
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            config,
            http,
            tokens: Mutex::new(tokens),
            session_path,
        }
    }

    pub fn clear_session(&self) {
        if let Ok(mut tokens) = self.tokens.lock() {
            *tokens = Tokens::default();
        }
        let _ = std::fs::remove_file(&self.session_path);
    }

    pub async fn call_public(
        &self,
        method: Method,
        function: &str,
        body: Option<Value>,
    ) -> Result<Value, SupabaseError> {
        self.raw_call(method, function, body, None).await
    }

    pub async fn authorized_call(
        &self,
        method: Method,
        function: &str,
        body: Option<Value>,
    ) -> Result<Value, SupabaseError> {
        let token = self.access_token().await?;
        let result = self
            .raw_call(method.clone(), function, body.clone(), Some(token))
            .await;
        match result {
            Err(error) if error.is_unauthorized() => {
                let token = self.refresh().await?;
                self.raw_call(method, function, body, Some(token)).await
            }
            other => other,
        }
    }

    pub fn store_session(&self, data: &Value) -> Result<(), SupabaseError> {
        let session = data
            .get("session")
            .ok_or_else(|| SupabaseError::new(401, "Session absente de la réponse."))?;
        if session.is_null() {
            return Err(SupabaseError::new(
                401,
                "Compte créé, mais session absente. Connecte-toi avec ton mot de passe.",
            ));
        }
        let access_token = session
            .get("accessToken")
            .and_then(Value::as_str)
            .ok_or_else(|| SupabaseError::new(401, "Jeton d’accès absent."))?
            .to_string();
        let refresh_token = session
            .get("refreshToken")
            .and_then(Value::as_str)
            .ok_or_else(|| SupabaseError::new(401, "Jeton de rafraîchissement absent."))?
            .to_string();
        self.set_tokens(access_token, refresh_token)
    }

    async fn access_token(&self) -> Result<String, SupabaseError> {
        if let Ok(tokens) = self.tokens.lock() {
            if let Some(token) = tokens.access_token.clone() {
                return Ok(token);
            }
        }
        self.refresh().await
    }

    async fn refresh(&self) -> Result<String, SupabaseError> {
        let refresh_token = {
            let tokens = self
                .tokens
                .lock()
                .map_err(|_| SupabaseError::new(500, "Verrou de session indisponible."))?;
            tokens
                .refresh_token
                .clone()
                .ok_or_else(|| SupabaseError::new(401, "Session expirée. Reconnecte-toi."))?
        };

        let response = self
            .http
            .post(format!(
                "{}/auth/v1/token?grant_type=refresh_token",
                self.config.base_url
            ))
            .header("apikey", &self.config.anon_key)
            .header("Content-Type", "application/json")
            .json(&json!({ "refresh_token": refresh_token }))
            .send()
            .await
            .map_err(network_error)?;

        let status = response.status();
        let payload: Value = response.json().await.unwrap_or(Value::Null);
        if !status.is_success() {
            if status.as_u16() == 400 || status.as_u16() == 401 {
                self.clear_session();
            }
            let message = payload
                .get("msg")
                .or_else(|| payload.get("message"))
                .and_then(Value::as_str)
                .unwrap_or("Session expirée. Reconnecte-toi.")
                .to_string();
            return Err(SupabaseError::new(status.as_u16(), message));
        }

        let access_token = payload
            .get("access_token")
            .and_then(Value::as_str)
            .ok_or_else(|| SupabaseError::new(401, "Nouveau jeton absent."))?
            .to_string();
        let new_refresh = payload
            .get("refresh_token")
            .and_then(Value::as_str)
            .unwrap_or(&refresh_token)
            .to_string();
        self.set_tokens(access_token.clone(), new_refresh)?;
        Ok(access_token)
    }

    fn set_tokens(&self, access_token: String, refresh_token: String) -> Result<(), SupabaseError> {
        {
            let mut tokens = self
                .tokens
                .lock()
                .map_err(|_| SupabaseError::new(500, "Verrou de session indisponible."))?;
            *tokens = Tokens {
                access_token: Some(access_token.clone()),
                refresh_token: Some(refresh_token.clone()),
            };
        }
        write_stored_session(
            &self.session_path,
            &StoredSession {
                access_token,
                refresh_token,
            },
        );
        Ok(())
    }

    async fn raw_call(
        &self,
        method: Method,
        function: &str,
        body: Option<Value>,
        token: Option<String>,
    ) -> Result<Value, SupabaseError> {
        let url = format!("{}/functions/v1/{}", self.config.base_url, function);
        let bearer = token.unwrap_or_else(|| self.config.anon_key.clone());
        let mut request = self
            .http
            .request(method, url)
            .header("apikey", &self.config.anon_key)
            .header("Authorization", format!("Bearer {bearer}"))
            .header("x-app-version", env!("CARGO_PKG_VERSION"));
        if let Some(body) = body {
            request = request.json(&body);
        }
        let response = request.send().await.map_err(network_error)?;
        let status = response.status();
        let payload: Value = response.json().await.unwrap_or(Value::Null);

        let ok = payload.get("ok").and_then(Value::as_bool).unwrap_or(false);
        if !status.is_success() || !ok {
            let message = payload
                .pointer("/error/message")
                .and_then(Value::as_str)
                .unwrap_or("Le service de synchronisation a refusé la requête.")
                .to_string();
            return Err(SupabaseError::new(status.as_u16(), message));
        }

        Ok(payload.get("data").cloned().unwrap_or(Value::Null))
    }
}

fn network_error(error: reqwest::Error) -> SupabaseError {
    SupabaseError::new(
        0,
        format!("Réseau indisponible ou service injoignable : {error}"),
    )
}

fn read_stored_session(path: &Path) -> Option<StoredSession> {
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str::<StoredSession>(&raw).ok()
}

fn write_stored_session(path: &Path, session: &StoredSession) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(raw) = serde_json::to_string(session) {
        let _ = std::fs::write(path, raw);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
        }
    }
}
