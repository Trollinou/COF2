use crate::engine::age::{
    age_creation_max_rank, allowed_age_range, default_age_string_for_people, parse_character_age,
};
use crate::engine::equipment::{get_default_equipment_for_profile, sanitize_character_equipment};
use crate::engine::paths::{
    can_use_voie_du_mage, get_profile_all_pool_path_ids, get_specialist_divine_ability_deity,
    has_conflicting_path, has_mage_creation_bonus, is_domain_path,
    is_geo_path_forbidden_for_record, is_historical_geo_path, is_historical_mode,
    is_historical_path, is_historical_pro_path, is_racial_replacement_path,
    is_valid_racial_path_for_people, is_valid_third_path_for_record,
};
use crate::engine::stats::{
    compute_racial_stat_modifiers, compute_racial_stat_modifiers_for_people_mode, empty_stat_map,
    human_lowest_eligible_stats, ALL_STAT_CODES,
};
use crate::engine::RulesEngine;
use crate::models::{
    AcquiredAbility, CharacterRecord, CharacterWeaponInstance, Coins, InventoryItem,
    StartingAgeCategory, StatBlock, StatCode, WeaponCategory,
};
use crate::rules::{PeopleStatic, RacialStatOption, RulesDatabase};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;
#[cfg(target_arch = "wasm32")]
use std::sync::atomic::{AtomicU64, Ordering};
#[cfg(not(target_arch = "wasm32"))]
use std::time::{SystemTime, UNIX_EPOCH};

#[cfg(target_arch = "wasm32")]
static WASM_CLOCK_MILLIS: AtomicU64 = AtomicU64::new(0);
#[cfg(target_arch = "wasm32")]
static WASM_ID_SEQ: AtomicU64 = AtomicU64::new(1);

/// Met à jour l'horloge UTC (millisecondes depuis l'époque Unix) utilisée sous `wasm32`.
#[cfg(target_arch = "wasm32")]
pub fn set_wasm_clock_millis(millis: u64) {
    WASM_CLOCK_MILLIS.store(millis, Ordering::Relaxed);
}

#[cfg(not(target_arch = "wasm32"))]
pub(crate) fn generate_character_id_and_timestamp() -> (String, String) {
    let duration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let millis = duration.as_millis();
    let sub_nanos = duration.subsec_nanos();
    let id = format!("char_{millis}_{sub_nanos:09x}");
    let secs = duration.as_secs();
    let iso = format_unix_secs_iso(secs, duration.subsec_millis());
    (id, iso)
}

#[cfg(target_arch = "wasm32")]
pub(crate) fn generate_character_id_and_timestamp() -> (String, String) {
    let millis = u128::from(WASM_CLOCK_MILLIS.load(Ordering::Relaxed));
    let seq = WASM_ID_SEQ.fetch_add(1, Ordering::Relaxed);
    let id = format!("char_{millis}_{seq:09x}");
    let secs = (millis / 1_000) as u64;
    let sub_millis = (millis % 1_000) as u32;
    let iso = format_unix_secs_iso(secs, sub_millis);
    (id, iso)
}

fn format_unix_secs_iso(secs: u64, millis: u32) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hours = rem / 3_600;
    let minutes = (rem % 3_600) / 60;
    let seconds = rem % 60;

    // Howard Hinnant civil-from-days algorithm (UTC).
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };

    format!("{year:04}-{m:02}-{d:02}T{hours:02}:{minutes:02}:{seconds:02}.{millis:03}Z")
}

/// Retourne l'identifiant de la voie raciale d'un peuple, avec choix explicite optionnel.
pub(crate) fn get_racial_path_id_with_choice(
    people_id: &str,
    chosen_racial_path_id: Option<&str>,
    rules: &RulesDatabase,
) -> String {
    if let Some(chosen) = chosen_racial_path_id {
        if !chosen.is_empty() {
            return chosen.to_string();
        }
    }
    if let Some(people) = rules.peoples.get(people_id) {
        if let Some(ref explicit) = people.racial_path_id {
            if !explicit.is_empty() {
                return explicit.clone();
            }
        }
        if let Some(ref selectable) = people.selectable_racial_paths {
            if let Some(first) = selectable.first() {
                return first.clone();
            }
        }
    }
    if people_id == "humain" {
        "voie-de-l-humain".to_string()
    } else {
        format!("voie-du-{people_id}")
    }
}

pub(crate) fn get_racial_path_id(people_id: &str, rules: &RulesDatabase) -> String {
    get_racial_path_id_with_choice(people_id, None, rules)
}

fn default_starting_inventory(rules: &RulesDatabase) -> Vec<InventoryItem> {
    rules
        .starting_adventurer_kit
        .iter()
        .enumerate()
        .map(|(idx, item)| InventoryItem {
            id: format!("inv_{idx}"),
            name: item.clone(),
            quantity: 1,
            notes: None,
        })
        .collect()
}

fn default_starting_weapons() -> Vec<CharacterWeaponInstance> {
    vec![
        CharacterWeaponInstance {
            id: "w_1".to_string(),
            weapon_ref_id: "epee-longue".to_string(),
            name: "Épée longue".to_string(),
            damage: "1d8".to_string(),
            range: "Contact".to_string(),
            category: WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            attack_stat_used: None,
            attack_stat_source: None,
            ..CharacterWeaponInstance::default()
        },
        CharacterWeaponInstance {
            id: "w_2".to_string(),
            weapon_ref_id: "dague".to_string(),
            name: "Dague".to_string(),
            damage: "1d4".to_string(),
            range: "Contact (ou 10 m)".to_string(),
            category: WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            attack_stat_used: None,
            attack_stat_source: None,
            ..CharacterWeaponInstance::default()
        },
    ]
}

