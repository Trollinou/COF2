use crate::error::{
    parse_json, strip_utf8_bom, to_json_result, with_rules, WasmIpcError, MAX_CHARACTER_FILE_BYTES,
};
use cof2_core::engine::progression::{
    calculate_armor_spell_mana_cost, calculate_level_up_hp_gain, can_character_adopt_hybrid_path,
    get_level_up_context,
};
use cof2_core::{
    validate_and_migrate_record, AcquiredAbility, CharacterRecord, LevelProgressionStep,
    RulesEngine,
};
use wasm_bindgen::prelude::*;

pub(crate) fn get_level_up_context_character_json(record_json: &str, target_level: u8) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(get_level_up_context(&record, target_level, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn calculate_level_up_hp_gain_character_json(
    record_json: &str,
    newly_acquired_ranks_json: &str,
    pending_half_hp: bool,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        let newly_acquired_ranks = parse_json::<Vec<AcquiredAbility>>(newly_acquired_ranks_json)?;
        with_rules(|rules| {
            calculate_level_up_hp_gain(&record, &newly_acquired_ranks, pending_half_hp, rules)
                .map_err(|e| WasmIpcError::Rules(e.to_string()))
        })
    })();
    to_json_result(res)
}

pub(crate) fn calculate_armor_spell_mana_cost_character_json(
    record_json: &str,
    path_id: &str,
    rank: u8,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            Ok(calculate_armor_spell_mana_cost(
                &record, path_id, rank, rules,
            ))
        })
    })();
    to_json_result(res)
}

pub(crate) fn check_hybrid_path_eligibility_json(
    record_json: &str,
    candidate_path_id: Option<&str>,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            Ok(can_character_adopt_hybrid_path(
                &record,
                candidate_path_id,
                rules,
            ))
        })
    })();
    to_json_result(res)
}

pub(crate) fn validate_character_json(raw_json: &str) -> String {
    let res = (|| {
        let size = raw_json.len() as u64;
        if size > MAX_CHARACTER_FILE_BYTES {
            return Err(WasmIpcError::FileTooLarge(format!(
                "{size} octets (maximum autorisé : {MAX_CHARACTER_FILE_BYTES} octets)"
            )));
        }
        let cleaned = strip_utf8_bom(raw_json);
        let value: serde_json::Value = serde_json::from_str(cleaned)
            .map_err(|e| WasmIpcError::InvalidFormat(e.to_string()))?;
        with_rules(|rules| Ok(validate_and_migrate_record(&value, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn compute_character_json(record_json: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            RulesEngine::compute_sheet(&record, rules)
                .map_err(|e| WasmIpcError::Rules(e.to_string()))
        })
    })();
    to_json_result(res)
}

pub(crate) fn apply_level_up_character_json(record_json: &str, step_json: &str) -> String {
    let res = (|| {
        let mut record = parse_json::<CharacterRecord>(record_json)?;
        let step = parse_json::<LevelProgressionStep>(step_json)?;
        with_rules(|rules| {
            RulesEngine::apply_level_up(&mut record, step, rules)
                .map_err(|e| WasmIpcError::Rules(e.to_string()))
        })
    })();
    to_json_result(res)
}

pub(crate) fn rollback_character_level_json(record_json: &str, target_level: u8) -> String {
    let res = (|| {
        let mut record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            RulesEngine::rollback_to_level(&mut record, target_level, rules)
                .map_err(|e| WasmIpcError::Rules(e.to_string()))
        })
    })();
    to_json_result(res)
}

pub(crate) fn upgrade_character_people_revision_json(
    record_json: &str,
    keep_racial_path: bool,
) -> String {
    let res = (|| {
        let mut record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            RulesEngine::upgrade_people_revision(&mut record, keep_racial_path, rules)
                .map_err(|e| WasmIpcError::Rules(e.to_string()))
        })
    })();
    to_json_result(res)
}

#[wasm_bindgen]
pub fn get_level_up_context_character(record_json: &str, target_level: u8) -> String {
    get_level_up_context_character_json(record_json, target_level)
}

#[wasm_bindgen]
pub fn calculate_level_up_hp_gain_character(
    record_json: &str,
    newly_acquired_ranks_json: &str,
    pending_half_hp: bool,
) -> String {
    calculate_level_up_hp_gain_character_json(
        record_json,
        newly_acquired_ranks_json,
        pending_half_hp,
    )
}

#[wasm_bindgen]
pub fn calculate_armor_spell_mana_cost_character(
    record_json: &str,
    path_id: &str,
    rank: u8,
) -> String {
    calculate_armor_spell_mana_cost_character_json(record_json, path_id, rank)
}

#[wasm_bindgen]
pub fn check_hybrid_path_eligibility(
    record_json: &str,
    candidate_path_id: Option<String>,
) -> String {
    check_hybrid_path_eligibility_json(record_json, candidate_path_id.as_deref())
}

#[wasm_bindgen]
pub fn validate_character(raw_json: &str) -> String {
    validate_character_json(raw_json)
}

#[wasm_bindgen]
pub fn compute_character(record_json: &str) -> String {
    compute_character_json(record_json)
}

#[wasm_bindgen]
pub fn apply_level_up_character(record_json: &str, step_json: &str) -> String {
    apply_level_up_character_json(record_json, step_json)
}

#[wasm_bindgen]
pub fn rollback_character_level(record_json: &str, target_level: u8) -> String {
    rollback_character_level_json(record_json, target_level)
}

#[wasm_bindgen]
pub fn upgrade_character_people_revision(record_json: &str, keep_racial_path: bool) -> String {
    upgrade_character_people_revision_json(record_json, keep_racial_path)
}
