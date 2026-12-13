use super::{AppState, IpcError};
use cof2_core::{
    validate_and_migrate_record, CharacterRecord, ComputedCharacterSheet, RulesDatabase,
    RulesEngine,
};
use cof2_storage::CharacterStorage;
use std::path::Path;
use tauri::State;
use tauri_plugin_dialog::DialogExt;

const DEFAULT_CHARACTER_FILENAME: &str = "personnage.cof2";

const WINDOWS_FORBIDDEN_CHARS: [char; 9] = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];

const WINDOWS_RESERVED_NAMES: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Neutralise les traversées de répertoires et caractères invalides dans un nom de fichier proposé par la WebView.
pub fn sanitize_default_filename(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return DEFAULT_CHARACTER_FILENAME.to_string();
    }

    let Some(segment) = trimmed
        .split(['/', '\\'])
        .rfind(|part| !part.is_empty())
    else {
        return DEFAULT_CHARACTER_FILENAME.to_string();
    };

    let filtered: String = segment
        .chars()
        .filter(|c| !c.is_control() && !WINDOWS_FORBIDDEN_CHARS.contains(c))
        .collect();
    let clean = filtered.trim().trim_end_matches('.').trim();

    if clean.is_empty() || clean == "." || clean == ".." {
        return DEFAULT_CHARACTER_FILENAME.to_string();
    }

    let stem = clean.split('.').next().unwrap_or("");
    if WINDOWS_RESERVED_NAMES
        .iter()
        .any(|reserved| stem.eq_ignore_ascii_case(reserved))
    {
        return DEFAULT_CHARACTER_FILENAME.to_string();
    }

    let has_valid_ext = Path::new(clean)
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("cof2") || ext.eq_ignore_ascii_case("json"));

    if has_valid_ext {
        clean.to_string()
    } else {
        format!("{clean}.cof2")
    }
}

/// Ouvre le dialogue natif d'enregistrement côté Rust et sauvegarde atomiquement la fiche avec copie `.bak`.
#[tauri::command]
#[specta::specta]
pub async fn save_character_file(
    app: tauri::AppHandle,
    record: CharacterRecord,
    default_filename: String,
) -> Result<String, IpcError> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_name = sanitize_default_filename(&default_filename);
        let selected = app
            .dialog()
            .file()
            .set_title("Sauvegarder le personnage COF2")
            .add_filter("Personnage COF2 (*.cof2, *.json)", &["cof2", "json"])
            .set_file_name(&safe_name)
            .blocking_save_file();

        let file_path = selected.ok_or(IpcError::Cancelled)?;
        let path = file_path
            .into_path()
            .map_err(|e| IpcError::Io(e.to_string()))?;

        CharacterStorage::validate_character_extension(&path)?;
        CharacterStorage::save_atomic_with_backup(&path, &record)?;
        Ok(path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| IpcError::Io(e.to_string()))?
}

#[tauri::command]
#[specta::specta]
pub fn print_character_sheet(window: tauri::WebviewWindow) -> Result<(), IpcError> {
    window.print().map_err(|e| IpcError::Window(e.to_string()))
}

/// Ouvre le dialogue natif de sélection côté Rust, charge la fiche `.cof2`/`.json` et calcule ses statistiques.
#[tauri::command]
#[specta::specta]
pub async fn load_character_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<ComputedCharacterSheet, IpcError> {
    let rules: &'static RulesDatabase = state.rules;
    tauri::async_runtime::spawn_blocking(move || {
        let selected = app
            .dialog()
            .file()
            .set_title("Ouvrir un personnage COF2")
            .add_filter("Personnage COF2 (*.cof2, *.json)", &["cof2", "json"])
            .blocking_pick_file();

        let file_path = selected.ok_or(IpcError::Cancelled)?;
        let path = file_path
            .into_path()
            .map_err(|e| IpcError::Io(e.to_string()))?;

        CharacterStorage::validate_character_extension(&path)?;
        let raw = CharacterStorage::load_raw_json(&path)?;
        let validated = validate_and_migrate_record(&raw, rules);
        RulesEngine::compute_sheet(&validated.character, rules)
            .map_err(|e| IpcError::Rules(e.to_string()))
    })
    .await
    .map_err(|e| IpcError::Io(e.to_string()))?
}