fn default_base_stats() -> StatBlock {
    let mut base_stats = empty_stat_map();
    base_stats.set(StatCode::FOR, 0);
    base_stats.set(StatCode::AGI, 2);
    base_stats.set(StatCode::CON, 1);
    base_stats.set(StatCode::PER, 2);
    base_stats.set(StatCode::INT, 1);
    base_stats.set(StatCode::VOL, 0);
    base_stats.set(StatCode::CHA, -1);
    base_stats
}

fn default_starting_paths(
    profile: Option<&crate::rules::ProfileStatic>,
    people_id: &str,
    rules: &RulesDatabase,
) -> (Vec<String>, Vec<AcquiredAbility>) {
    let racial_path_id = get_racial_path_id(people_id, rules);
    let mut selected_path_ids = Vec::new();
    let mut acquired_abilities = Vec::new();
    if let Some(prof) = profile {
        for p in prof.paths.iter().take(2) {
            selected_path_ids.push(p.clone());
            acquired_abilities.push(AcquiredAbility {
                path_id: p.clone(),
                rank: 1,
            });
        }
    }
    selected_path_ids.push(racial_path_id.clone());
    acquired_abilities.push(AcquiredAbility {
        path_id: racial_path_id,
        rank: 1,
    });
    (selected_path_ids, acquired_abilities)
}

/// Crée un personnage par défaut complet au niveau 1 (équivalent de `createDefaultCharacter`).
pub fn default_character_record(rules: &RulesDatabase) -> CharacterRecord {
    let (id, updated_at) = generate_character_id_and_timestamp();
    let people_id = rules.default_people_id().unwrap_or("humain").to_string();
    let profile_id = rules
        .default_profile_id()
        .unwrap_or("arquebusier")
        .to_string();

    let people = rules.peoples.get(&people_id);
    let profile = rules.profiles.get(&profile_id);
    let base_stats = default_base_stats();

    let racial_stat_choices = vec![StatCode::FOR];
    let racial_stat_modifiers =
        compute_racial_stat_modifiers(&people_id, &racial_stat_choices, None, rules);
    let (selected_path_ids, acquired_abilities) =
        default_starting_paths(profile, &people_id, rules);

    let mut record = CharacterRecord {
        id,
        editor: crate::APP_EDITOR.to_string(),
        version: crate::APP_VERSION.to_string(),
        updated_at,
        creation_completed: Some(true),
        name: "Nouveau Héros".to_string(),
        player_name: String::new(),
        portrait: None,
        sex: "Masculin".to_string(),
        age: people
            .map(|p| default_age_string_for_people(&p.starting_age, &p.life_expectancy, None))
            .unwrap_or_default(),
        starting_age_category: None,
        very_young_bonus: None,
        height: people.map(|p| p.height_range.clone()).unwrap_or_default(),
        weight: people.map(|p| p.weight_range.clone()).unwrap_or_default(),
        physical_traits: people
            .map(|p| p.physical_traits.clone())
            .unwrap_or_default(),
        languages: Vec::new(),
        secondary_talents: Vec::new(),
        background: String::new(),
        ideal: "Courage".to_string(),
        flaw: "Impulsif".to_string(),
        notes: String::new(),
        deity: None,
        divine_ability_replaced_path_id: None,
        use_historical_paths: None,
        wild_elf_alias: None,
        expert_profession: None,
        expert_special_talent: None,
        people_id,
        profile_id,
        profile_family: None,
        is_hybrid: None,
        secondary_profile_id: None,
        level: 1,
        base_stats,
        stat_array_preset: Some("polyvalent".to_string()),
        racial_stat_choices,
        racial_stat_modifiers,
        manual_stat_bonuses: StatBlock::default(),
        selected_path_ids,
        acquired_abilities,
        path_rank_choices: HashMap::new(),
        external_ability_choices: HashMap::new(),
        human_diversity: None,
        progression_history: Vec::new(),
        current_hp: 10,
        max_hp_bonus: 0,
        level_up_hp_gains: Vec::new(),
        half_hp_pending: None,
        current_dr: 3,
        current_pc: 2,
        current_pm: 0,
        equipped_armor_id: Some("cuir-simple".to_string()),
        equipped_shield_id: None,
        equipped_armor_custom: None,
        equipped_shield_custom: None,
        armor_customizations: HashMap::new(),
        weapons: default_starting_weapons(),
        inventory: default_starting_inventory(rules),
        magic_items: Vec::new(),
        magic_rules: None,
        coins: Coins {
            pa: 12,
            pc: 0,
            po: 0,
            pp: 0,
        },
    };

    if let Ok(computed) = RulesEngine::compute_sheet(&record, rules) {
        record.current_hp = computed.max_hp;
        record.current_dr = computed.max_dr;
        record.current_pc = computed.max_pc;
        record.current_pm = computed.max_pm;
    }

    record
}

