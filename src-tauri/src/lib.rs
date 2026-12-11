pub mod commands;

use commands::*;
use cof2_core::RulesDatabase;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::Emitter;

pub fn specta_builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![
        create_default_character,
        create_blank_wizard_character,
        apply_racial_defaults_character,
        evaluate_point_buy,
        detect_stat_array_preset,
        resolve_human_diversity_choice,
        get_equipment_options_character,
        get_default_equipment_character,
        sanitize_equipment_character,
        sanitize_wizard_paths_character,
        select_profile_with_defaults_character,
        toggle_wizard_profile_path_character,
        auto_assign_stat_array_character,
        get_level_up_context_character,
        calculate_level_up_hp_gain_character,
        calculate_armor_spell_mana_cost_character,
        check_hybrid_path_eligibility,
        validate_wizard_state_character,
        resolve_external_grants_character,
        validate_character,
        compute_character,
        apply_level_up_character,
        rollback_character_level,
        save_character_file,
        load_character_file,
        print_character_sheet
    ])
}

#[cfg(debug_assertions)]
fn export_bindings_if_changed(builder: &tauri_specta::Builder<tauri::Wry>, target: &str) {
    let tmp_path = std::env::temp_dir().join("cof2_specta_bindings_preview.ts");
    if builder
        .export(specta_typescript::Typescript::default(), &tmp_path)
        .is_err()
    {
        return;
    }

    let Ok(generated) = std::fs::read_to_string(&tmp_path) else {
        return;
    };
    let _ = std::fs::remove_file(&tmp_path);

    let existing = std::fs::read_to_string(target).ok();
    if existing.as_deref() != Some(generated.as_str()) {
        let _ = std::fs::write(target, generated);
    }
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

pub fn resolve_bindings_path() -> &'static str {
    if std::path::Path::new("src/bindings.ts").exists() {
        "src/bindings.ts"
    } else {
        "../src/bindings.ts"
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = specta_builder();

    #[cfg(debug_assertions)]
    export_bindings_if_changed(&builder, resolve_bindings_path());

    if std::env::args().any(|arg| arg == "--export-bindings") {
        return;
    }

    let rules = RulesDatabase::load_embedded().expect("Failed to load embedded rules compendium");
    let app_state = AppState { rules };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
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
                    "file-print" => Some("print"),
                    "file-options" => Some("options"),
                    _ => None,
                };
                if let Some(action_name) = action {
                    let _ = app_handle.emit_to("main", "menu-action", action_name);
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
