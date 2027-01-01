mod numbers;
mod substructs;

use crate::engine::creation::{
    default_character_record, detect_characteristic_array_preset,
    generate_character_id_and_timestamp,
};
use crate::engine::languages::is_same_language;
use crate::engine::paths::is_historical_path;
use crate::engine::stats::{compute_racial_stat_modifiers, parse_stat, ALL_STAT_CODES};
use crate::models::{
    AcquiredAbility, CharacterRecord, Coins, HumanDiversityChoice, InventoryItem,
    LevelProgressionStep, ProfileFamily, StatBlock, StatCode,
};
use crate::rules::{RacialStatOption, RulesDatabase};
use numbers::{
    as_strict_i32_in_range, as_strict_u8_in_range, cap_slice, read_i32_or_warn, read_u8_or_warn,
    BASE_STAT_MAX, BASE_STAT_MIN, COINS_MAX, COINS_MIN, CURRENT_DR_PC_MAX, CURRENT_DR_PC_MIN,
    CURRENT_HP_MAX, CURRENT_HP_MIN, CURRENT_PM_MAX, CURRENT_PM_MIN, HP_GAIN_MAX, HP_GAIN_MIN,
    LEVEL_MAX, LEVEL_MIN, MANUAL_STAT_MAX, MANUAL_STAT_MIN, MAX_HP_BONUS_MAX, MAX_HP_BONUS_MIN,
    MAX_LEN_HISTORY, MAX_LEN_LARGE_LIST, MAX_LEN_SMALL_LIST, QTY_MAX, QTY_MIN, RACIAL_MOD_MAX,
    RACIAL_MOD_MIN, RANK_MAX, RANK_MIN,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use specta::Type;
use std::collections::HashMap;
use substructs::{
    migrate_armor_customizations_map, migrate_magic_items, migrate_magic_rules,
    migrate_progression_history, migrate_weapons, parse_armor_custom_value,
};

const RECOGNIZABLE_COF2_KEYS: &[&str] = &[
    "peopleId",
    "profileId",
    "profileFamily",
    "baseStats",
    "selectedPathIds",
    "acquiredAbilities",
    "progressionHistory",
    "levelUpHpGains",
    "currentHp",
    "currentDr",
    "currentPc",
    "currentPm",
    "racialStatChoices",
    "racialStatModifiers",
    "manualStatBonuses",
    "selectedRacialBonus",
    "selectedRacialBonuses",
    "selectedRacialMalus",
    "selectedRacialMaluses",
    "equippedArmorId",
    "equippedShieldId",
    "weapons",
    "magicItems",
    "coins",
    "humanDiversity",
    "statArrayPreset",
    "creationCompleted",
    "useHistoricalPaths",
    "level",
];

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ValidationResult {
    pub is_valid: bool,
    pub is_fatal: bool,
    pub character: CharacterRecord,
    pub warnings: Vec<String>,
}

fn is_recognizable_cof2_object(raw: &Map<String, Value>) -> bool {
    if raw.get("editor").and_then(Value::as_str) == Some(crate::APP_EDITOR) {
        return true;
    }
    RECOGNIZABLE_COF2_KEYS
        .iter()
        .any(|key| raw.contains_key(*key))
}

pub(crate) fn is_safe_key(key: &str) -> bool {
    !matches!(key, "__proto__" | "constructor" | "prototype")
        && !key.is_empty()
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn is_valid_origin_id(s: &str) -> bool {
    !s.is_empty()
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn stat_code_key(stat: StatCode) -> &'static str {
    match stat {
        StatCode::FOR => "FOR",
        StatCode::AGI => "AGI",
        StatCode::CON => "CON",
        StatCode::PER => "PER",
        StatCode::INT => "INT",
        StatCode::VOL => "VOL",
        StatCode::CHA => "CHA",
    }
}

fn as_non_empty_str(val: Option<&Value>) -> Option<String> {
    val.and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .map(ToString::to_string)
}

pub(crate) fn as_str_or(val: Option<&Value>, default: &str) -> String {
    val.and_then(Value::as_str)
        .map_or_else(|| default.to_string(), ToString::to_string)
}

fn parse_profile_family(s: &str) -> Option<ProfileFamily> {
    match s {
        "Aventuriers" => Some(ProfileFamily::Aventuriers),
        "Combattants" => Some(ProfileFamily::Combattants),
        "Mages" => Some(ProfileFamily::Mages),
        "Mystiques" => Some(ProfileFamily::Mystiques),
        _ => None,
    }
}

fn migrate_base_stats(
    raw: &Map<String, Value>,
    default_stats: StatBlock,
    warnings: &mut Vec<String>,
) -> StatBlock {
    let mut base_stats = default_stats;
    if let Some(raw_base) = raw.get("baseStats").and_then(Value::as_object) {
        for stat in ALL_STAT_CODES {
            let key = stat_code_key(stat);
            if let Some(val) =
                as_strict_i32_in_range(raw_base.get(key), BASE_STAT_MIN, BASE_STAT_MAX)
            {
                base_stats.set(stat, val);
            } else {
                let fallback = base_stats.get(stat);
                warnings.push(format!(
                    "Statistique {key} invalide ou hors borne ({BASE_STAT_MIN}..={BASE_STAT_MAX}), réinitialisée à {fallback}."
                ));
            }
        }
    } else {
        warnings.push(
            "Bloc de caractéristiques de base absent, initialisé aux valeurs par défaut."
                .to_string(),
        );
    }
    base_stats
}

fn migrate_human_diversity(raw: &Map<String, Value>) -> Option<HumanDiversityChoice> {
    let hd = raw.get("humanDiversity").and_then(Value::as_object)?;
    let raw_origin = hd.get("originId").and_then(Value::as_str)?;
    let origin_id = raw_origin.trim().to_string();
    if !is_valid_origin_id(&origin_id) {
        return None;
    }
    let trim_opt = |k: &str| -> Option<String> {
        hd.get(k)
            .and_then(Value::as_str)
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    };
    let replaced_domain_index = match hd.get("replacedDomainIndex").and_then(Value::as_u64) {
        Some(0) => Some(0),
        Some(1) => Some(1),
        _ => None,
    };
    Some(HumanDiversityChoice {
        origin_id,
        custom_origin_name: trim_opt("customOriginName"),
        custom_domain_1: trim_opt("customDomain1"),
        custom_domain_2: trim_opt("customDomain2"),
        replaced_domain_index,
        replacement_trade: trim_opt("replacementTrade"),
        historical_trade_bonus: trim_opt("historicalTradeBonus"),
    })
}

fn migrate_inventory(
    raw: &Map<String, Value>,
    default_inventory: &[InventoryItem],
    warnings: &mut Vec<String>,
) -> Vec<InventoryItem> {
    let Some(arr) = raw.get("inventory").and_then(Value::as_array) else {
        if raw.get("inventory").is_some_and(|v| !v.is_null()) {
            warnings.push("Inventaire invalide, réinitialisé.".to_string());
        }
        return default_inventory.to_vec();
    };
    cap_slice(arr, MAX_LEN_LARGE_LIST, "inventory", warnings)
        .iter()
        .enumerate()
        .filter_map(|(idx, item)| {
            let Some(obj) = item.as_object() else {
                warnings.push("Objet d'inventaire malformé, ignoré.".to_string());
                return None;
            };
            let qty = read_i32_or_warn(
                obj.get("quantity"),
                QTY_MIN,
                QTY_MAX,
                1,
                "Quantité d'objet d'inventaire",
                warnings,
            );
            Some(InventoryItem {
                id: as_str_or(obj.get("id"), &format!("inv_{idx}")),
                name: as_str_or(obj.get("name"), "Objet"),
                quantity: qty,
                notes: obj
                    .get("notes")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
            })
        })
        .collect()
}

fn migrate_ability_choices(
    raw: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> (HashMap<String, String>, HashMap<String, AcquiredAbility>) {
    let mut path_rank_choices = HashMap::new();
    if let Some(obj) = raw.get("pathRankChoices").and_then(Value::as_object) {
        if obj.len() > MAX_LEN_LARGE_LIST {
            warnings.push(format!(
                "Collection pathRankChoices trop grande ({} entrées), tronquée à {MAX_LEN_LARGE_LIST}.",
                obj.len()
            ));
        }
        for (key, val) in obj.iter().take(MAX_LEN_LARGE_LIST) {
            if is_safe_key(key) {
                if let Some(s) = val.as_str() {
                    path_rank_choices.insert(key.clone(), s.to_string());
                }
            }
        }
    }

    let mut external_ability_choices = HashMap::new();
    if let Some(obj) = raw.get("externalAbilityChoices").and_then(Value::as_object) {
        if obj.len() > MAX_LEN_LARGE_LIST {
            warnings.push(format!(
                "Collection externalAbilityChoices trop grande ({} entrées), tronquée à {MAX_LEN_LARGE_LIST}.",
                obj.len()
            ));
        }
        for (key, val) in obj.iter().take(MAX_LEN_LARGE_LIST) {
            if is_safe_key(key) {
                if let Some(inner) = val.as_object() {
                    if let (Some(path_id), Some(rank)) = (
                        inner.get("pathId").and_then(Value::as_str),
                        as_strict_u8_in_range(inner.get("rank"), RANK_MIN, RANK_MAX),
                    ) {
                        external_ability_choices.insert(
                            key.clone(),
                            AcquiredAbility {
                                path_id: path_id.to_string(),
                                rank,
                            },
                        );
                    } else {
                        warnings.push(format!(
                            "Choix externe {key} invalide (rang {RANK_MIN}..={RANK_MAX} attendu), ignoré."
                        ));
                    }
                }
            }
        }
    }

    (path_rank_choices, external_ability_choices)
}

fn migrate_stat_block_from_field(
    raw: &Map<String, Value>,
    field: &str,
    skip_zero: bool,
    min: i32,
    max: i32,
    warnings: &mut Vec<String>,
) -> StatBlock {
    let mut block = StatBlock::default();
    if let Some(obj) = raw.get(field).and_then(Value::as_object) {
        for stat in ALL_STAT_CODES {
            let key = stat_code_key(stat);
            if let Some(raw_val) = obj.get(key) {
                if raw_val.is_null() {
                    continue;
                }
                if let Some(val) = as_strict_i32_in_range(Some(raw_val), min, max) {
                    if !skip_zero || val != 0 {
                        block.set(stat, val);
                    }
                } else {
                    warnings.push(format!(
                        "{field}.{key} invalide ou hors borne ({min}..={max}), réinitialisé à 0."
                    ));
                }
            }
        }
    }
    block
}

fn filter_non_empty_strings(
    raw: &Map<String, Value>,
    key: &str,
    max_len: usize,
    warnings: &mut Vec<String>,
) -> Vec<String> {
    raw.get(key)
        .and_then(Value::as_array)
        .map(|arr| {
            cap_slice(arr, max_len, key, warnings)
                .iter()
                .filter_map(Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .map(ToString::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn migrate_paths_and_abilities(
    raw: &Map<String, Value>,
    default_char: &CharacterRecord,
    warnings: &mut Vec<String>,
) -> (Vec<String>, Vec<AcquiredAbility>) {
    let selected_path_ids = raw
        .get("selectedPathIds")
        .and_then(Value::as_array)
        .map_or_else(
            || default_char.selected_path_ids.clone(),
            |arr| {
                cap_slice(arr, MAX_LEN_SMALL_LIST, "selectedPathIds", warnings)
                    .iter()
                    .filter_map(|p| p.as_str().map(ToString::to_string))
                    .collect()
            },
        );
    let acquired_abilities = raw
        .get("acquiredAbilities")
        .and_then(Value::as_array)
        .map_or_else(
            || default_char.acquired_abilities.clone(),
            |arr| {
                cap_slice(arr, MAX_LEN_LARGE_LIST, "acquiredAbilities", warnings)
                    .iter()
                    .filter_map(|item| {
                        let obj = item.as_object()?;
                        let path_id = obj.get("pathId")?.as_str()?.to_string();
                        let Some(rank) =
                            as_strict_u8_in_range(obj.get("rank"), RANK_MIN, RANK_MAX)
                        else {
                            warnings.push(format!(
                                "Rang invalide pour {path_id} ({RANK_MIN}..={RANK_MAX}), capacité ignorée."
                            ));
                            return None;
                        };
                        Some(AcquiredAbility { path_id, rank })
                    })
                    .collect()
            },
        );
    (selected_path_ids, acquired_abilities)
}

struct MigratedStatsAndProgression {
    base_stats: StatBlock,
    racial_stat_choices: Vec<StatCode>,
    racial_stat_modifiers: StatBlock,
    manual_stat_bonuses: StatBlock,
    level_up_hp_gains: Vec<i32>,
    progression_history: Vec<LevelProgressionStep>,
}

fn parse_legacy_stat_list(
    raw: &Map<String, Value>,
    array_key: &str,
    single_key: &str,
) -> Vec<StatCode> {
    if let Some(arr) = raw.get(array_key).and_then(Value::as_array) {
        let parsed: Vec<StatCode> = arr
            .iter()
            .filter_map(|v| v.as_str().and_then(|s| parse_stat(s).ok()))
            .collect();
        if !parsed.is_empty() {
            return parsed;
        }
    }
    raw.get(single_key)
        .and_then(Value::as_str)
        .and_then(|s| parse_stat(s).ok())
        .into_iter()
        .collect()
}

fn take_matching_legacy_stat(
    pool: &mut Vec<StatCode>,
    options: &[RacialStatOption],
) -> Option<StatCode> {
    let idx = pool.iter().position(|&stat| {
        options.iter().any(|opt| match opt {
            RacialStatOption::AnyLowest => true,
            RacialStatOption::Stat(s) => *s == stat,
        })
    })?;
    Some(pool.remove(idx))
}

fn migrate_racial_stat_choices(
    raw: &Map<String, Value>,
    people_id: &str,
    default_choices: &[StatCode],
    rules: &RulesDatabase,
) -> Vec<StatCode> {
    if let Some(arr) = raw.get("racialStatChoices").and_then(Value::as_array) {
        return arr
            .iter()
            .filter_map(|v| v.as_str().and_then(|s| parse_stat(s).ok()))
            .collect();
    }

    let mut legacy_bonuses =
        parse_legacy_stat_list(raw, "selectedRacialBonuses", "selectedRacialBonus");
    let mut legacy_maluses =
        parse_legacy_stat_list(raw, "selectedRacialMaluses", "selectedRacialMalus");

    if legacy_bonuses.is_empty() && legacy_maluses.is_empty() {
        return default_choices.to_vec();
    }

    if let Some(choices) = rules
        .peoples
        .get(people_id)
        .and_then(|people| people.stat_choices.as_ref())
    {
        let mut migrated = Vec::with_capacity(choices.len());
        for choice in choices {
            let pool = if choice.value >= 0 {
                &mut legacy_bonuses
            } else {
                &mut legacy_maluses
            };
            if let Some(stat) = take_matching_legacy_stat(pool, &choice.options) {
                migrated.push(stat);
            }
        }
        return migrated;
    }

    legacy_bonuses.extend(legacy_maluses);
    legacy_bonuses
}

fn normalize_legacy_language_name(raw_lang: &str) -> String {
    let trimmed = raw_lang.trim();
    if trimmed.eq_ignore_ascii_case("sylvain") {
        "Sylvestre".to_string()
    } else {
        trimmed.to_string()
    }
}

fn migrate_languages(
    raw: &Map<String, Value>,
    people_id: &str,
    rules: &RulesDatabase,
    warnings: &mut Vec<String>,
) -> Vec<String> {
    if raw.get("languages").is_some_and(Value::is_array) {
        return filter_non_empty_strings(raw, "languages", MAX_LEN_SMALL_LIST, warnings);
    }

    let Some(raw_str) = raw.get("languages").and_then(Value::as_str) else {
        return Vec::new();
    };

    let native_lang = rules
        .peoples
        .get(people_id)
        .and_then(crate::rules::PeopleStatic::native_language);

    let mut result: Vec<String> = Vec::new();
    for token in raw_str.split([',', ';']) {
        if result.len() >= MAX_LEN_SMALL_LIST {
            warnings.push(format!(
                "Collection languages trop grande, tronquée à {MAX_LEN_SMALL_LIST}."
            ));
            break;
        }
        let normalized = normalize_legacy_language_name(token);
        if normalized.is_empty() || is_same_language(&normalized, "Commun") {
            continue;
        }
        if native_lang
            .as_deref()
            .is_some_and(|native| is_same_language(&normalized, native))
        {
            continue;
        }
        if !result
            .iter()
            .any(|existing| is_same_language(existing, &normalized))
        {
            result.push(normalized);
        }
    }
    result
}

fn migrate_stats_and_progression(
    raw: &Map<String, Value>,
    default_char: &CharacterRecord,
    people_id: &str,
    rules: &RulesDatabase,
    warnings: &mut Vec<String>,
) -> MigratedStatsAndProgression {
    let base_stats = migrate_base_stats(raw, default_char.base_stats, warnings);
    let racial_stat_choices =
        migrate_racial_stat_choices(raw, people_id, &default_char.racial_stat_choices, rules);
    let fallback_racial_mods = migrate_stat_block_from_field(
        raw,
        "racialStatModifiers",
        false,
        RACIAL_MOD_MIN,
        RACIAL_MOD_MAX,
        warnings,
    );
    let racial_stat_modifiers = compute_racial_stat_modifiers(
        people_id,
        &racial_stat_choices,
        Some(&fallback_racial_mods),
        rules,
    );
    let manual_stat_bonuses = migrate_stat_block_from_field(
        raw,
        "manualStatBonuses",
        true,
        MANUAL_STAT_MIN,
        MANUAL_STAT_MAX,
        warnings,
    );
    let level_up_hp_gains: Vec<i32> = raw
        .get("levelUpHpGains")
        .and_then(Value::as_array)
        .map(|arr| {
            cap_slice(arr, MAX_LEN_HISTORY, "levelUpHpGains", warnings)
                .iter()
                .filter_map(|v| {
                    let parsed = as_strict_i32_in_range(Some(v), HP_GAIN_MIN, HP_GAIN_MAX);
                    if parsed.is_none() {
                        warnings.push(format!(
                            "Gain de PV invalide ou hors borne ({HP_GAIN_MIN}..={HP_GAIN_MAX}), ignoré."
                        ));
                    }
                    parsed
                })
                .collect()
        })
        .unwrap_or_default();
    let progression_history = migrate_progression_history(raw, warnings);

    MigratedStatsAndProgression {
        base_stats,
        racial_stat_choices,
        racial_stat_modifiers,
        manual_stat_bonuses,
        level_up_hp_gains,
        progression_history,
    }
}

fn migrate_coins(raw: &Map<String, Value>, warnings: &mut Vec<String>) -> Coins {
    let raw_coins = raw.get("coins").and_then(Value::as_object);
    Coins {
        pa: read_i32_or_warn(
            raw_coins.and_then(|c| c.get("pa")),
            COINS_MIN,
            COINS_MAX,
            0,
            "Pièces d'argent (pa)",
            warnings,
        ),
        pc: read_i32_or_warn(
            raw_coins.and_then(|c| c.get("pc")),
            COINS_MIN,
            COINS_MAX,
            0,
            "Pièces de cuivre (pc)",
            warnings,
        ),
        po: read_i32_or_warn(
            raw_coins.and_then(|c| c.get("po")),
            COINS_MIN,
            COINS_MAX,
            0,
            "Pièces d'or (po)",
            warnings,
        ),
        pp: read_i32_or_warn(
            raw_coins.and_then(|c| c.get("pp")),
            COINS_MIN,
            COINS_MAX,
            0,
            "Pièces de platine (pp)",
            warnings,
        ),
    }
}

fn migrate_use_historical_paths(
    raw: &Map<String, Value>,
    selected_path_ids: &[String],
    acquired_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> Option<bool> {
    raw.get("useHistoricalPaths")
        .and_then(Value::as_bool)
        .or_else(|| {
            let has_hist = selected_path_ids
                .iter()
                .any(|id| is_historical_path(id, rules))
                || acquired_abilities
                    .iter()
                    .any(|a| is_historical_path(&a.path_id, rules));
            has_hist.then_some(true)
        })
}

fn opt_str(raw: &Map<String, Value>, key: &str) -> Option<String> {
    raw.get(key)
        .and_then(Value::as_str)
        .map(ToString::to_string)
}

fn migrate_stat_array_preset(
    raw: &Map<String, Value>,
    base_stats: &StatBlock,
    rules: &RulesDatabase,
) -> Option<String> {
    if let Some(raw_preset) = opt_str(raw, "statArrayPreset") {
        let trimmed = raw_preset.trim();
        if trimmed == "libre" || trimmed == "achat" {
            return Some("achat".to_string());
        }
        if !trimmed.is_empty()
            && rules
                .characteristic_arrays
                .iter()
                .any(|arr| arr.id == trimmed)
        {
            return Some(trimmed.to_string());
        }
    }

    let has_non_zero_stat = ALL_STAT_CODES.iter().any(|&code| base_stats.get(code) != 0);
    has_non_zero_stat.then(|| detect_characteristic_array_preset(base_stats, rules))
}

fn migrate_portrait(raw: &Map<String, Value>, warnings: &mut Vec<String>) -> Option<String> {
    let value = raw.get("portrait")?;
    if value.is_null() {
        return None;
    }
    let Some(uri) = value.as_str() else {
        warnings.push("Champ portrait invalide (chaîne WebP attendue), ignoré.".to_string());
        return None;
    };
    if uri.trim().is_empty() {
        return None;
    }
    match crate::portrait::validate_portrait_data_uri(uri) {
        Ok(()) => Some(uri.to_string()),
        Err(err) => {
            warnings.push(format!("Portrait ignoré : {err}"));
            None
        }
    }
}

fn migrate_creation_completed(
    raw: &Map<String, Value>,
    level: u8,
    warnings: &mut Vec<String>,
) -> bool {
    let completed = raw
        .get("creationCompleted")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    if level > 1 && !completed {
        warnings.push(
            "Personnage de niveau supérieur à 1 marqué en création incomplète : statut de création normalisé à terminé."
                .to_string(),
        );
        return true;
    }
    completed
}

fn migrate_legacy_expert_pro_path(record: &mut CharacterRecord) {
    const OLD_ID: &str = "voie-de-l-expert";
    const NEW_ID: &str = "voie-de-l-expert-professionnel";
    let has_low_rank = record
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == OLD_ID && a.rank <= 3);
    if record.use_historical_paths != Some(true) && !has_low_rank {
        return;
    }

    for pid in &mut record.selected_path_ids {
        if pid == OLD_ID {
            *pid = NEW_ID.to_string();
        }
    }
    for acq in &mut record.acquired_abilities {
        if acq.path_id == OLD_ID && acq.rank <= 5 {
            acq.path_id = NEW_ID.to_string();
        }
    }
    for rank in 1..=5 {
        let old_key = format!("{OLD_ID}_{rank}");
        if let Some(val) = record.path_rank_choices.remove(&old_key) {
            record
                .path_rank_choices
                .insert(format!("{NEW_ID}_{rank}"), val);
        }
    }
    for step in &mut record.progression_history {
        for pid in &mut step.selected_path_ids {
            if pid == OLD_ID {
                *pid = NEW_ID.to_string();
            }
        }
        for acq in &mut step.abilities_learned {
            if acq.path_id == OLD_ID && acq.rank <= 5 {
                acq.path_id = NEW_ID.to_string();
            }
        }
        for rank in 1..=5 {
            let old_key = format!("{OLD_ID}_{rank}");
            if let Some(val) = step.path_rank_choices.remove(&old_key) {
                step.path_rank_choices
                    .insert(format!("{NEW_ID}_{rank}"), val);
            }
        }
    }
}

struct MigratedResources {
    current_hp: i32,
    max_hp_bonus: i32,
    current_dr: i32,
    current_pc: i32,
    current_pm: i32,
}

fn migrate_resources(
    raw: &Map<String, Value>,
    default_char: &CharacterRecord,
    warnings: &mut Vec<String>,
) -> MigratedResources {
    MigratedResources {
        current_hp: read_i32_or_warn(
            raw.get("currentHp"),
            CURRENT_HP_MIN,
            CURRENT_HP_MAX,
            default_char.current_hp,
            "PV actuels",
            warnings,
        ),
        max_hp_bonus: read_i32_or_warn(
            raw.get("maxHpBonus"),
            MAX_HP_BONUS_MIN,
            MAX_HP_BONUS_MAX,
            0,
            "Bonus de PV max",
            warnings,
        ),
        current_dr: read_i32_or_warn(
            raw.get("currentDr"),
            CURRENT_DR_PC_MIN,
            CURRENT_DR_PC_MAX,
            default_char.current_dr,
            "DR actuels",
            warnings,
        ),
        current_pc: read_i32_or_warn(
            raw.get("currentPc"),
            CURRENT_DR_PC_MIN,
            CURRENT_DR_PC_MAX,
            default_char.current_pc,
            "PC actuels",
            warnings,
        ),
        current_pm: read_i32_or_warn(
            raw.get("currentPm"),
            CURRENT_PM_MIN,
            CURRENT_PM_MAX,
            default_char.current_pm,
            "PM/PE actuels",
            warnings,
        ),
    }
}

fn build_migrated_record(
    raw: &Map<String, Value>,
    default_char: &CharacterRecord,
    rules: &RulesDatabase,
    warnings: &mut Vec<String>,
) -> CharacterRecord {
    let people_id = as_str_or(raw.get("peopleId"), &default_char.people_id);
    let level = read_u8_or_warn(
        raw.get("level"),
        LEVEL_MIN,
        LEVEL_MAX,
        1,
        "Niveau",
        warnings,
    );
    let stats_prog = migrate_stats_and_progression(raw, default_char, &people_id, rules, warnings);
    let (selected_path_ids, acquired_abilities) =
        migrate_paths_and_abilities(raw, default_char, warnings);
    let (path_rank_choices, external_ability_choices) = migrate_ability_choices(raw, warnings);
    let use_historical_paths =
        migrate_use_historical_paths(raw, &selected_path_ids, &acquired_abilities, rules);
    let languages = migrate_languages(raw, &people_id, rules, warnings);
    let secondary_talents =
        filter_non_empty_strings(raw, "secondaryTalents", MAX_LEN_SMALL_LIST, warnings);
    let resources = migrate_resources(raw, default_char, warnings);
    let (_, now_iso) = generate_character_id_and_timestamp();
    let creation_completed = migrate_creation_completed(raw, level, warnings);

    CharacterRecord {
        id: as_non_empty_str(raw.get("id")).unwrap_or_else(|| default_char.id.clone()),
        editor: crate::APP_EDITOR.to_string(),
        version: as_str_or(raw.get("version"), crate::APP_VERSION),
        updated_at: opt_str(raw, "updatedAt").unwrap_or(now_iso),
        creation_completed: Some(creation_completed),
        name: as_non_empty_str(raw.get("name")).unwrap_or_else(|| "Héros sans nom".to_string()),
        player_name: as_str_or(raw.get("playerName"), ""),
        portrait: migrate_portrait(raw, warnings),
        sex: as_str_or(raw.get("sex"), "Masculin"),
        age: as_str_or(raw.get("age"), ""),
        starting_age_category: raw
            .get("startingAgeCategory")
            .and_then(|v| serde_json::from_value(v.clone()).ok()),
        very_young_bonus: raw
            .get("veryYoungBonus")
            .and_then(|v| serde_json::from_value(v.clone()).ok()),
        height: as_str_or(raw.get("height"), ""),
        weight: as_str_or(raw.get("weight"), ""),
        physical_traits: as_str_or(raw.get("physicalTraits"), ""),
        languages,
        secondary_talents,
        background: as_str_or(raw.get("background"), ""),
        ideal: as_str_or(raw.get("ideal"), ""),
        flaw: as_str_or(raw.get("flaw"), ""),
        notes: as_str_or(raw.get("notes"), ""),
        deity: opt_str(raw, "deity"),
        divine_ability_replaced_path_id: as_non_empty_str(raw.get("divineAbilityReplacedPathId")),
        use_historical_paths,
        wild_elf_alias: raw.get("wildElfAlias").and_then(Value::as_bool),
        expert_profession: as_non_empty_str(raw.get("expertProfession")),
        expert_special_talent: as_non_empty_str(raw.get("expertSpecialTalent")),
        people_id,
        profile_id: as_str_or(raw.get("profileId"), &default_char.profile_id),
        profile_family: raw
            .get("profileFamily")
            .and_then(Value::as_str)
            .and_then(parse_profile_family),
        is_hybrid: raw.get("isHybrid").and_then(Value::as_bool),
        secondary_profile_id: opt_str(raw, "secondaryProfileId"),
        level,
        base_stats: stats_prog.base_stats,
        stat_array_preset: migrate_stat_array_preset(raw, &stats_prog.base_stats, rules),
        racial_stat_choices: stats_prog.racial_stat_choices,
        racial_stat_modifiers: stats_prog.racial_stat_modifiers,
        manual_stat_bonuses: stats_prog.manual_stat_bonuses,
        selected_path_ids,
        acquired_abilities,
        path_rank_choices,
        external_ability_choices,
        human_diversity: migrate_human_diversity(raw),
        progression_history: stats_prog.progression_history,
        current_hp: resources.current_hp,
        max_hp_bonus: resources.max_hp_bonus,
        level_up_hp_gains: stats_prog.level_up_hp_gains,
        half_hp_pending: raw.get("halfHpPending").and_then(Value::as_bool),
        current_dr: resources.current_dr,
        current_pc: resources.current_pc,
        current_pm: resources.current_pm,
        equipped_armor_id: opt_str(raw, "equippedArmorId"),
        equipped_shield_id: opt_str(raw, "equippedShieldId"),
        equipped_armor_custom: parse_armor_custom_value(
            raw.get("equippedArmorCustom"),
            "equippedArmorCustom",
            warnings,
        ),
        equipped_shield_custom: parse_armor_custom_value(
            raw.get("equippedShieldCustom"),
            "equippedShieldCustom",
            warnings,
        ),
        armor_customizations: migrate_armor_customizations_map(raw, warnings),
        weapons: migrate_weapons(raw, &default_char.weapons, warnings),
        inventory: migrate_inventory(raw, &default_char.inventory, warnings),
        magic_items: migrate_magic_items(raw, warnings),
        magic_rules: migrate_magic_rules(raw, warnings),
        coins: migrate_coins(raw, warnings),
    }
}

fn repair_corrupted_hp_gains(record: &mut CharacterRecord, rules: &RulesDatabase) {
    if record.level_up_hp_gains.is_empty() {
        return;
    }
    let Some(profile) = rules.profiles.get(&record.profile_id) else {
        return;
    };
    let expected_lvl1_base =
        crate::engine::resources::compute_level1_base_hp(record, profile, rules);
    if record.level <= 1 && record.progression_history.is_empty() {
        if record.level_up_hp_gains.as_slice() != [expected_lvl1_base] {
            record.level_up_hp_gains.clear();
        }
        return;
    }

    let expected_len = usize::from(record.level);
    let is_corrupted = record.level_up_hp_gains.len() != expected_len
        || (!record.progression_history.is_empty()
            && record.level_up_hp_gains.first().copied() != Some(expected_lvl1_base));
    if !is_corrupted {
        return;
    }

    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family);
    let mut rebuilt = Vec::with_capacity(expected_len);
    rebuilt.push(expected_lvl1_base);
    let mut pending_half = false;
    let mut step_gains = Vec::with_capacity(expected_len.saturating_sub(1));

    for lvl in 2..=record.level {
        let abilities = record
            .progression_history
            .iter()
            .find(|s| s.level == lvl)
            .map_or(&[][..], |s| s.abilities_learned.as_slice());
        let base_hp = match crate::engine::progression::calculate_level_up_hp_gain(
            record,
            abilities,
            pending_half,
            rules,
        ) {
            Ok(hp_res) => {
                pending_half = hp_res.new_half_hp_pending;
                hp_res.base_hp
            }
            Err(_) => profile_hp,
        };
        rebuilt.push(base_hp);
        step_gains.push((lvl, base_hp));
    }

    record.level_up_hp_gains = rebuilt;
    record.half_hp_pending = if pending_half { Some(true) } else { None };
    for (lvl, base_hp) in step_gains {
        for step in &mut record.progression_history {
            if step.level == lvl {
                step.hp_gain = base_hp;
            }
        }
    }
}

/// Valide et migre un JSON de fiche potentiellement incomplet ou issu d'une version antérieure.
pub fn validate_and_migrate_record(data: &Value, rules: &RulesDatabase) -> ValidationResult {
    let default_char = default_character_record(rules);
    let mut warnings: Vec<String> = Vec::new();

    let Some(raw) = data.as_object() else {
        return ValidationResult {
            is_valid: false,
            is_fatal: true,
            character: default_char,
            warnings: vec![
                "Données invalides : un objet JSON de personnage COF2 est attendu.".to_string(),
            ],
        };
    };

    if !is_recognizable_cof2_object(raw) {
        return ValidationResult {
            is_valid: false,
            is_fatal: true,
            character: default_char,
            warnings: vec![
                "Fichier invalide : aucun champ de fiche COF2 reconnaissable n'a été trouvé."
                    .to_string(),
            ],
        };
    }

    let mut migrated = build_migrated_record(raw, &default_char, rules, &mut warnings);
    migrate_legacy_expert_pro_path(&mut migrated);
    repair_corrupted_hp_gains(&mut migrated, rules);
    ValidationResult {
        is_valid: warnings.is_empty(),
        is_fatal: false,
        character: migrated,
        warnings,
    }
}