/// Crée une fiche vierge pour le wizard de création sans choix présélectionnés.
pub fn blank_wizard_character_record(rules: &RulesDatabase) -> CharacterRecord {
    let (id, updated_at) = generate_character_id_and_timestamp();
    CharacterRecord {
        id,
        editor: crate::APP_EDITOR.to_string(),
        version: crate::APP_VERSION.to_string(),
        updated_at,
        creation_completed: Some(false),
        name: String::new(),
        player_name: String::new(),
        portrait: None,
        sex: String::new(),
        age: String::new(),
        starting_age_category: None,
        very_young_bonus: None,
        height: String::new(),
        weight: String::new(),
        physical_traits: String::new(),
        languages: Vec::new(),
        secondary_talents: Vec::new(),
        background: String::new(),
        ideal: String::new(),
        flaw: String::new(),
        notes: String::new(),
        deity: None,
        divine_ability_replaced_path_id: None,
        use_historical_paths: None,
        wild_elf_alias: None,
        expert_profession: None,
        expert_special_talent: None,
        people_id: String::new(),
        profile_id: String::new(),
        profile_family: None,
        is_hybrid: None,
        secondary_profile_id: None,
        level: 1,
        base_stats: empty_stat_map(),
        stat_array_preset: Some(String::new()),
        racial_stat_choices: Vec::new(),
        racial_stat_modifiers: empty_stat_map(),
        manual_stat_bonuses: StatBlock::default(),
        selected_path_ids: Vec::new(),
        acquired_abilities: Vec::new(),
        path_rank_choices: HashMap::new(),
        external_ability_choices: HashMap::new(),
        human_diversity: None,
        progression_history: Vec::new(),
        current_hp: 0,
        max_hp_bonus: 0,
        level_up_hp_gains: Vec::new(),
        half_hp_pending: None,
        current_dr: 0,
        current_pc: 0,
        current_pm: 0,
        equipped_armor_id: None,
        equipped_shield_id: None,
        equipped_armor_custom: None,
        equipped_shield_custom: None,
        armor_customizations: HashMap::new(),
        weapons: Vec::new(),
        inventory: default_starting_inventory(rules),
        magic_items: Vec::new(),
        magic_rules: None,
        coins: Coins {
            pa: 0,
            pc: 0,
            po: 0,
            pp: 0,
        },
    }
}

fn default_racial_stat_choices(
    people: &PeopleStatic,
    preserve_empty_choices: bool,
) -> Vec<StatCode> {
    if preserve_empty_choices {
        return Vec::new();
    }
    people
        .stat_choices
        .as_ref()
        .map(|choices| {
            choices
                .iter()
                .map(|c| match c.options.first() {
                    Some(RacialStatOption::Stat(st)) => *st,
                    _ => StatCode::FOR,
                })
                .collect()
        })
        .unwrap_or_default()
}

