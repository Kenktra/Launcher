use serde::Serialize;

#[cfg(feature = "host-test")]
use std::io::{Read, Write};
#[cfg(feature = "host-test")]
use std::net::{TcpListener, TcpStream};
#[cfg(feature = "host-test")]
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(feature = "host-test")]
use std::sync::{Arc, Mutex};
#[cfg(feature = "host-test")]
use std::thread::{self, JoinHandle};
#[cfg(feature = "host-test")]
use std::time::Duration;
#[cfg(feature = "host-test")]
use tauri::State;

#[cfg(feature = "host-test")]
const HOST_PORT: u16 = 47_800;
#[cfg(not(feature = "host-test"))]
const HOST_DISABLED: &str = "Le host test n'est pas actif dans cette version de Game Launcher.";
#[cfg(feature = "host-test")]
const LOCK_ERROR: &str = "L'état du host est indisponible.";

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatus {
    pub running: bool,
    pub port: Option<u16>,
    pub url: Option<String>,
    pub password: Option<String>,
    pub code_used: bool,
}

#[cfg(feature = "host-test")]
#[derive(Clone)]
pub struct HostState {
    inner: Arc<Mutex<HostInner>>,
}

#[cfg(feature = "host-test")]
impl Default for HostState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(HostInner::default())),
        }
    }
}

#[cfg(feature = "host-test")]
#[derive(Default)]
struct HostInner {
    running: bool,
    port: Option<u16>,
    url: Option<String>,
    password: Option<String>,
    session: Option<Arc<HostSession>>,
    stop: Option<Arc<AtomicBool>>,
    thread: Option<JoinHandle<()>>,
}

#[cfg(feature = "host-test")]
struct HostSession {
    password: String,
    token: String,
    port: u16,
    used: AtomicBool,
}

#[cfg(feature = "host-test")]
impl HostState {
    pub fn status(&self) -> HostStatus {
        self.inner
            .lock()
            .map(|inner| status_from(&inner))
            .unwrap_or_default()
    }

    pub fn is_running(&self) -> bool {
        self.inner
            .lock()
            .map(|inner| inner.running)
            .unwrap_or(false)
    }

    pub fn start(&self) -> Result<HostStatus, String> {
        let mut inner = self.inner.lock().map_err(|_| LOCK_ERROR.to_string())?;
        if inner.running {
            return Ok(status_from(&inner));
        }

        let listener = match TcpListener::bind(("127.0.0.1", HOST_PORT)) {
            Ok(listener) => listener,
            Err(_) => TcpListener::bind(("127.0.0.1", 0))
                .map_err(|error| format!("Impossible de démarrer le host local : {error}"))?,
        };
        listener
            .set_nonblocking(true)
            .map_err(|error| format!("Impossible de préparer le host local : {error}"))?;
        let port = listener
            .local_addr()
            .map_err(|error| format!("Impossible de lire l'adresse du host : {error}"))?
            .port();

        let password = new_code();
        let session = Arc::new(HostSession {
            password: password.clone(),
            token: uuid::Uuid::new_v4().to_string(),
            port,
            used: AtomicBool::new(false),
        });
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = Arc::clone(&stop);
        let thread_session = Arc::clone(&session);
        let thread = thread::spawn(move || serve(listener, thread_stop, thread_session));

        inner.running = true;
        inner.port = Some(port);
        inner.url = Some(format!("http://127.0.0.1:{port}/"));
        inner.password = Some(password);
        inner.session = Some(Arc::clone(&session));
        inner.stop = Some(stop);
        inner.thread = Some(thread);
        Ok(status_from(&inner))
    }

    pub fn stop(&self) -> Result<HostStatus, String> {
        let (stop, thread) = {
            let mut inner = self.inner.lock().map_err(|_| LOCK_ERROR.to_string())?;
            if !inner.running {
                return Ok(HostStatus::default());
            }
            inner.running = false;
            inner.port = None;
            inner.url = None;
            inner.password = None;
            inner.session = None;
            (inner.stop.take(), inner.thread.take())
        };

        if let Some(stop) = stop {
            stop.store(true, Ordering::Relaxed);
        }
        if let Some(thread) = thread {
            let _ = thread.join();
        }
        Ok(HostStatus::default())
    }
}

#[cfg(feature = "host-test")]
fn status_from(inner: &HostInner) -> HostStatus {
    HostStatus {
        running: inner.running,
        port: inner.port,
        url: inner.url.clone(),
        password: inner.password.clone(),
        code_used: inner
            .session
            .as_ref()
            .map(|session| session.used.load(Ordering::Relaxed))
            .unwrap_or(false),
    }
}

