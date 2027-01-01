pub mod commands;

use cof2_core::RulesDatabase;
use commands::AppState;
use std::path::{Path, PathBuf};
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::Emitter;

pub fn specta_builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![
        commands::wizard::create_default_character,
        commands::wizard::create_blank_wizard_character,
        commands::wizard::apply_racial_defaults_character,
        commands::wizard::evaluate_point_buy,
        commands::wizard::detect_stat_array_preset,
        commands::wizard::resolve_human_diversity_choice,
        commands::wizard::get_equipment_options_character,
        commands::wizard::get_default_equipment_character,
        commands::wizard::sanitize_equipment_character,
        commands::wizard::sanitize_wizard_paths_character,
        commands::wizard::select_profile_with_defaults_character,
        commands::wizard::toggle_wizard_profile_path_character,
        commands::wizard::auto_assign_stat_array_character,
        commands::progression::get_level_up_context_character,
        commands::progression::calculate_level_up_hp_gain_character,
        commands::progression::calculate_armor_spell_mana_cost_character,
        commands::progression::check_hybrid_path_eligibility,
        commands::wizard::validate_wizard_state_character,
        commands::wizard::resolve_external_grants_character,
        commands::progression::validate_character,
        commands::progression::compute_character,
        commands::progression::apply_level_up_character,
        commands::progression::rollback_character_level,
        commands::progression::upgrade_character_people_revision,
        commands::books::get_book_challenge_questions,
        commands::books::verify_book_challenge,
        commands::books::get_unlocked_books,
        commands::io::save_character_file,
        commands::io::load_character_file,
        commands::io::copy_character_json_to_clipboard,
        commands::io::print_character_sheet,
        commands::io::encode_portrait_webp,
        commands::io::pick_portrait_image_file
    ])
}

/// Génère le code TypeScript des bindings IPC en mémoire.
pub fn render_bindings(builder: &tauri_specta::Builder<tauri::Wry>) -> Result<String, String> {
    builder
        .export_str(specta_typescript::Typescript::default())
        .map_err(|e| e.to_string())
}

fn export_bindings_if_changed(
    builder: &tauri_specta::Builder<tauri::Wry>,
    target: &Path,
) -> Result<(), String> {
    let generated = render_bindings(builder)?;
    let existing = std::fs::read_to_string(target).ok();
    let normalized_generated = generated.replace("\r\n", "\n");
    let matches_existing = existing
        .as_deref()
        .is_some_and(|content| content.replace("\r\n", "\n") == normalized_generated);

    if !matches_existing {
        std::fs::write(target, generated).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn build_app_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    #[cfg_attr(not(target_os = "macos"), allow(unused_mut))]
    let mut menu_builder = MenuBuilder::new(app);

    #[cfg(target_os = "macos")]
    {
        let app_menu = SubmenuBuilder::new(app, "Le Grimoire d'Osgild")
            .item(&PredefinedMenuItem::about(
                app,
                Some("À propos du Grimoire d'Osgild"),
                None,
            )?)
            .separator()
            .item(&PredefinedMenuItem::services(app, Some("Services"))?)
            .separator()
            .item(&PredefinedMenuItem::hide(
                app,
                Some("Masquer Le Grimoire d'Osgild"),
            )?)
            .item(&PredefinedMenuItem::hide_others(
                app,
                Some("Masquer les autres"),
            )?)
            .item(&PredefinedMenuItem::show_all(app, Some("Tout afficher"))?)
            .separator()
            .item(&PredefinedMenuItem::quit(
                app,
                Some("Quitter Le Grimoire d'Osgild"),
            )?)
            .build()?;
        menu_builder = menu_builder.item(&app_menu);
    }

    let file_new = MenuItemBuilder::with_id("file-new", "Nouveau")
        .accelerator("CmdOrCtrl+N")
        .build(app)?;
    let file_load = MenuItemBuilder::with_id("file-load", "Charger...")
        .accelerator("CmdOrCtrl+O")
        .build(app)?;
    let file_save = MenuItemBuilder::with_id("file-save", "Sauvegarder...")
        .accelerator("CmdOrCtrl+S")
        .build(app)?;
    let file_print = MenuItemBuilder::with_id("file-print", "Imprimer / PDF...")
        .accelerator("CmdOrCtrl+P")
        .build(app)?;
    let file_options = MenuItemBuilder::with_id("file-options", "Options")
        .accelerator("CmdOrCtrl+,")
        .build(app)?;

    #[cfg_attr(target_os = "macos", allow(unused_mut))]
    let mut file_menu_builder = SubmenuBuilder::new(app, "Fichier")
        .item(&file_new)
        .item(&file_load)
        .item(&file_save)
        .separator()
        .item(&file_print)
        .separator()
        .item(&file_options);

    #[cfg(not(target_os = "macos"))]
    {
        file_menu_builder = file_menu_builder
            .separator()
            .item(&PredefinedMenuItem::quit(app, Some("Quitter"))?);
    }

    let file_menu = file_menu_builder.build()?;

    let edit_copy_json =
        MenuItemBuilder::with_id("edit-copy-json", "Copier le JSON (sans portrait)")
            .accelerator("CmdOrCtrl+Shift+C")
            .build(app)?;

    let edit_menu = SubmenuBuilder::new(app, "Édition")
        .item(&PredefinedMenuItem::undo(app, Some("Annuler"))?)
        .item(&PredefinedMenuItem::redo(app, Some("Rétablir"))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, Some("Couper"))?)
        .item(&PredefinedMenuItem::copy(app, Some("Copier"))?)
        .item(&PredefinedMenuItem::paste(app, Some("Coller"))?)
        .item(&PredefinedMenuItem::select_all(
            app,
            Some("Tout sélectionner"),
        )?)
        .separator()
        .item(&edit_copy_json)
        .build()?;

    let window_menu = SubmenuBuilder::new(app, "Fenêtre")
        .item(&PredefinedMenuItem::minimize(app, Some("Réduire"))?)
        .item(&PredefinedMenuItem::maximize(app, Some("Agrandir"))?)
        .separator()
        .item(&PredefinedMenuItem::close_window(app, Some("Fermer"))?)
        .build()?;

    menu_builder
        .item(&file_menu)
        .item(&edit_menu)
        .item(&window_menu)
        .build()
}

pub fn resolve_bindings_path() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/bindings.ts")
}

pub fn run() {
    let builder = specta_builder();

    if std::env::args().any(|arg| arg == "--export-bindings") {
        export_bindings_if_changed(&builder, &resolve_bindings_path())
            .expect("Failed to export TypeScript bindings");
        return;
    }

    #[cfg(debug_assertions)]
    if let Err(err) = export_bindings_if_changed(&builder, &resolve_bindings_path()) {
        eprintln!("Avertissement : échec de synchronisation des bindings TypeScript : {err}");
    }

    let rules = RulesDatabase::global().expect("Failed to load embedded rules compendium");
    let app_state = AppState { rules };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(app_state)
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);

            let menu = build_app_menu(app.handle())?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let action = match event.id().as_ref() {
                    "file-new" => Some("new"),
                    "file-load" => Some("load"),
                    "file-save" => Some("save"),
                    "edit-copy-json" => Some("copy-json"),
                    "file-print" => Some("print"),
                    "file-options" => Some("options"),
                    _ => None,
                };
                if let Some(action_name) = action {
                    if let Err(err) = app_handle.emit_to("main", "menu-action", action_name) {
                        eprintln!(
                            "Avertissement : échec d'émission de l'action menu '{action_name}' : {err}"
                        );
                    }
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
