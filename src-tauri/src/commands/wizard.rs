use super::AppState;
use cof2_core::engine::creation::{
    apply_racial_defaults, auto_assign_characteristic_array, blank_wizard_character_record,
    default_character_record, detect_characteristic_array_preset, evaluate_point_buy_stats,
    sanitize_wizard_paths, select_profile_with_defaults, toggle_wizard_profile_path,
    PointBuyEvaluation,
};
use cof2_core::engine::diversity::{resolve_human_diversity, ResolvedHumanDiversity};
use cof2_core::engine::equipment::{
    get_default_equipment_for_profile, get_equipment_options, sanitize_character_equipment,
    DefaultEquipmentResult, EquipmentOptionsResult,
};
use cof2_core::engine::grants::{resolve_external_grants, ResolvedExternalGrant};
use cof2_core::engine::wizard::{validate_wizard_state, WizardValidationState};
use cof2_core::{CharacterRecord, HumanDiversityChoice, StatBlock};
use tauri::State;

#[tauri::command]
#[specta::specta]
pub fn create_default_character(state: State<'_, AppState>) -> CharacterRecord {
    default_character_record(state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn create_blank_wizard_character(state: State<'_, AppState>) -> CharacterRecord {
    blank_wizard_character_record(state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn apply_racial_defaults_character(
    record: CharacterRecord,
    people_id: &str,
    chosen_racial_path_id: Option<String>,
    preserve_empty_choices: bool,
    state: State<'_, AppState>,
) -> CharacterRecord {
    apply_racial_defaults(
        &record,
        people_id,
        chosen_racial_path_id.as_deref(),
        preserve_empty_choices,
        state.rules,
    )
}

#[tauri::command]
#[specta::specta]
pub fn evaluate_point_buy(base_stats: StatBlock) -> PointBuyEvaluation {
    evaluate_point_buy_stats(&base_stats)
}

#[tauri::command]
#[specta::specta]
pub fn detect_stat_array_preset(
    base_stats: StatBlock,
    state: State<'_, AppState>,
) -> String {
    detect_characteristic_array_preset(&base_stats, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn resolve_human_diversity_choice(
    choice: Option<HumanDiversityChoice>,
) -> Option<ResolvedHumanDiversity> {
    resolve_human_diversity(choice.as_ref())
}

#[tauri::command]
#[specta::specta]
pub fn get_equipment_options_character(
    record: CharacterRecord,
    state: State<'_, AppState>,
) -> EquipmentOptionsResult {
    get_equipment_options(&record, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn get_default_equipment_character(
    profile_id: &str,
    people_id: &str,
    state: State<'_, AppState>,
) -> DefaultEquipmentResult {
    get_default_equipment_for_profile(profile_id, people_id, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn sanitize_equipment_character(
    record: CharacterRecord,
    state: State<'_, AppState>,
) -> CharacterRecord {
    sanitize_character_equipment(&record, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn sanitize_wizard_paths_character(
    record: CharacterRecord,
    state: State<'_, AppState>,
) -> CharacterRecord {
    sanitize_wizard_paths(&record, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn select_profile_with_defaults_character(
    record: CharacterRecord,
    profile_id: &str,
    state: State<'_, AppState>,
) -> CharacterRecord {
    select_profile_with_defaults(&record, profile_id, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn toggle_wizard_profile_path_character(
    record: CharacterRecord,
    path_id: &str,
    state: State<'_, AppState>,
) -> CharacterRecord {
    toggle_wizard_profile_path(&record, path_id, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn auto_assign_stat_array_character(
    record: CharacterRecord,
    preset_id: &str,
    state: State<'_, AppState>,
) -> CharacterRecord {
    auto_assign_characteristic_array(&record, preset_id, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn validate_wizard_state_character(
    record: CharacterRecord,
    step: u8,
    state: State<'_, AppState>,
) -> WizardValidationState {
    validate_wizard_state(&record, step, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn resolve_external_grants_character(
    record: CharacterRecord,
    state: State<'_, AppState>,
) -> Vec<ResolvedExternalGrant> {
    resolve_external_grants(&record, state.rules)
}