fn default_paths_from_profile(
    profile: Option<&crate::rules::ProfileStatic>,
    sec_profile: Option<&crate::rules::ProfileStatic>,
    current_profile_paths: &[String],
    racial_path_id: &str,
    existing_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> (Vec<String>, Vec<AcquiredAbility>) {
    let fallback_profile = profile.or_else(|| {
        rules
            .default_profile_id()
            .and_then(|id| rules.profiles.get(id))
    });
    let p1 = current_profile_paths
        .first()
        .cloned()
        .or_else(|| fallback_profile.and_then(|fp| fp.paths.first().cloned()))
        .unwrap_or_default();
    let p2 = current_profile_paths
        .get(1)
        .cloned()
        .or_else(|| {
            sec_profile
                .and_then(|sp| sp.paths.first().cloned())
                .or_else(|| {
                    fallback_profile.and_then(|fp| {
                        fp.paths
                            .iter()
                            .find(|id| id.as_str() != p1)
                            .cloned()
                            .or_else(|| fp.paths.get(1).cloned())
                    })
                })
        })
        .unwrap_or_default();

    let paths = vec![p1.clone(), p2.clone(), racial_path_id.to_string()];
    let mut acq: Vec<AcquiredAbility> = existing_abilities
        .iter()
        .filter(|a| a.path_id == p1 || a.path_id == p2)
        .cloned()
        .collect();
    acq.push(AcquiredAbility {
        path_id: racial_path_id.to_string(),
        rank: 1,
    });
    (paths, acq)
}

fn rebuild_racial_paths(
    record: &CharacterRecord,
    people_id: &str,
    racial_path_id: &str,
    preserve_empty_choices: bool,
    rules: &RulesDatabase,
) -> (Vec<String>, Vec<AcquiredAbility>) {
    let profile = rules.profiles.get(&record.profile_id);
    let sec_profile = if record.is_hybrid.unwrap_or(false) {
        record
            .secondary_profile_id
            .as_ref()
            .and_then(|id| rules.profiles.get(id))
    } else {
        None
    };

    let mut all_profile_paths = Vec::new();
    if let Some(p) = profile {
        all_profile_paths.extend(get_profile_all_pool_path_ids(p));
    }
    if let Some(sp) = sec_profile {
        all_profile_paths.extend(get_profile_all_pool_path_ids(sp));
    }

    let current_profile_paths: Vec<String> = record
        .selected_path_ids
        .iter()
        .filter(|id| all_profile_paths.contains(id))
        .cloned()
        .collect();

    if !preserve_empty_choices {
        return default_paths_from_profile(
            profile,
            sec_profile,
            &current_profile_paths,
            racial_path_id,
            &record.acquired_abilities,
            rules,
        );
    }

    let mut temp_for_check = record.clone();
    temp_for_check.people_id = people_id.to_string();
    temp_for_check.selected_path_ids = if racial_path_id.is_empty() {
        Vec::new()
    } else {
        vec![racial_path_id.to_string()]
    };
    let preserved_historical_paths: Vec<String> = record
        .selected_path_ids
        .iter()
        .filter(|id| {
            is_historical_path(id, rules) && !is_geo_path_forbidden_for_record(&temp_for_check, id)
        })
        .cloned()
        .collect();

    let mut paths = current_profile_paths.clone();
    if !racial_path_id.is_empty() {
        paths.push(racial_path_id.to_string());
    }
    for hp in &preserved_historical_paths {
        if !paths.contains(hp) {
            paths.push(hp.clone());
        }
    }
    let mut acq: Vec<AcquiredAbility> = record
        .acquired_abilities
        .iter()
        .filter(|a| {
            current_profile_paths.contains(&a.path_id)
                || preserved_historical_paths.contains(&a.path_id)
        })
        .cloned()
        .collect();
    if !racial_path_id.is_empty() {
        acq.push(AcquiredAbility {
            path_id: racial_path_id.to_string(),
            rank: 1,
        });
    }
    (paths, acq)
}

fn is_asexual_label(sex: &str) -> bool {
    let trimmed = sex.trim();
    trimmed.eq_ignore_ascii_case("asexué") || trimmed.eq_ignore_ascii_case("asexue")
}

fn resolve_racial_sex_and_age(
    record: &CharacterRecord,
    people_id: &str,
    people: &PeopleStatic,
    prev_fixed_sex: Option<&str>,
    preserve_empty_choices: bool,
) -> (String, String) {
    let next_sex = if let Some(ref fixed) = people.fixed_sex {
        fixed.clone()
    } else if (preserve_empty_choices && prev_fixed_sex.is_some()) || is_asexual_label(&record.sex)
    {
        String::new()
    } else {
        record.sex.clone()
    };

    let preserved_age = if record.people_id == people_id {
        parse_character_age(&record.age).and_then(|parsed| {
            let (min_age, max_age) = allowed_age_range(
                &people.starting_age,
                &people.life_expectancy,
                record.starting_age_category,
            );
            (parsed >= min_age && parsed <= max_age).then(|| record.age.clone())
        })
    } else {
        None
    };

    let next_age = preserved_age.unwrap_or_else(|| {
        default_age_string_for_people(
            &people.starting_age,
            &people.life_expectancy,
            record.starting_age_category,
        )
    });

    (next_sex, next_age)
}

fn requires_explicit_racial_choice(people: &PeopleStatic) -> bool {
    people.racial_path_id.is_none()
        && people
            .selectable_racial_paths
            .as_ref()
            .is_some_and(|v| !v.is_empty())
}

/// Applique les valeurs raciales par défaut lors du choix ou changement de peuple.
pub fn apply_racial_defaults(
    record: &CharacterRecord,
    people_id: &str,
    chosen_racial_path_id: Option<&str>,
    preserve_empty_choices: bool,
    rules: &RulesDatabase,
) -> CharacterRecord {
    let Some(people) = rules.peoples.get(people_id) else {
        return record.clone();
    };

    let racial_stat_choices = default_racial_stat_choices(people, preserve_empty_choices);
    let racial_path_id = if preserve_empty_choices
        && requires_explicit_racial_choice(people)
        && chosen_racial_path_id.is_none_or(str::is_empty)
    {
        String::new()
    } else {
        get_racial_path_id_with_choice(people_id, chosen_racial_path_id, rules)
    };

    let (updated_paths, updated_acquired) = rebuild_racial_paths(
        record,
        people_id,
        &racial_path_id,
        preserve_empty_choices,
        rules,
    );

    let mut next_armor_id = record.equipped_armor_id.clone();
    if let Some(pref) = people
        .equipment_rules
        .as_ref()
        .and_then(|er| er.preferred_armor_id.as_ref())
    {
        if next_armor_id.is_some()
            && crate::engine::equipment::is_armor_allowed(
                Some(pref),
                &record.profile_id,
                record.secondary_profile_id.as_deref(),
                Some(people_id),
                rules,
            )
        {
            next_armor_id = Some(pref.clone());
        }
    }

    let prev_fixed_sex = rules
        .peoples
        .get(&record.people_id)
        .and_then(|p| p.fixed_sex.as_deref());
    let (next_sex, next_age) = resolve_racial_sex_and_age(
        record,
        people_id,
        people,
        prev_fixed_sex,
        preserve_empty_choices,
    );
    let (_, updated_at) = generate_character_id_and_timestamp();
    let racial_stat_modifiers = compute_racial_stat_modifiers_for_people_mode(
        Some(people),
        &racial_stat_choices,
        None,
        !preserve_empty_choices,
    );

    let mut updated = record.clone();
    updated.people_id = people_id.to_string();
    if people_id != "elfe-sylvain" {
        updated.wild_elf_alias = None;
    }
    updated.sex = next_sex;
    updated.equipped_armor_id = next_armor_id;
    updated.age = next_age;
    updated.height = if preserve_empty_choices {
        String::new()
    } else {
        people.height_range.clone()
    };
    updated.weight = if preserve_empty_choices {
        String::new()
    } else {
        people.weight_range.clone()
    };
    updated.physical_traits = people.physical_traits.clone();
    updated.languages = Vec::new();
    updated.secondary_talents = Vec::new();
    updated.racial_stat_choices = racial_stat_choices;
    updated.racial_stat_modifiers = racial_stat_modifiers;
    updated.selected_path_ids = updated_paths;
    updated.acquired_abilities = updated_acquired;
    if !crate::engine::diversity::has_human_diversity_rank1(&updated) {
        updated.human_diversity = None;
    }
    updated.updated_at = updated_at;

    let mut final_rec = if !updated.profile_id.is_empty() {
        sanitize_character_equipment(&updated, rules)
    } else {
        updated
    };
    if let Ok(computed) = RulesEngine::compute_sheet(&final_rec, rules) {
        final_rec.current_hp = computed.max_hp;
        final_rec.current_dr = computed.max_dr;
        final_rec.current_pc = computed.max_pc;
        final_rec.current_pm = computed.max_pm;
    }

    final_rec
}

pub const POINT_BUY_BASE_BUDGET: i32 = 7;
pub const POINT_BUY_MAX_WEAK_STATS: i32 = 2;
pub const POINT_BUY_MIN_VALUE: i32 = -1;
pub const POINT_BUY_MAX_VALUE: i32 = 4;

fn point_buy_cost(val: i32) -> i32 {
    match val {
        -1 | 0 => 0,
        1 => 1,
        2 => 2,
        3 => 4,
        4 => 6,
        _ => 0,
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PointBuyEvaluation {
    pub base_budget: i32,
    pub weak_count: i32,
    pub bonus_budget: i32,
    pub total_budget: i32,
    pub spent: i32,
    pub remaining: i32,
    pub too_many_weak_stats: bool,
    pub has_out_of_range_values: bool,
    pub is_valid: bool,
    pub is_complete: bool,
}

/// Évalue les caractéristiques de base selon la méthode par achat COF2 (budget 7 pts).
pub fn evaluate_point_buy_stats(base_stats: &StatBlock) -> PointBuyEvaluation {
    let mut weak_count = 0;
    let mut spent = 0;
    let mut has_out_of_range_values = false;

    for code in ALL_STAT_CODES {
        let val = base_stats.get(code);
        if !(POINT_BUY_MIN_VALUE..=POINT_BUY_MAX_VALUE).contains(&val) {
            has_out_of_range_values = true;
        } else if val == -1 {
            weak_count += 1;
        } else {
            spent += point_buy_cost(val);
        }
    }

    let too_many_weak_stats = weak_count > POINT_BUY_MAX_WEAK_STATS;
    let bonus_budget = weak_count.min(POINT_BUY_MAX_WEAK_STATS);
    let total_budget = POINT_BUY_BASE_BUDGET + bonus_budget;
    let remaining = total_budget - spent;
    let is_valid = !has_out_of_range_values && !too_many_weak_stats && remaining >= 0;
    let is_complete = is_valid && remaining == 0;

    PointBuyEvaluation {
        base_budget: POINT_BUY_BASE_BUDGET,
        weak_count,
        bonus_budget,
        total_budget,
        spent,
        remaining,
        too_many_weak_stats,
        has_out_of_range_values,
        is_valid,
        is_complete,
    }
}

/// Détecte le tableau de caractéristiques prédéfini correspondant, ou `"achat"`.
pub fn detect_characteristic_array_preset(base_stats: &StatBlock, rules: &RulesDatabase) -> String {
    let mut current: Vec<i32> = ALL_STAT_CODES
        .iter()
        .map(|code| base_stats.get(*code))
        .collect();
    current.sort_by(|a, b| b.cmp(a));

    for arr in &rules.characteristic_arrays {
        let mut preset = arr.values.clone();
        preset.sort_by(|a, b| b.cmp(a));
        if current == preset {
            return arr.id.clone();
        }
    }

    "achat".to_string()
}

fn collect_profile_and_secondary_paths(
    record: &CharacterRecord,
    rules: &RulesDatabase,
    include_optional: bool,
) -> Vec<String> {
    let mut out = Vec::new();
    let mut push_profile = |pid: &str| {
        if let Some(p) = rules.profiles.get(pid) {
            if include_optional {
                out.extend(get_profile_all_pool_path_ids(p));
            } else {
                out.extend(p.paths.iter().cloned());
            }
        }
    };
    push_profile(&record.profile_id);
    if record.is_hybrid.unwrap_or(false) {
        if let Some(ref sec_id) = record.secondary_profile_id {
            push_profile(sec_id);
        }
    }
    out
}

fn prune_invalid_wizard_paths(
    updated: &mut CharacterRecord,
    all_profile_paths: &[String],
    is_hist: bool,
    rules: &RulesDatabase,
) {
    let invalid_paths: Vec<String> = updated
        .selected_path_ids
        .iter()
        .filter(|id| {
            let is_profile_path = all_profile_paths.contains(id);
            let is_valid_hist = is_hist
                && is_historical_path(id, rules)
                && !is_geo_path_forbidden_for_record(updated, id);
            let is_valid_third = is_valid_third_path_for_record(updated, id, rules);
            !is_profile_path && !is_valid_hist && !is_valid_third
        })
        .cloned()
        .collect();

    for invalid_id in &invalid_paths {
        updated.selected_path_ids.retain(|id| id != invalid_id);
        if is_domain_path(invalid_id, rules) {
            updated.deity = None;
            updated.divine_ability_replaced_path_id = None;
        }
        updated
            .acquired_abilities
            .retain(|a| &a.path_id != invalid_id);
    }

    if !is_hist {
        updated
            .acquired_abilities
            .retain(|a| !is_historical_path(&a.path_id, rules));
        return;
    }

    let (mut seen_profile, mut seen_geo, mut seen_pro) = (false, false, false);
    let mut kept_ids = Vec::new();
    for id in &updated.selected_path_ids {
        if all_profile_paths.contains(id) {
            if !seen_profile {
                seen_profile = true;
                kept_ids.push(id.clone());
            }
        } else if is_historical_geo_path(id, rules) {
            if !seen_geo && !is_geo_path_forbidden_for_record(updated, id) {
                seen_geo = true;
                kept_ids.push(id.clone());
            }
        } else if is_historical_pro_path(id, rules) {
            if !seen_pro {
                seen_pro = true;
                kept_ids.push(id.clone());
            }
        } else {
            kept_ids.push(id.clone());
        }
    }
    updated.selected_path_ids = kept_ids;
    updated.acquired_abilities.retain(|a| {
        updated.selected_path_ids.contains(&a.path_id)
            || is_racial_replacement_path(&a.path_id, rules)
    });
}

/// Maintient la cohérence des voies et des rangs 2 gratuits lors de la création.
pub fn sanitize_wizard_paths(record: &CharacterRecord, rules: &RulesDatabase) -> CharacterRecord {
    if record.level > 1 {
        return record.clone();
    }
    if !rules.profiles.contains_key(&record.profile_id) {
        return record.clone();
    }
    let Some(people) = rules.peoples.get(&record.people_id) else {
        return record.clone();
    };

    let all_profile_paths = collect_profile_and_secondary_paths(record, rules, true);
    let is_priest =
        record.profile_id == "pretre" || record.secondary_profile_id.as_deref() == Some("pretre");
    let is_mage = can_use_voie_du_mage(record, rules);

    let mut updated = record.clone();
    let is_hist = is_historical_mode(&updated, rules);
    if is_hist {
        updated.is_hybrid = None;
        updated.secondary_profile_id = None;
    }

    prune_invalid_wizard_paths(&mut updated, &all_profile_paths, is_hist, rules);

    if !is_priest {
        updated.deity = None;
        updated.divine_ability_replaced_path_id = None;
    }

    if let Some(ref replaced_pid) = updated.divine_ability_replaced_path_id {
        if !all_profile_paths.contains(replaced_pid)
            || !updated.selected_path_ids.contains(replaced_pid)
            || get_specialist_divine_ability_deity(&updated, rules).is_none()
        {
            updated.divine_ability_replaced_path_id = None;
        }
    }

    let existing_third_path = updated
        .selected_path_ids
        .iter()
        .find(|id| is_valid_third_path_for_record(&updated, id, rules))
        .cloned();
    if existing_third_path.is_none()
        && !is_priest
        && !is_mage
        && !requires_explicit_racial_choice(people)
    {
        let expected_racial = get_racial_path_id(&record.people_id, rules);
        if !expected_racial.is_empty() {
            updated.selected_path_ids.push(expected_racial.clone());
            if !updated
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == expected_racial && a.rank == 1)
            {
                updated.acquired_abilities.push(AcquiredAbility {
                    path_id: expected_racial,
                    rank: 1,
                });
            }
        }
    }

    let mage_max = if has_mage_creation_bonus(&updated, rules) {
        2
    } else {
        1
    };
    let max_allowed_rank = age_creation_max_rank(updated.starting_age_category).max(mage_max);
    updated
        .acquired_abilities
        .retain(|a| is_historical_path(&a.path_id, rules) || a.rank <= max_allowed_rank);

    if updated.starting_age_category != Some(StartingAgeCategory::TresJeune) {
        updated.very_young_bonus = None;
    }

    updated
}

/// Sélectionne un profil dans le wizard et réinitialise les voies, l'équipement et les ressources.
pub fn select_profile_with_defaults(
    record: &CharacterRecord,
    profile_id: &str,
    rules: &RulesDatabase,
) -> CharacterRecord {
    if !rules.profiles.contains_key(profile_id) {
        return record.clone();
    }

    let mut temp = record.clone();
    let is_hist = is_historical_mode(&temp, rules);
    temp.profile_id = profile_id.to_string();
    temp.profile_family = None;
    if is_hist {
        temp.is_hybrid = None;
        temp.secondary_profile_id = None;
    }

    let existing_racial = record
        .selected_path_ids
        .iter()
        .find(|id| is_valid_racial_path_for_people(&record.people_id, id, rules))
        .cloned();
    let existing_historical: Vec<String> = if is_hist {
        record
            .selected_path_ids
            .iter()
            .filter(|id| {
                is_historical_path(id, rules) && !is_geo_path_forbidden_for_record(&temp, id)
            })
            .cloned()
            .collect()
    } else {
        Vec::new()
    };

    let is_priest =
        profile_id == "pretre" || temp.secondary_profile_id.as_deref() == Some("pretre");
    let is_mage = can_use_voie_du_mage(&temp, rules);

    let mut next_selected_paths = Vec::new();
    let mut next_acquired = Vec::new();

    for hp in &existing_historical {
        next_selected_paths.push(hp.clone());
        let preserved_ranks: Vec<AcquiredAbility> = record
            .acquired_abilities
            .iter()
            .filter(|a| &a.path_id == hp)
            .cloned()
            .collect();
        if preserved_ranks.is_empty() {
            next_acquired.push(AcquiredAbility {
                path_id: hp.clone(),
                rank: 1,
            });
        } else {
            next_acquired.extend(preserved_ranks);
        }
    }

    if !is_priest && !is_mage {
        let needs_explicit = rules
            .peoples
            .get(&record.people_id)
            .is_some_and(requires_explicit_racial_choice);

        let racial_path_id = existing_racial.unwrap_or_else(|| {
            if !needs_explicit && !record.people_id.is_empty() {
                get_racial_path_id(&record.people_id, rules)
            } else {
                String::new()
            }
        });

        if !racial_path_id.is_empty() {
            next_selected_paths.push(racial_path_id.clone());
            next_acquired.push(AcquiredAbility {
                path_id: racial_path_id,
                rank: 1,
            });
        }
    }

    let effective_people = if record.people_id.is_empty() {
        "humain"
    } else {
        &record.people_id
    };
    let default_eq = get_default_equipment_for_profile(profile_id, effective_people, rules);

    let (_, updated_at) = generate_character_id_and_timestamp();
    temp.deity = None;
    temp.divine_ability_replaced_path_id = None;
    temp.selected_path_ids = next_selected_paths;
    temp.acquired_abilities = next_acquired;
    temp.path_rank_choices.retain(|k, _| {
        existing_historical
            .iter()
            .any(|hp| k.starts_with(&format!("{hp}_")))
    });
    temp.equipped_armor_id = default_eq.armor_id;
    temp.equipped_shield_id = default_eq.shield_id;
    temp.weapons = default_eq.weapons;
    temp.updated_at = updated_at;

    let mut sanitized = sanitize_character_equipment(&temp, rules);
    if let Ok(computed) = RulesEngine::compute_sheet(&sanitized, rules) {
        sanitized.current_hp = computed.max_hp;
        sanitized.current_dr = computed.max_dr;
        sanitized.current_pc = computed.max_pc;
        sanitized.current_pm = computed.max_pm;
    }

    sanitized
}

fn ensure_rank1_acquired(acq: &mut Vec<AcquiredAbility>, pid: &str) {
    if !pid.is_empty() && !acq.iter().any(|a| a.path_id == pid && a.rank == 1) {
        acq.push(AcquiredAbility {
            path_id: pid.to_string(),
            rank: 1,
        });
    }
}

/// Active ou désactive une voie de profil dans le wizard (max 2 voies de profil + conservation 3e voie).
pub fn toggle_wizard_profile_path(
    record: &CharacterRecord,
    path_id: &str,
    rules: &RulesDatabase,
) -> CharacterRecord {
    if !rules.profiles.contains_key(&record.profile_id) {
        return record.clone();
    }

    let all_profile_paths = collect_profile_and_secondary_paths(record, rules, true);
    let is_hist = is_historical_mode(record, rules);
    let current_profile_paths: Vec<String> = record
        .selected_path_ids
        .iter()
        .filter(|id| all_profile_paths.contains(id))
        .cloned()
        .collect();
    let existing_historical: Vec<String> = record
        .selected_path_ids
        .iter()
        .filter(|id| is_historical_path(id, rules))
        .cloned()
        .collect();
    let existing_third = record
        .selected_path_ids
        .iter()
        .find(|id| is_valid_third_path_for_record(record, id, rules))
        .cloned();

    let is_special_third = existing_third
        .as_deref()
        .is_some_and(|id| is_racial_replacement_path(id, rules));
    let racial_path = get_racial_path_id(&record.people_id, rules);
    let third_path = match existing_third.as_deref() {
        Some(t) if is_special_third => t.to_string(),
        Some(t) => get_racial_path_id_with_choice(&record.people_id, Some(t), rules),
        None => String::new(),
    };

    let is_removing = current_profile_paths.iter().any(|id| id == path_id);
    if !is_removing && has_conflicting_path(record, path_id) {
        return record.clone();
    }

    let new_profile_paths: Vec<String> = if is_removing {
        current_profile_paths
            .into_iter()
            .filter(|id| id != path_id)
            .collect()
    } else if is_hist {
        vec![path_id.to_string()]
    } else if current_profile_paths.len() == 2 {
        vec![current_profile_paths[0].clone(), path_id.to_string()]
    } else {
        let mut next = current_profile_paths;
        next.push(path_id.to_string());
        next
    };

    let mut next_selected = new_profile_paths.clone();
    if !third_path.is_empty() {
        next_selected.push(third_path.clone());
    }
    for hp in &existing_historical {
        if !next_selected.contains(hp) {
            next_selected.push(hp.clone());
        }
    }

    let mut next_acquired: Vec<AcquiredAbility> = record
        .acquired_abilities
        .iter()
        .filter(|a| {
            new_profile_paths.contains(&a.path_id)
                || existing_historical.contains(&a.path_id)
                || (!third_path.is_empty()
                    && (a.path_id == third_path || (is_special_third && a.path_id == racial_path)))
        })
        .cloned()
        .collect();

    for pid in &new_profile_paths {
        ensure_rank1_acquired(&mut next_acquired, pid);
    }
    for hp in &existing_historical {
        ensure_rank1_acquired(&mut next_acquired, hp);
    }
    ensure_rank1_acquired(&mut next_acquired, &third_path);
    if is_special_third {
        ensure_rank1_acquired(&mut next_acquired, &racial_path);
    }

    let (_, updated_at) = generate_character_id_and_timestamp();
    let mut updated = record.clone();
    updated.selected_path_ids = next_selected;
    updated.acquired_abilities = next_acquired;
    if updated
        .divine_ability_replaced_path_id
        .as_deref()
        .is_some_and(|pid| !new_profile_paths.iter().any(|p| p == pid))
    {
        updated.divine_ability_replaced_path_id = None;
    }
    updated.updated_at = updated_at;
    updated
}

const HUMAN_LOWEST_TIE_PRIORITY: [StatCode; 7] = [
    StatCode::CON,
    StatCode::PER,
    StatCode::VOL,
    StatCode::AGI,
    StatCode::FOR,
    StatCode::INT,
    StatCode::CHA,
];

fn pick_auto_racial_stat(
    choice: &crate::rules::RacialStatChoice,
    primary: &[StatCode],
    base_stats: &StatBlock,
) -> Option<StatCode> {
    if choice.options.contains(&RacialStatOption::AnyLowest) {
        let eligible = human_lowest_eligible_stats(base_stats);
        return eligible.into_iter().min_by_key(|&st| {
            let prio = HUMAN_LOWEST_TIE_PRIORITY
                .iter()
                .position(|&p| p == st)
                .unwrap_or(7);
            (base_stats.get(st), prio)
        });
    }

    let options: Vec<StatCode> = choice
        .options
        .iter()
        .filter_map(|opt| match opt {
            RacialStatOption::Stat(st) => Some(*st),
            RacialStatOption::AnyLowest => None,
        })
        .collect();

    if choice.value > 0 {
        options
            .into_iter()
            .enumerate()
            .min_by_key(|&(decl_idx, st)| {
                let primary_rank = primary.iter().position(|&p| p == st).unwrap_or(usize::MAX);
                (primary_rank, -base_stats.get(st), decl_idx)
            })
            .map(|(_, st)| st)
    } else {
        options
            .into_iter()
            .enumerate()
            .min_by_key(|&(decl_idx, st)| {
                let is_primary = usize::from(primary.contains(&st));
                let inv_primary_rank = primary
                    .iter()
                    .position(|&p| p == st)
                    .map_or(0usize, |pos| usize::MAX - pos);
                (is_primary, inv_primary_rank, base_stats.get(st), decl_idx)
            })
            .map(|(_, st)| st)
    }
}

fn auto_choose_racial_stat_choices(
    people: &PeopleStatic,
    primary: &[StatCode],
    base_stats: &StatBlock,
) -> Vec<StatCode> {
    let Some(ref choices) = people.stat_choices else {
        return Vec::new();
    };
    choices
        .iter()
        .filter_map(|choice| pick_auto_racial_stat(choice, primary, base_stats))
        .collect()
}

fn max_base_stat_for_people(people: Option<&PeopleStatic>, code: StatCode) -> Option<i32> {
    let people = people?;
    let cap = people
        .max_stats
        .as_ref()?
        .iter()
        .find(|(st, _)| *st == code)
        .map(|(_, c)| *c)?;
    let fixed_mod = people
        .stats
        .as_ref()
        .and_then(|s| s.iter().find(|(st, _)| *st == code).map(|(_, v)| *v))
        .unwrap_or(0);
    Some(cap - fixed_mod)
}

/// Répartit automatiquement les valeurs d'un tableau de caractéristiques selon le profil,
/// et sélectionne des modificateurs raciaux cohérents lorsque le peuple comporte des choix.
pub fn auto_assign_characteristic_array(
    record: &CharacterRecord,
    preset_id: &str,
    rules: &RulesDatabase,
) -> CharacterRecord {
    if preset_id.is_empty() {
        return record.clone();
    }

    let default_primary = [StatCode::FOR, StatCode::AGI, StatCode::CON];
    let primary: &[StatCode] = rules
        .profiles
        .get(&record.profile_id)
        .map(|p| p.primary_stats.as_slice())
        .filter(|s| !s.is_empty())
        .unwrap_or(&default_primary);
    let people_opt = rules.peoples.get(&record.people_id);

    let mut new_base = empty_stat_map();

    if preset_id == "achat" {
        let point_buy_spread = [3, 2, 1];
        for (idx, stat) in primary.iter().enumerate() {
            if let Some(&val) = point_buy_spread.get(idx) {
                let capped = max_base_stat_for_people(people_opt, *stat)
                    .map_or(val, |max_base| val.min(max_base));
                new_base.set(*stat, capped);
            }
        }
    } else {
        let Some(arr) = rules
            .characteristic_arrays
            .iter()
            .find(|a| a.id == preset_id)
        else {
            return record.clone();
        };

        let mut remaining_values = arr.values.clone();
        remaining_values.sort_by(|a, b| b.cmp(a));

        let ordered_stats: Vec<StatCode> = primary
            .iter()
            .copied()
            .chain(
                ALL_STAT_CODES
                    .iter()
                    .copied()
                    .filter(|s| !primary.contains(s)),
            )
            .collect();

        for stat in ordered_stats {
            if remaining_values.is_empty() {
                break;
            }
            let idx = match max_base_stat_for_people(people_opt, stat) {
                Some(max_base) => remaining_values
                    .iter()
                    .position(|&v| v <= max_base)
                    .unwrap_or(remaining_values.len() - 1),
                None => 0,
            };
            let val = remaining_values.remove(idx);
            new_base.set(stat, val);
        }
    }

    let (_, updated_at) = generate_character_id_and_timestamp();
    let mut updated = record.clone();
    updated.base_stats = new_base;
    updated.stat_array_preset = Some(preset_id.to_string());
    if let Some(people) = people_opt {
        updated.racial_stat_choices = auto_choose_racial_stat_choices(people, primary, &new_base);
        updated.racial_stat_modifiers = compute_racial_stat_modifiers_for_people_mode(
            Some(people),
            &updated.racial_stat_choices,
            None,
            false,
        );
    }
    updated.updated_at = updated_at;
    updated
}
