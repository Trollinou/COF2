#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Initialisation avant le démarrage du runtime Tauri (mono-thread, préparation Rust 2024).
    #[cfg(target_os = "macos")]
    if std::env::var("AppleLanguages").is_err() {
        std::env::set_var("AppleLanguages", "(\"fr-FR\", \"fr\")");
    }

    #[cfg(target_os = "windows")]
    if std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_err() {
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--lang=fr-FR");
    }

    cof2_desktop_lib::run()
}

#[cfg(test)]
mod tests {
    use cof2_core::RulesDatabase;
    use cof2_desktop_lib::commands::{sanitize_default_filename, validate_character_json, IpcError};
    use cof2_desktop_lib::{render_bindings, resolve_bindings_path, specta_builder};
    use cof2_storage::{StorageError, MAX_CHARACTER_FILE_BYTES};

    #[test]
    fn export_typescript_bindings() {
        let rendered = render_bindings(&specta_builder())
            .expect("Failed to render TypeScript bindings")
            .replace("\r\n", "\n");
        let target = resolve_bindings_path();
        let existing = std::fs::read_to_string(&target)
            .expect("Failed to read src/bindings.ts")
            .replace("\r\n", "\n");
        assert_eq!(
            existing, rendered,
            "src/bindings.ts est désynchronisé ; exécutez `cargo run -p cof2-desktop -- --export-bindings`"
        );
    }

    #[test]
    fn sanitize_default_filename_strips_traversal_and_falls_back() {
        assert_eq!(sanitize_default_filename("../../etc/passwd"), "passwd.cof2");
        assert_eq!(
            sanitize_default_filename("..\\..\\etc\\passwd"),
            "passwd.cof2"
        );
        assert_eq!(
            sanitize_default_filename("/tmp/malicious/hero_niv3.cof2"),
            "hero_niv3.cof2"
        );
        assert_eq!(sanitize_default_filename("hero.json"), "hero.json");
        assert_eq!(sanitize_default_filename("hero:<>|?*.cof2"), "hero.cof2");
        assert_eq!(sanitize_default_filename("CON"), "personnage.cof2");
        assert_eq!(sanitize_default_filename("nul.cof2"), "personnage.cof2");
        assert_eq!(sanitize_default_filename("   "), "personnage.cof2");
        assert_eq!(sanitize_default_filename(".."), "personnage.cof2");
        assert_eq!(sanitize_default_filename("..."), "personnage.cof2");
        assert_eq!(
            sanitize_default_filename("Éléonore_niv2.cof2"),
            "Éléonore_niv2.cof2"
        );
    }

    #[test]
    fn validate_character_rejects_oversized_payload() {
        let rules = RulesDatabase::global().expect("rules should load");
        let oversized = " ".repeat((MAX_CHARACTER_FILE_BYTES as usize) + 1);
        let result = validate_character_json(&oversized, rules);
        assert!(matches!(result, Err(IpcError::FileTooLarge(_))));
    }

    #[test]
    fn storage_error_maps_to_typed_ipc_error() {
        assert_eq!(
            IpcError::from(StorageError::InvalidExtension(".txt".into())),
            IpcError::InvalidExtension(".txt".into())
        );
        assert_eq!(
            IpcError::from(StorageError::NotFound("hero.cof2".into())),
            IpcError::NotFound("hero.cof2".into())
        );
        assert_eq!(
            IpcError::from(StorageError::FileTooLarge {
                size: 11_000_000,
                max: 10_485_760
            }),
            IpcError::FileTooLarge(
                "11000000 octets (maximum autorisé : 10485760 octets)".into()
            )
        );
        assert_eq!(
            IpcError::from(StorageError::InvalidRecord("id manquant".into())),
            IpcError::InvalidFormat("id manquant".into())
        );
    }
}