#[cfg(feature = "host-test")]
fn new_code() -> String {
    let value = uuid::Uuid::new_v4().simple().to_string();
    value[..6].to_ascii_uppercase()
}

#[cfg(feature = "host-test")]
fn serve(listener: TcpListener, stop: Arc<AtomicBool>, session: Arc<HostSession>) {
    while !stop.load(Ordering::Relaxed) {
        match listener.accept() {
            Ok((stream, _)) => {
                let session = Arc::clone(&session);
                thread::spawn(move || {
                    let _ = handle_client(stream, &session);
                });
            }
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                thread::sleep(Duration::from_millis(50));
            }
            Err(_) => break,
        }
    }
}

#[cfg(feature = "host-test")]
fn handle_client(mut stream: TcpStream, session: &HostSession) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(2)))?;
    stream.set_write_timeout(Some(Duration::from_secs(2)))?;

    let mut buffer = Vec::new();
    let mut chunk = [0u8; 2048];
    let mut expected: Option<(usize, usize)> = None;
    loop {
        let read = stream.read(&mut chunk)?;
        if read == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..read]);
        if buffer.len() > 16_384 {
            break;
        }
        if expected.is_none() {
            if let Some(position) = find_header_end(&buffer) {
                let head = String::from_utf8_lossy(&buffer[..position]);
                expected = Some((position + 4, content_length(&head)));
            }
        }
        if let Some((start, length)) = expected {
            if buffer.len() >= start + length {
                break;
            }
        }
    }

    let header_end = find_header_end(&buffer);
    let (head, body) = match header_end {
        Some(position) => (
            String::from_utf8_lossy(&buffer[..position]).to_string(),
            String::from_utf8_lossy(buffer.get(position + 4..).unwrap_or(&[])).to_string(),
        ),
        None => (String::from_utf8_lossy(&buffer).to_string(), String::new()),
    };

    let mut lines = head.lines();
    let request_line = lines.next().unwrap_or_default();
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or_default();
    let path = parts.next().unwrap_or("/");
    let mut host_header = "";
    let mut cookie_header = "";
    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            let value = value.trim();
            if name.eq_ignore_ascii_case("host") {
                host_header = value;
            } else if name.eq_ignore_ascii_case("cookie") {
                cookie_header = value;
            }
        }
    }

    let expected_host = format!("127.0.0.1:{}", session.port);
    let localhost_host = format!("localhost:{}", session.port);
    let valid_host = host_header.eq_ignore_ascii_case(&expected_host)
        || host_header.eq_ignore_ascii_case(&localhost_host);
    if !valid_host {
        return write_response(&mut stream, "403 Forbidden", &page_forbidden(), None);
    }

    let authorized = cookie_header
        .split(';')
        .any(|part| part.trim().strip_prefix("gl_host=") == Some(session.token.as_str()));
    let used = session.used.load(Ordering::Relaxed);
    let used_message =
        "Ce code a déjà été utilisé. Arrête et redémarre le host pour en obtenir un nouveau.";

    if method == "GET" && path == "/" {
        if authorized {
            write_response(&mut stream, "200 OK", &page_running(session.port), None)
        } else if used {
            write_response(
                &mut stream,
                "200 OK",
                &page_login(Some(used_message)),
                None,
            )
        } else {
            write_response(&mut stream, "200 OK", &page_login(None), None)
        }
    } else if method == "POST" && path == "/unlock" {
        let provided = body
            .split('&')
            .find_map(|pair| pair.strip_prefix("code="))
            .unwrap_or("")
            .to_ascii_uppercase();
        if provided != session.password {
            thread::sleep(Duration::from_millis(300));
            write_response(
                &mut stream,
                "401 Unauthorized",
                &page_login(Some("Code incorrect.")),
                None,
            )
        } else if session
            .used
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            write_response(
                &mut stream,
                "410 Gone",
                &page_login(Some(used_message)),
                None,
            )
        } else {
            let cookie = format!(
                "gl_host={}; HttpOnly; SameSite=Strict; Path=/",
                session.token
            );
            redirect(&mut stream, "/", &cookie)
        }
    } else if method == "GET" && path == "/favicon.ico" {
        stream.write_all(b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
    } else {
        write_response(&mut stream, "404 Not Found", &page_not_found(), None)
    }
}

#[cfg(feature = "host-test")]
fn find_header_end(buffer: &[u8]) -> Option<usize> {
    buffer
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
}

#[cfg(feature = "host-test")]
fn content_length(head: &str) -> usize {
    head.lines()
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            if name.eq_ignore_ascii_case("content-length") {
                value.trim().parse::<usize>().ok()
            } else {
                None
            }
        })
        .unwrap_or(0)
}

