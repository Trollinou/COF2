pub mod books;
pub mod io;
pub mod progression;
pub mod wizard;

use cof2_core::RulesDatabase;
use cof2_storage::StorageError;

pub use books::{get_book_challenge_questions, get_unlocked_books, verify_book_challenge};
pub use io::{
    encode_portrait_webp, load_character_file, pick_portrait_image_file, print_character_sheet,
    sanitize_default_filename, save_character_file,
};
pub use progression::{
    apply_level_up_character, calculate_armor_spell_mana_cost_character,
    calculate_level_up_hp_gain_character, check_hybrid_path_eligibility, compute_character,
    get_level_up_context_character, rollback_character_level, upgrade_character_people_revision,
    validate_character, validate_character_json,
};
pub use wizard::{
    apply_racial_defaults_character, auto_assign_stat_array_character,
    create_blank_wizard_character, create_default_character, detect_stat_array_preset,
    evaluate_point_buy, get_default_equipment_character, get_equipment_options_character,
    resolve_external_grants_character, resolve_human_diversity_choice,
    sanitize_equipment_character, sanitize_wizard_paths_character,
    select_profile_with_defaults_character, toggle_wizard_profile_path_character,
    validate_wizard_state_character,
};

/// État global partagé entre les commandes IPC Tauri.
pub struct AppState {
    pub rules: &'static RulesDatabase,
}

/// Erreur IPC structurée exposée à la WebView via `tauri-specta`.
#[derive(Debug, PartialEq, Eq, serde::Serialize, specta::Type, thiserror::Error)]
#[serde(tag = "kind", content = "message")]
pub enum IpcError {
    #[error("Opération annulée par l'utilisateur")]
    Cancelled,
    #[error("Extension de fichier non autorisée : {0}")]
    InvalidExtension(String),
    #[error("Fichier introuvable : {0}")]
    NotFound(String),
    #[error("Fichier trop volumineux : {0}")]
    FileTooLarge(String),
    #[error("Erreur de lecture/écriture : {0}")]
    Io(String),
    #[error("Erreur de format ou de fiche invalide : {0}")]
    InvalidFormat(String),
    #[error("Erreur du moteur de règles : {0}")]
    Rules(String),
    #[error("Erreur fenêtre/impression : {0}")]
    Window(String),
}

impl From<StorageError> for IpcError {
    fn from(err: StorageError) -> Self {
        match err {
            StorageError::InvalidExtension(ext) => Self::InvalidExtension(ext),
            StorageError::NotFound(path) => Self::NotFound(path),
            StorageError::FileTooLarge { size, max } => {
                Self::FileTooLarge(format!("{size} octets (maximum autorisé : {max} octets)"))
            }
            StorageError::Io(e) => Self::Io(e.to_string()),
            StorageError::Serialization(e) => Self::InvalidFormat(e.to_string()),
            StorageError::InvalidRecord(msg) => Self::InvalidFormat(msg),
        }
    }
}
