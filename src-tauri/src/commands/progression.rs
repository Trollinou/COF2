use super::{AppState, IpcError};
use cof2_core::engine::progression::{
    calculate_armor_spell_mana_cost, calculate_level_up_hp_gain, can_character_adopt_hybrid_path,
    get_level_up_context, EligibilityCheck, LevelUpContext, LevelUpHpGainResult,
};
use cof2_core::{
    validate_and_migrate_record, AcquiredAbility, CharacterRecord, ComputedCharacterSheet,
    LevelProgressionStep, RulesDatabase, RulesEngine, ValidationResult,
};
use cof2_storage::MAX_CHARACTER_FILE_BYTES;
use tauri::State;

#[tauri::command]
#[specta::specta]
pub fn get_level_up_context_character(
    record: CharacterRecord,
    target_level: u8,
    state: State<'_, AppState>,
) -> LevelUpContext {
    get_level_up_context(&record, target_level, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn calculate_level_up_hp_gain_character(
    record: CharacterRecord,
    newly_acquired_ranks: Vec<AcquiredAbility>,
    pending_half_hp: bool,
    state: State<'_, AppState>,
) -> Result<LevelUpHpGainResult, IpcError> {
    calculate_level_up_hp_gain(&record, &newly_acquired_ranks, pending_half_hp, state.rules)
        .map_err(|e| IpcError::Rules(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub fn calculate_armor_spell_mana_cost_character(
    record: CharacterRecord,
    path_id: &str,
    rank: u8,
    state: State<'_, AppState>,
) -> i32 {
    calculate_armor_spell_mana_cost(&record, path_id, rank, state.rules)
}

#[tauri::command]
#[specta::specta]
pub fn check_hybrid_path_eligibility(
    record: CharacterRecord,
    candidate_path_id: Option<String>,
    state: State<'_, AppState>,
) -> EligibilityCheck {
    can_character_adopt_hybrid_path(&record, candidate_path_id.as_deref(), state.rules)
}

/// Valide la taille du JSON brut puis exécute la validation et migration du personnage.
pub fn validate_character_json(
    raw_json: &str,
    rules: &RulesDatabase,
) -> Result<ValidationResult, IpcError> {
    let size = raw_json.len() as u64;
    if size > MAX_CHARACTER_FILE_BYTES {
        return Err(IpcError::FileTooLarge(format!(
            "{size} octets (maximum autorisé : {MAX_CHARACTER_FILE_BYTES} octets)"
        )));
    }
    let value: serde_json::Value =
        serde_json::from_str(raw_json).map_err(|e| IpcError::InvalidFormat(e.to_string()))?;
    Ok(validate_and_migrate_record(&value, rules))
}

#[tauri::command]
#[specta::specta]
pub async fn validate_character(
    raw_json: String,
    state: State<'_, AppState>,
) -> Result<ValidationResult, IpcError> {
    let rules = state.rules;
    tauri::async_runtime::spawn_blocking(move || validate_character_json(&raw_json, rules))
        .await
        .map_err(|e| IpcError::Io(e.to_string()))?
}

#[tauri::command]
#[specta::specta]
pub fn compute_character(
    record: CharacterRecord,
    state: State<'_, AppState>,
) -> Result<ComputedCharacterSheet, IpcError> {
    RulesEngine::compute_sheet(&record, state.rules).map_err(|e| IpcError::Rules(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub fn apply_level_up_character(
    mut record: CharacterRecord,
    step: LevelProgressionStep,
    state: State<'_, AppState>,
) -> Result<ComputedCharacterSheet, IpcError> {
    RulesEngine::apply_level_up(&mut record, step, state.rules)
        .map_err(|e| IpcError::Rules(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub fn rollback_character_level(
    mut record: CharacterRecord,
    target_level: u8,
    state: State<'_, AppState>,
) -> Result<ComputedCharacterSheet, IpcError> {
    RulesEngine::rollback_to_level(&mut record, target_level, state.rules)
        .map_err(|e| IpcError::Rules(e.to_string()))
}

#[tauri::command]
#[specta::specta]
pub fn upgrade_character_people_revision(
    mut record: CharacterRecord,
    keep_racial_path: bool,
    state: State<'_, AppState>,
) -> Result<ComputedCharacterSheet, IpcError> {
    RulesEngine::upgrade_people_revision(&mut record, keep_racial_path, state.rules)
        .map_err(|e| IpcError::Rules(e.to_string()))
}
