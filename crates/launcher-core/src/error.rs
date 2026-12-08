use thiserror::Error;

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("erreur base de données : {0}")]
    Database(#[from] rusqlite::Error),

    #[error("erreur d'entrée/sortie : {0}")]
    Io(#[from] std::io::Error),

    #[error("erreur JSON : {0}")]
    Json(#[from] serde_json::Error),

    #[error("erreur image : {0}")]
    Image(#[from] image::ImageError),

    #[error("élément introuvable : {0}")]
    NotFound(String),

    #[error("jeu déjà présent dans la bibliothèque (id existant : {existing_id})")]
    Duplicate { existing_id: String },

    #[error("cible de lancement invalide : {0}")]
    InvalidTarget(String),

    #[error("non pris en charge sur cette plateforme : {0}")]
    UnsupportedPlatform(String),

    #[error("le premier lancement doit être confirmé avant d'exécuter un binaire tiers")]
    FirstLaunchNotConfirmed,

    #[error("opération annulée")]
    Cancelled,

    #[error("délai de scan dépassé")]
    Timeout,

    #[error("entrée invalide : {0}")]
    InvalidInput(String),
}

pub type CoreResult<T> = std::result::Result<T, CoreError>;
