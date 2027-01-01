use super::{AppState, IpcError};
use cof2_core::{
    validate_and_migrate_record, CharacterRecord, ComputedCharacterSheet, RulesDatabase,
    RulesEngine,
};
use cof2_storage::CharacterStorage;
use std::io::Read;
use std::path::Path;
use tauri::State;
use tauri_plugin_clipboard_manager::ClipboardExt;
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

    let Some(segment) = trimmed.split(['/', '\\']).rfind(|part| !part.is_empty()) else {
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
    mut record: CharacterRecord,
    default_filename: String,
) -> Result<String, IpcError> {
    tauri::async_runtime::spawn_blocking(move || {
        record.stamp_export_metadata();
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

/// Sérialise la fiche en JSON compact sans portrait et l'écrit dans le presse-papiers système.
#[tauri::command]
#[specta::specta]
pub fn copy_character_json_to_clipboard(
    app: tauri::AppHandle,
    record: CharacterRecord,
) -> Result<(), IpcError> {
    let compact_json = cof2_core::serialize_character_for_clipboard(&record)
        .map_err(|e| IpcError::InvalidFormat(e.to_string()))?;
    app.clipboard()
        .write_text(compact_json)
        .map_err(|e| IpcError::Io(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub fn print_character_sheet(window: tauri::WebviewWindow) -> Result<(), IpcError> {
    window.print().map_err(|e| IpcError::Window(e.to_string()))
}

/// Résultat complet d'un chargement de fichier personnage (fiche calculée + éventuels avertissements de migration).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct LoadedCharacterResult {
    pub sheet: ComputedCharacterSheet,
    pub warnings: Vec<String>,
}

/// Encode un tampon RGBA8 (base64) en Data URI WebP lossy (canal alpha préservé, `<= 512 Kio`).
#[tauri::command]
#[specta::specta]
pub async fn encode_portrait_webp(
    rgba_base64: String,
    width: u32,
    height: u32,
) -> Result<String, IpcError> {
    tauri::async_runtime::spawn_blocking(move || {
        cof2_core::encode_portrait_rgba_base64_to_data_uri(&rgba_base64, width, height).map_err(
            |err| match err {
                cof2_core::PortraitError::TooLarge => IpcError::FileTooLarge(err.to_string()),
                other => IpcError::InvalidFormat(other.to_string()),
            },
        )
    })
    .await
    .map_err(|e| IpcError::Io(e.to_string()))?
}

/// Ouvre le dialogue natif filtré aux formats d'image autorisés et retourne son contenu en Data URI.
#[tauri::command]
#[specta::specta]
pub async fn pick_portrait_image_file(app: tauri::AppHandle) -> Result<String, IpcError> {
    tauri::async_runtime::spawn_blocking(move || {
        let selected = app
            .dialog()
            .file()
            .set_title("Choisir un portrait")
            .add_filter(
                "Images (*.png, *.jpg, *.jpeg, *.webp, *.gif, *.avif)",
                cof2_core::PORTRAIT_SOURCE_EXTENSIONS,
            )
            .blocking_pick_file();

        let file_path = selected.ok_or(IpcError::Cancelled)?;
        let path = file_path
            .into_path()
            .map_err(|e| IpcError::Io(e.to_string()))?;

        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
        let mime = cof2_core::source_image_mime_for_extension(ext).ok_or_else(|| {
            IpcError::InvalidExtension(format!(
                "Format d'image non autorisé (.{ext}). Utilisez PNG, JPEG, WebP, GIF ou AVIF."
            ))
        })?;

        let file = std::fs::File::open(&path).map_err(|e| IpcError::Io(e.to_string()))?;
        let metadata = file.metadata().map_err(|e| IpcError::Io(e.to_string()))?;
        if !metadata.is_file() {
            return Err(IpcError::InvalidFormat(
                "Le chemin sélectionné n'est pas un fichier régulier.".to_string(),
            ));
        }

        let limit = (cof2_core::MAX_PORTRAIT_SOURCE_BYTES as u64).saturating_add(1);
        let mut bytes = Vec::new();
        file.take(limit)
            .read_to_end(&mut bytes)
            .map_err(|e| IpcError::Io(e.to_string()))?;

        if bytes.is_empty() {
            return Err(IpcError::InvalidFormat(
                "Le fichier image sélectionné est vide.".to_string(),
            ));
        }
        if bytes.len() > cof2_core::MAX_PORTRAIT_SOURCE_BYTES {
            return Err(IpcError::FileTooLarge(
                "L'image dépasse la taille maximale autorisée (10 Mo).".to_string(),
            ));
        }

        cof2_core::validate_source_image_bytes(&bytes, mime).map_err(|err| match err {
            cof2_core::PortraitError::SourceTooLarge => IpcError::FileTooLarge(err.to_string()),
            other => IpcError::InvalidFormat(other.to_string()),
        })?;

        Ok(cof2_core::encode_source_image_data_uri(&bytes, mime))
    })
    .await
    .map_err(|e| IpcError::Io(e.to_string()))?
}

/// Ouvre le dialogue natif de sélection côté Rust, charge la fiche `.cof2`/`.json` et calcule ses statistiques.
#[tauri::command]
#[specta::specta]
pub async fn load_character_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<LoadedCharacterResult, IpcError> {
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
        if validated.is_fatal {
            let reason = if validated.warnings.is_empty() {
                "Fichier de personnage COF2 invalide.".to_string()
            } else {
                validated.warnings.join(" ")
            };
            return Err(IpcError::InvalidFormat(reason));
        }
        let sheet = RulesEngine::compute_sheet(&validated.character, rules)
            .map_err(|e| IpcError::Rules(e.to_string()))?;
        Ok(LoadedCharacterResult {
            sheet,
            warnings: validated.warnings,
        })
    })
    .await
    .map_err(|e| IpcError::Io(e.to_string()))?
}