#[cfg(feature = "host-test")]
fn write_response(
    stream: &mut TcpStream,
    status: &str,
    body: &str,
    cookie: Option<&str>,
) -> std::io::Result<()> {
    let mut response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'\r\nConnection: close\r\n",
        body.len()
    );
    if let Some(cookie) = cookie {
        response.push_str(&format!("Set-Cookie: {cookie}\r\n"));
    }
    response.push_str("\r\n");
    response.push_str(body);
    stream.write_all(response.as_bytes())
}

#[cfg(feature = "host-test")]
fn redirect(stream: &mut TcpStream, location: &str, cookie: &str) -> std::io::Result<()> {
    let response = format!(
        "HTTP/1.1 303 See Other\r\nLocation: {location}\r\nSet-Cookie: {cookie}\r\nContent-Length: 0\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
    );
    stream.write_all(response.as_bytes())
}

#[cfg(feature = "host-test")]
fn page_login(error: Option<&str>) -> String {
    let error_html = error
        .map(|message| format!(r#"<p class="error">{message}</p>"#))
        .unwrap_or_default();
    r#"<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Game Launcher — Host test</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0b0d12; color: #e8ecf3; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
main { width: min(100%, 420px); border: 1px solid rgba(255,255,255,.14); border-radius: 18px; padding: 28px; background: #141821; box-shadow: 0 24px 80px rgba(0,0,0,.45); }
.tag { margin: 0 0 12px; color: #8fa3bf; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
h1 { margin: 0; font-size: 26px; letter-spacing: -.02em; }
.lead { margin: 10px 0 20px; color: #aeb9c9; font-size: 14px; line-height: 1.55; }
label { display: block; margin-bottom: 6px; color: #aeb9c9; font-size: 12px; }
input { width: 100%; border: 1px solid rgba(255,255,255,.16); border-radius: 10px; padding: 12px 14px; background: #0b0e14; color: #e8ecf3; font: inherit; font-size: 18px; letter-spacing: .18em; text-transform: uppercase; outline: none; }
input:focus { border-color: #7aa7ff; }
button { width: 100%; margin-top: 12px; border: 0; border-radius: 10px; padding: 12px 14px; background: #7aa7ff; color: #08111f; font: inherit; font-weight: 700; cursor: pointer; }
button:hover { background: #9bbcff; }
.error { margin: 0 0 12px; border: 1px solid rgba(255,120,120,.3); border-radius: 10px; padding: 9px 11px; background: rgba(255,120,120,.1); color: #ffc6c6; font-size: 12px; }
.note { margin: 18px 0 0; color: #7f8da1; font-size: 11px; line-height: 1.5; }
</style>
</head>
<body>
<main>
<p class="tag">Version test · Windows 11</p>
<h1>Host test</h1>
<p class="lead">Entre le code affiché dans <strong>Game Launcher Host Test</strong>.</p>
__ERROR__
<form method="post" action="/unlock">
<label for="code">Code à usage unique</label>
<input id="code" name="code" autocomplete="off" maxlength="6" required autofocus>
<button type="submit">Ouvrir le host</button>
</form>
<p class="note">Cette page est servie uniquement sur cet ordinateur (127.0.0.1). Le code est à usage unique : après la connexion, arrête et redémarre le host pour en obtenir un nouveau.</p>
</main>
</body>
</html>"#
        .replace("__ERROR__", &error_html)
}

#[cfg(feature = "host-test")]
fn page_running(port: u16) -> String {
    r#"<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Game Launcher — Host actif</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0b0d12; color: #e8ecf3; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
main { width: min(100%, 460px); border: 1px solid rgba(255,255,255,.14); border-radius: 18px; padding: 28px; background: #141821; box-shadow: 0 24px 80px rgba(0,0,0,.45); }
.tag { margin: 0 0 12px; color: #8fe0b0; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
h1 { margin: 0; font-size: 26px; letter-spacing: -.02em; }
.lead { margin: 10px 0 20px; color: #aeb9c9; font-size: 14px; line-height: 1.55; }
.box { display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid rgba(255,255,255,.14); border-radius: 12px; padding: 14px; background: #0b0e14; }
.box span { color: #8fa3bf; font-size: 12px; }
code { color: #e8ecf3; font-family: ui-monospace, "Cascadia Code", monospace; font-size: 14px; }
.note { margin: 18px 0 0; color: #7f8da1; font-size: 11px; line-height: 1.5; }
</style>
</head>
<body>
<main>
<p class="tag">Host actif · test local</p>
<h1>Le host test fonctionne.</h1>
<p class="lead">Ce PC est le host. Cette page est servie uniquement sur cet ordinateur. Aucun autre PC ne peut se connecter.</p>
<div class="box"><span>Adresse locale</span><code>127.0.0.1:__PORT__</code></div>
<p class="note">Le code a déjà été utilisé pour cette session. Utilise le bouton Arrêter dans Game Launcher Host Test pour couper le host et générer un nouveau code.</p>
</main>
</body>
</html>"#
        .replace("__PORT__", &port.to_string())
}

#[cfg(feature = "host-test")]
fn page_forbidden() -> String {
    r#"<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Accès refusé</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8ecf3;font-family:system-ui,sans-serif">
<main><h1>Accès refusé</h1><p>Cette page répond seulement à l'adresse locale du host.</p></main>
</body>
</html>"#
        .to_string()
}

#[cfg(feature = "host-test")]
fn page_not_found() -> String {
    r#"<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page inconnue</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8ecf3;font-family:system-ui,sans-serif">
<main><h1>Page inconnue</h1><p>Cette page n'existe pas sur le host test.</p></main>
</body>
</html>"#
        .to_string()
}

#[cfg(feature = "host-test")]
#[tauri::command]
pub async fn host_start(state: State<'_, HostState>) -> Result<HostStatus, String> {
    let state = state.inner().clone();
    tokio::task::spawn_blocking(move || state.start())
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(feature = "host-test")]
#[tauri::command]
pub async fn host_stop(state: State<'_, HostState>) -> Result<HostStatus, String> {
    let state = state.inner().clone();
    tokio::task::spawn_blocking(move || state.stop())
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(feature = "host-test")]
#[tauri::command]
pub async fn host_status(state: State<'_, HostState>) -> Result<HostStatus, String> {
    Ok(state.status())
}

#[cfg(all(feature = "host-test", target_os = "windows"))]
#[tauri::command]
pub async fn host_open(state: State<'_, HostState>) -> Result<(), String> {
    let state = state.inner().clone();
    tokio::task::spawn_blocking(move || {
        let status = state.status();
        let url = status
            .url
            .ok_or_else(|| "Le host n'est pas démarré.".to_string())?;
        std::process::Command::new("explorer.exe")
            .arg(&url)
            .spawn()
            .map_err(|error| error.to_string())?;
        Ok(())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(all(feature = "host-test", not(target_os = "windows")))]
#[tauri::command]
pub async fn host_open(_state: State<'_, HostState>) -> Result<(), String> {
    Err("L'ouverture du host test est disponible seulement sous Windows.".to_string())
}

#[cfg(not(feature = "host-test"))]
#[tauri::command]
pub async fn host_start() -> Result<HostStatus, String> {
    Err(HOST_DISABLED.to_string())
}

#[cfg(not(feature = "host-test"))]
#[tauri::command]
pub async fn host_stop() -> Result<HostStatus, String> {
    Err(HOST_DISABLED.to_string())
}

#[cfg(not(feature = "host-test"))]
#[tauri::command]
pub async fn host_status() -> Result<HostStatus, String> {
    Err(HOST_DISABLED.to_string())
}

#[cfg(not(feature = "host-test"))]
#[tauri::command]
pub async fn host_open() -> Result<(), String> {
    Err(HOST_DISABLED.to_string())
}

#[cfg(feature = "host-test")]
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::TrayIconBuilder;
    use tauri::Manager;

    app.manage(HostState::default());

    let show = MenuItem::with_id(app, "host-test-show", "Afficher", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "host-test-stop", "Arrêter le host", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "host-test-quit", "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &stop, &quit])?;

    let mut tray = TrayIconBuilder::with_id("host-test-tray")
        .tooltip("Game Launcher Host Test")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "host-test-show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "host-test-stop" => {
                if let Some(state) = app.try_state::<HostState>() {
                    let _ = state.stop();
                }
            }
            "host-test-quit" => {
                if let Some(state) = app.try_state::<HostState>() {
                    let _ = state.stop();
                }
                app.exit(0);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    let _tray = tray.build(app)?;
    Ok(())
}

#[cfg(feature = "host-test")]
pub fn handle_window_event<R: tauri::Runtime>(
    window: &tauri::Window<R>,
    event: &tauri::WindowEvent,
) {
    use tauri::Manager;

    if window.label() != "main" {
        return;
    }
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        let running = window
            .app_handle()
            .try_state::<HostState>()
            .map(|state| state.is_running())
            .unwrap_or(false);
        if running {
            api.prevent_close();
            let _ = window.hide();
        }
    }
}
