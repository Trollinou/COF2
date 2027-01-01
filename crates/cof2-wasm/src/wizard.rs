use crate::error::{parse_json, to_json_result, with_rules};
use cof2_core::engine::creation::{
    apply_racial_defaults, auto_assign_characteristic_array, blank_wizard_character_record,
    default_character_record, detect_characteristic_array_preset, evaluate_point_buy_stats,
    sanitize_wizard_paths, select_profile_with_defaults, toggle_wizard_profile_path,
};
use cof2_core::engine::diversity::resolve_human_diversity;
use cof2_core::engine::equipment::{
    get_default_equipment_for_profile, get_equipment_options, sanitize_character_equipment,
};
use cof2_core::engine::grants::resolve_external_grants;
use cof2_core::engine::wizard::validate_wizard_state;
use cof2_core::{CharacterRecord, HumanDiversityChoice, StatBlock};
use wasm_bindgen::prelude::*;

pub(crate) fn create_default_character_json() -> String {
    to_json_result(with_rules(|rules| Ok(default_character_record(rules))))
}

pub(crate) fn create_blank_wizard_character_json() -> String {
    to_json_result(with_rules(|rules| Ok(blank_wizard_character_record(rules))))
}

pub(crate) fn apply_racial_defaults_character_json(
    record_json: &str,
    people_id: &str,
    chosen_racial_path_id: Option<&str>,
    preserve_empty_choices: bool,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| {
            Ok(apply_racial_defaults(
                &record,
                people_id,
                chosen_racial_path_id,
                preserve_empty_choices,
                rules,
            ))
        })
    })();
    to_json_result(res)
}

pub(crate) fn evaluate_point_buy_json(base_stats_json: &str) -> String {
    let res = parse_json::<StatBlock>(base_stats_json)
        .map(|base_stats| evaluate_point_buy_stats(&base_stats));
    to_json_result(res)
}

pub(crate) fn detect_stat_array_preset_json(base_stats_json: &str) -> String {
    let res = (|| {
        let base_stats = parse_json::<StatBlock>(base_stats_json)?;
        with_rules(|rules| Ok(detect_characteristic_array_preset(&base_stats, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn resolve_human_diversity_choice_json(choice_json: Option<&str>) -> String {
    let res = match choice_json {
        None | Some("null") | Some("") => Ok(resolve_human_diversity(None)),
        Some(raw) => parse_json::<Option<HumanDiversityChoice>>(raw)
            .map(|choice| resolve_human_diversity(choice.as_ref())),
    };
    to_json_result(res)
}

pub(crate) fn get_equipment_options_character_json(record_json: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(get_equipment_options(&record, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn get_default_equipment_character_json(people_id: &str, profile_id: &str) -> String {
    let res = with_rules(|db| Ok(get_default_equipment_for_profile(profile_id, people_id, db)));
    to_json_result(res)
}

pub(crate) fn sanitize_equipment_character_json(record_json: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(sanitize_character_equipment(&record, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn sanitize_wizard_paths_character_json(record_json: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(sanitize_wizard_paths(&record, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn select_profile_with_defaults_character_json(
    record_json: &str,
    profile_id: &str,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(select_profile_with_defaults(&record, profile_id, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn toggle_wizard_profile_path_character_json(
    record_json: &str,
    path_id: &str,
) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(toggle_wizard_profile_path(&record, path_id, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn auto_assign_stat_array_character_json(record_json: &str, preset_id: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(auto_assign_characteristic_array(&record, preset_id, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn validate_wizard_state_character_json(record_json: &str, step: u8) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(validate_wizard_state(&record, step, rules)))
    })();
    to_json_result(res)
}

pub(crate) fn resolve_external_grants_character_json(record_json: &str) -> String {
    let res = (|| {
        let record = parse_json::<CharacterRecord>(record_json)?;
        with_rules(|rules| Ok(resolve_external_grants(&record, rules)))
    })();
    to_json_result(res)
}

#[wasm_bindgen]
pub fn create_default_character() -> String {
    create_default_character_json()
}

#[wasm_bindgen]
pub fn create_blank_wizard_character() -> String {
    create_blank_wizard_character_json()
}

#[wasm_bindgen]
pub fn apply_racial_defaults_character(
    record_json: &str,
    people_id: &str,
    chosen_racial_path_id: Option<String>,
    preserve_empty_choices: bool,
) -> String {
    apply_racial_defaults_character_json(
        record_json,
        people_id,
        chosen_racial_path_id.as_deref(),
        preserve_empty_choices,
    )
}

#[wasm_bindgen]
pub fn evaluate_point_buy(base_stats_json: &str) -> String {
    evaluate_point_buy_json(base_stats_json)
}

#[wasm_bindgen]
pub fn detect_stat_array_preset(base_stats_json: &str) -> String {
    detect_stat_array_preset_json(base_stats_json)
}

#[wasm_bindgen]
pub fn resolve_human_diversity_choice(choice_json: Option<String>) -> String {
    resolve_human_diversity_choice_json(choice_json.as_deref())
}

#[wasm_bindgen]
pub fn get_equipment_options_character(record_json: &str) -> String {
    get_equipment_options_character_json(record_json)
}

#[wasm_bindgen]
pub fn get_default_equipment_character(profile_id: &str, people_id: &str) -> String {
    get_default_equipment_character_json(people_id, profile_id)
}

#[wasm_bindgen]
pub fn sanitize_equipment_character(record_json: &str) -> String {
    sanitize_equipment_character_json(record_json)
}

#[wasm_bindgen]
pub fn sanitize_wizard_paths_character(record_json: &str) -> String {
    sanitize_wizard_paths_character_json(record_json)
}

#[wasm_bindgen]
pub fn select_profile_with_defaults_character(record_json: &str, profile_id: &str) -> String {
    select_profile_with_defaults_character_json(record_json, profile_id)
}

#[wasm_bindgen]
pub fn toggle_wizard_profile_path_character(record_json: &str, path_id: &str) -> String {
    toggle_wizard_profile_path_character_json(record_json, path_id)
}

#[wasm_bindgen]
pub fn auto_assign_stat_array_character(record_json: &str, preset_id: &str) -> String {
    auto_assign_stat_array_character_json(record_json, preset_id)
}

#[wasm_bindgen]
pub fn validate_wizard_state_character(record_json: &str, step: u8) -> String {
    validate_wizard_state_character_json(record_json, step)
}

#[wasm_bindgen]
pub fn resolve_external_grants_character(record_json: &str) -> String {
    resolve_external_grants_character_json(record_json)
}
