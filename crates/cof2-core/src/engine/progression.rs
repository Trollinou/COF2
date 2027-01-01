use crate::engine::creation::get_racial_path_id;
use crate::engine::grants::resolve_effective_abilities;
use crate::engine::paths::{
    get_conflicting_path_id, get_effective_rank, get_profile_all_pool_path_ids,
    get_specialist_divine_ability_deity, has_conflicting_path, has_mage_creation_bonus,
    is_divine_ability_slot, is_historical_mode, is_historical_path, KEY_ERUDIT_R1, KEY_ERUDIT_R3,
    PATH_VOIE_DES_SOINS, PATH_VOIE_DE_LA_CORRUPTION,
};
use crate::engine::resources::compute_level1_base_hp;
use crate::engine::stats;
use crate::engine::RulesEngine;
use crate::models::{
    AcquiredAbility, CharacterRecord, ComputedCharacterSheet, LevelProgressionStep, ProfileFamily,
    StatCode,
};
use crate::rules::{
    AllowedFamiliesRule, PathStatic, PathType, ProfileStatic, RuleError, RulesDatabase,
};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::{HashMap, HashSet};

fn validate_step_abilities(
    record: &CharacterRecord,
    step: &LevelProgressionStep,
    rules: &RulesDatabase,
) -> Result<(), RuleError> {
    for ability in &step.abilities_learned {
        let path = rules
            .paths
            .get(&ability.path_id)
            .ok_or_else(|| RuleError::PathNotFound(ability.path_id.clone()))?;
        if !path.ranks.iter().any(|r| r.rank == ability.rank) {
            return Err(RuleError::RankNotFound(
                ability.path_id.clone(),
                ability.rank,
            ));
        }
        let already_known = record
            .selected_path_ids
            .iter()
            .any(|id| id == &ability.path_id)
            || record
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == ability.path_id);
        if is_historical_path(&ability.path_id, rules) && !already_known {
            return Err(RuleError::Custom(
                "Les voies d'historique ne peuvent être choisies qu'à la création du personnage."
                    .to_string(),
            ));
        }
    }

    for path_id in &step.selected_path_ids {
        let already_known = record.selected_path_ids.iter().any(|id| id == path_id)
            || record
                .acquired_abilities
                .iter()
                .any(|a| &a.path_id == path_id);
        if is_historical_path(path_id, rules) && !already_known {
            return Err(RuleError::Custom(
                "Les voies d'historique ne peuvent être choisies qu'à la création du personnage."
                    .to_string(),
            ));
        }
    }

    Ok(())
}

fn step_has_mutually_exclusive_paths(
    record: &CharacterRecord,
    step: &LevelProgressionStep,
) -> bool {
    let touches_exclusive = step
        .abilities_learned
        .iter()
        .any(|a| get_conflicting_path_id(&a.path_id).is_some())
        || step
            .selected_path_ids
            .iter()
            .any(|id| get_conflicting_path_id(id).is_some());
    if !touches_exclusive {
        return false;
    }

    let has_path = |pid: &str| -> bool {
        record.selected_path_ids.iter().any(|id| id == pid)
            || record.acquired_abilities.iter().any(|a| a.path_id == pid)
            || step.selected_path_ids.iter().any(|id| id == pid)
            || step.abilities_learned.iter().any(|a| a.path_id == pid)
    };
    has_path(PATH_VOIE_DES_SOINS) && has_path(PATH_VOIE_DE_LA_CORRUPTION)
}

fn validate_step_divine_replacement(
    record: &CharacterRecord,
    step: &LevelProgressionStep,
    rules: &RulesDatabase,
) -> Result<(), RuleError> {
    let Some(divine_deity) = get_specialist_divine_ability_deity(record, rules) else {
        return Ok(());
    };
    let divine_rank = divine_deity.divine_ability.rank;
    let learned_divine_rank_profile_paths: Vec<&str> = step
        .abilities_learned
        .iter()
        .filter(|a| {
            a.rank == divine_rank
                && rules.paths.get(&a.path_id).and_then(|p| p.path_type) == Some(PathType::Profile)
        })
        .map(|a| a.path_id.as_str())
        .collect();

    if record.divine_ability_replaced_path_id.is_none() {
        if !learned_divine_rank_profile_paths.is_empty() {
            let valid = step
                .divine_ability_replaced_path_id
                .as_deref()
                .is_some_and(|pid| learned_divine_rank_profile_paths.contains(&pid));
            if !valid {
                return Err(RuleError::Custom(format!(
                    "Votre capacité divine (rang {divine_rank}) doit remplacer la première capacité de rang {divine_rank} acquise sur une voie de profil."
                )));
            }
        } else if step.divine_ability_replaced_path_id.is_some() {
            return Err(RuleError::Custom(
                "Impossible de désigner une voie remplacée par la capacité divine sans acquérir le rang correspondant."
                    .to_string(),
            ));
        }
    } else if step.divine_ability_replaced_path_id.is_some()
        && step.divine_ability_replaced_path_id != record.divine_ability_replaced_path_id
    {
        return Err(RuleError::Custom(
            "La capacité divine a déjà remplacé une capacité de profil.".to_string(),
        ));
    }
    Ok(())
}

fn validate_level_up_step(
    record: &CharacterRecord,
    step: &LevelProgressionStep,
    next_level: u8,
    rules: &RulesDatabase,
) -> Result<(), RuleError> {
    if step.level != next_level {
        return Err(RuleError::Custom(format!(
            "Niveau de progression incohérent : attendu {next_level}, reçu {}",
            step.level
        )));
    }

    validate_step_abilities(record, step, rules)?;

    let mut active_non_racial: HashSet<&str> = record
        .acquired_abilities
        .iter()
        .map(|a| a.path_id.as_str())
        .filter(|pid| !is_racial_or_replacement_path(pid, &record.people_id, rules))
        .collect();
    for ability in &step.abilities_learned {
        if !is_racial_or_replacement_path(&ability.path_id, &record.people_id, rules) {
            active_non_racial.insert(ability.path_id.as_str());
        }
    }
    if active_non_racial.len() > 6 {
        return Err(RuleError::Custom(
            "Plafond atteint : un personnage ne peut jamais posséder plus de 6 voies au total, plus la voie de peuple (Règles COF2, p. 622)."
                .to_string(),
        ));
    }

    let erudit_r1 = step
        .path_rank_choices
        .get(KEY_ERUDIT_R1)
        .or_else(|| record.path_rank_choices.get(KEY_ERUDIT_R1));
    let erudit_r3 = step
        .path_rank_choices
        .get(KEY_ERUDIT_R3)
        .or_else(|| record.path_rank_choices.get(KEY_ERUDIT_R3));
    if let (Some(d1), Some(d3)) = (erudit_r1, erudit_r3) {
        if !d1.is_empty() && d1 == d3 {
            return Err(RuleError::Custom(
                "Le domaine secondaire d'Érudit (rang 3) doit être différent du domaine principal (rang 1)."
                    .to_string(),
            ));
        }
    }

    if step_has_mutually_exclusive_paths(record, step) {
        return Err(RuleError::Custom(
            "La Voie des soins et la Voie de la corruption sont mutuellement exclusives."
                .to_string(),
        ));
    }

    validate_step_divine_replacement(record, step, rules)
}

fn seed_prior_hp_gains_if_empty(record: &mut CharacterRecord, rules: &RulesDatabase) {
    if !record.level_up_hp_gains.is_empty() {
        return;
    }
    let Some(profile) = rules.profiles.get(&record.profile_id).or_else(|| {
        rules
            .default_profile_id()
            .and_then(|id| rules.profiles.get(id))
    }) else {
        return;
    };
    let lvl1_base = compute_level1_base_hp(record, profile, rules);
    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family);
    record.level_up_hp_gains.push(lvl1_base);
    for _ in 1..record.level {
        record.level_up_hp_gains.push(profile_hp);
    }
}

fn commit_level_up_step(
    record: &mut CharacterRecord,
    mut step: LevelProgressionStep,
    next_level: u8,
    rules: &RulesDatabase,
) {
    if step.previous_half_hp_pending.is_none() {
        step.previous_half_hp_pending = Some(record.half_hp_pending.unwrap_or(false));
    }

    seed_prior_hp_gains_if_empty(record, rules);
    record.level_up_hp_gains.push(step.hp_gain);

    for ability in &step.abilities_learned {
        if !record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == ability.path_id && a.rank == ability.rank)
        {
            record.acquired_abilities.push(ability.clone());
        }
    }
    for path_id in &step.selected_path_ids {
        if !record.selected_path_ids.contains(path_id) {
            record.selected_path_ids.push(path_id.clone());
        }
    }
    step.path_rank_choices
        .retain(|k, v| record.path_rank_choices.get(k) != Some(v));
    for (k, v) in &step.path_rank_choices {
        record.path_rank_choices.insert(k.clone(), v.clone());
    }
    for (k, v) in &step.external_ability_choices {
        record.external_ability_choices.insert(k.clone(), v.clone());
    }
    for (&stat, &bonus) in &step.manual_stat_bonuses {
        record.manual_stat_bonuses.add(stat, bonus);
    }
    for lang in &step.languages_learned {
        if !record
            .languages
            .iter()
            .any(|existing| existing.eq_ignore_ascii_case(lang))
        {
            record.languages.push(lang.clone());
        }
    }
    for talent in &step.secondary_talents_learned {
        if !record
            .secondary_talents
            .iter()
            .any(|existing| existing.eq_ignore_ascii_case(talent))
        {
            record.secondary_talents.push(talent.clone());
        }
    }
    if record.divine_ability_replaced_path_id.is_none() {
        if let Some(ref pid) = step.divine_ability_replaced_path_id {
            record.divine_ability_replaced_path_id = Some(pid.clone());
        }
    }

    record.progression_history.push(step);
    record.level = next_level;
}

/// Applique une montée de niveau avec validation des capacités et historisation complète.
pub(crate) fn apply_level_up(
    record: &mut CharacterRecord,
    step: LevelProgressionStep,
    rules: &RulesDatabase,
) -> Result<ComputedCharacterSheet, RuleError> {
    if record.level >= 20 {
        return Err(RuleError::InvalidLevel(record.level));
    }

    let next_level = record.level + 1;
    validate_level_up_step(record, &step, next_level, rules)?;
    commit_level_up_step(record, step, next_level, rules);

    let mut computed = RulesEngine::compute_sheet(record, rules)?;
    record.current_hp = computed.max_hp;
    record.current_dr = computed.max_dr;
    record.current_pc = computed.max_pc;
    record.current_pm = computed.max_pm;
    computed.record.current_hp = record.current_hp;
    computed.record.current_dr = record.current_dr;
    computed.record.current_pc = record.current_pc;
    computed.record.current_pm = record.current_pm;

    Ok(computed)
}

fn is_choice_key_for_owned_ability(key: &str, acquired: &[AcquiredAbility]) -> bool {
    key.rsplit_once('_')
        .and_then(|(pid, r)| r.parse::<u8>().ok().map(|rank| (pid, rank)))
        .is_some_and(|(pid, rank)| {
            acquired
                .iter()
                .any(|ab| ab.path_id == pid && ab.rank == rank)
        })
}

fn revert_choices_from_steps(
    record: &mut CharacterRecord,
    kept_slice: &[LevelProgressionStep],
    reverted_slice: &[LevelProgressionStep],
) {
    let choices_to_remove: Vec<String> = reverted_slice
        .iter()
        .flat_map(|s| s.path_rank_choices.keys().cloned())
        .collect();
    for k in choices_to_remove {
        let kept_in_history = kept_slice
            .iter()
            .any(|s| s.path_rank_choices.contains_key(&k));
        if !kept_in_history && !is_choice_key_for_owned_ability(&k, &record.acquired_abilities) {
            record.path_rank_choices.remove(&k);
        }
    }

    let external_choices_to_remove: Vec<String> = reverted_slice
        .iter()
        .flat_map(|s| s.external_ability_choices.keys().cloned())
        .collect();
    for k in external_choices_to_remove {
        record.external_ability_choices.remove(&k);
    }
}

fn revert_steps_data(
    record: &mut CharacterRecord,
    kept_slice: &[LevelProgressionStep],
    reverted_slice: &[LevelProgressionStep],
    target_level: u8,
) {
    let mut abilities_to_remove: HashSet<(&str, u8)> = HashSet::new();
    let mut paths_from_reverted: HashSet<&str> = HashSet::new();
    let mut languages_to_remove: Vec<&str> = Vec::new();
    let mut talents_to_remove: Vec<&str> = Vec::new();
    let mut stat_bonuses_to_revert: HashMap<StatCode, i32> = HashMap::new();
    let mut reverted_divine_replacement = false;
    let mut earliest_reverted_half_hp: Option<(u8, bool)> = None;

    for step in reverted_slice {
        for ab in &step.abilities_learned {
            abilities_to_remove.insert((ab.path_id.as_str(), ab.rank));
        }
        for pid in &step.selected_path_ids {
            paths_from_reverted.insert(pid.as_str());
        }
        languages_to_remove.extend(step.languages_learned.iter().map(String::as_str));
        talents_to_remove.extend(step.secondary_talents_learned.iter().map(String::as_str));
        if step.divine_ability_replaced_path_id.is_some() {
            reverted_divine_replacement = true;
        }
        if let Some(prev_half) = step.previous_half_hp_pending {
            if earliest_reverted_half_hp.is_none_or(|(lvl, _)| step.level < lvl) {
                earliest_reverted_half_hp = Some((step.level, prev_half));
            }
        }
        for (&stat, &bonus) in &step.manual_stat_bonuses {
            *stat_bonuses_to_revert.entry(stat).or_insert(0) += bonus;
        }
    }

    if let Some((_, prev_half)) = earliest_reverted_half_hp {
        record.half_hp_pending = if prev_half { Some(true) } else { None };
    }
    if reverted_divine_replacement {
        record.divine_ability_replaced_path_id = None;
    }

    record
        .acquired_abilities
        .retain(|ab| !abilities_to_remove.contains(&(ab.path_id.as_str(), ab.rank)));

    revert_choices_from_steps(record, kept_slice, reverted_slice);

    record.languages.retain(|lang| {
        let in_reverted = languages_to_remove
            .iter()
            .any(|r| r.eq_ignore_ascii_case(lang));
        let in_kept = kept_slice.iter().any(|s| {
            s.languages_learned
                .iter()
                .any(|k| k.eq_ignore_ascii_case(lang))
        });
        !in_reverted || in_kept
    });

    record.secondary_talents.retain(|talent| {
        let in_reverted = talents_to_remove
            .iter()
            .any(|r| r.eq_ignore_ascii_case(talent));
        let in_kept = kept_slice.iter().any(|s| {
            s.secondary_talents_learned
                .iter()
                .any(|k| k.eq_ignore_ascii_case(talent))
        });
        !in_reverted || in_kept
    });

    let kept_paths: HashSet<&str> = kept_slice
        .iter()
        .flat_map(|s| s.selected_path_ids.iter().map(String::as_str))
        .collect();
    let remaining_ability_paths: HashSet<&str> = record
        .acquired_abilities
        .iter()
        .map(|ab| ab.path_id.as_str())
        .collect();
    record.selected_path_ids = record
        .selected_path_ids
        .iter()
        .filter(|pid| {
            let s = pid.as_str();
            !paths_from_reverted.contains(s)
                || kept_paths.contains(s)
                || remaining_ability_paths.contains(s)
        })
        .cloned()
        .collect();

    for (stat, bonus) in stat_bonuses_to_revert {
        record.manual_stat_bonuses.add(stat, -bonus);
    }

    let reverted_levels = usize::from(record.level.saturating_sub(target_level));
    let target_len = usize::from(target_level).min(
        record
            .level_up_hp_gains
            .len()
            .saturating_sub(reverted_levels),
    );
    record.level_up_hp_gains.truncate(target_len);
}

/// Rétrograde le personnage à un niveau antérieur en annulant proprement les apprentissages.
pub(crate) fn rollback_to_level(
    record: &mut CharacterRecord,
    target_level: u8,
    rules: &RulesDatabase,
) -> Result<ComputedCharacterSheet, RuleError> {
    if target_level < 1 || target_level >= record.level {
        return Err(RuleError::Custom(format!(
            "Niveau cible de retour en arrière invalide ({target_level}). Niveau actuel : {}",
            record.level
        )));
    }

    let (kept_steps, reverted_steps): (Vec<LevelProgressionStep>, Vec<LevelProgressionStep>) =
        std::mem::take(&mut record.progression_history)
            .into_iter()
            .partition(|s| s.level <= target_level);

    revert_steps_data(record, &kept_steps, &reverted_steps, target_level);

    record.progression_history = kept_steps;
    record.level = target_level;

    let mut computed = RulesEngine::compute_sheet(record, rules)?;
    record.current_hp = record.current_hp.min(computed.max_hp);
    record.current_dr = record.current_dr.min(computed.max_dr);
    record.current_pc = record.current_pc.min(computed.max_pc);
    record.current_pm = record.current_pm.min(computed.max_pm);
    computed.record.current_hp = record.current_hp;
    computed.record.current_dr = record.current_dr;
    computed.record.current_pc = record.current_pc;
    computed.record.current_pm = record.current_pm;
    computed.record.half_hp_pending = record.half_hp_pending;

    Ok(computed)
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityPointsSummary {
    pub total_earned: i32,
    pub spent: i32,
    pub available: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EligibilityCheck {
    pub eligible: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PrestigePathEligibility {
    pub path_id: String,
    pub eligible: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LevelUpHpGainResult {
    pub hp_gain: i32,
    pub base_hp: i32,
    pub con_bonus: i32,
    pub new_half_hp_pending: bool,
    pub details: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LevelUpContext {
    pub capability_points: CapabilityPointsSummary,
    pub accessible_path_ids: Vec<String>,
    pub prestige_paths: Vec<PrestigePathEligibility>,
    pub mastered_profile_ids: Vec<String>,
    pub non_racial_active_paths_count: u32,
    pub hybrid_eligibility: EligibilityCheck,
}

pub fn calculate_creation_free_capability_points(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> i32 {
    let has_domain_r1 = record.acquired_abilities.iter().any(|a| {
        a.rank == 1
            && matches!(
                rules.paths.get(&a.path_id).and_then(|p| p.path_type),
                Some(PathType::Domain | PathType::Mage)
            )
    });
    let has_racial_r1 = record.acquired_abilities.iter().any(|a| {
        a.rank == 1
            && rules.paths.get(&a.path_id).and_then(|p| p.path_type) == Some(PathType::Racial)
    });

    let mage_bonus = i32::from(has_mage_creation_bonus(record, rules));
    let age_bonus =
        crate::engine::age::age_creation_capability_points(record.starting_age_category);
    let base_points = if is_historical_mode(record, rules) {
        if has_domain_r1 && has_racial_r1 {
            5
        } else {
            4
        }
    } else if has_domain_r1 && has_racial_r1 {
        4
    } else {
        3
    };
    base_points + mage_bonus + age_bonus
}

pub fn calculate_capability_points(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> CapabilityPointsSummary {
    let level = i32::from(record.level.max(1));
    let level_up_points = (level - 1) * 2;

    let mut points_spent = 0;
    for acq in &record.acquired_abilities {
        points_spent += get_path_rank_point_cost(&acq.path_id, acq.rank, rules);
    }

    let base_free_points = calculate_creation_free_capability_points(record, rules);
    let net_spent = (points_spent - base_free_points).max(0);
    let available = level_up_points - net_spent;

    CapabilityPointsSummary {
        total_earned: level_up_points,
        spent: net_spent,
        available,
    }
}

pub fn is_prestige_path(path_id: &str, rules: &RulesDatabase) -> bool {
    rules.paths.get(path_id).and_then(|p| p.path_type) == Some(PathType::Prestige)
}

pub fn get_rank_point_cost(rank: u8) -> i32 {
    if rank <= 2 {
        1
    } else {
        2
    }
}

pub fn get_path_rank_point_cost(path_id: &str, rank: u8, rules: &RulesDatabase) -> i32 {
    if is_historical_path(path_id, rules) {
        1
    } else {
        get_rank_point_cost(rank)
    }
}

pub fn get_path_rank_level_requirement(path_id: &str, rank: u8, rules: &RulesDatabase) -> u8 {
    if is_historical_path(path_id, rules) {
        return 1;
    }
    get_rank_level_requirement(is_prestige_path(path_id, rules), rank, Some(path_id))
}

pub fn get_rank_level_requirement(is_prestige: bool, rank: u8, path_id: Option<&str>) -> u8 {
    if is_prestige {
        if path_id == Some("voie-du-familier-fantastique") {
            return match rank {
                3 => 3,
                4 => 5,
                5 => 7,
                6 => 9,
                7 => 11,
                _ => 3,
            };
        }
        return match rank {
            3 => 3,
            4 => 5,
            5 => 7,
            6 => 9,
            7 => 11,
            8 => 13,
            _ => 5,
        };
    }
    match rank {
        1 | 2 => 1,
        3 => 3,
        4 => 5,
        5 => 7,
        _ => 1,
    }
}

struct PrestigePrereqContext<'a> {
    non_racial_count: u32,
    existing_prestige: Option<&'a PathStatic>,
    profile: Option<&'a ProfileStatic>,
    effective_family: ProfileFamily,
}

impl<'a> PrestigePrereqContext<'a> {
    fn from_record(record: &CharacterRecord, rules: &'a RulesDatabase) -> Self {
        let non_racial_count = get_non_racial_active_paths_count(record, rules);
        let existing_prestige = record
            .selected_path_ids
            .iter()
            .filter_map(|id| rules.paths.get(id))
            .find(|p| p.path_type == Some(PathType::Prestige));
        let profile = rules.profiles.get(&record.profile_id);
        let effective_family = profile.map_or(ProfileFamily::Combattants, |p| {
            rules.effective_family(p, record.profile_family)
        });
        Self {
            non_racial_count,
            existing_prestige,
            profile,
            effective_family,
        }
    }
}

fn check_prestige_family_restriction(
    path: &PathStatic,
    effective_family: ProfileFamily,
) -> Option<EligibilityCheck> {
    let prereq = path.prerequisites.as_ref();
    if let Some(allowed_rule) = prereq.and_then(|p| p.allowed_families.as_ref()) {
        if let AllowedFamiliesRule::List(allowed_families) = allowed_rule {
            if !allowed_families.is_empty() && !allowed_families.contains(&effective_family) {
                let names: Vec<&str> = allowed_families.iter().map(|f| f.label()).collect();
                return Some(EligibilityCheck {
                    eligible: false,
                    reason: Some(format!(
                        "Réservé à la famille {} (vous êtes {}).",
                        names.join(" / "),
                        effective_family.label()
                    )),
                });
            }
        }
        return None;
    }

    if path.id == "voie-de-l-entite" && effective_family != ProfileFamily::Mages {
        return Some(EligibilityCheck {
            eligible: false,
            reason: Some("Réservé aux membres de la famille des Mages.".to_string()),
        });
    }
    if path.id != "voie-des-mutations" {
        if let Some(ref restriction) = path.family_restriction {
            if restriction != "All" && restriction != effective_family.label() {
                return Some(EligibilityCheck {
                    eligible: false,
                    reason: Some(format!(
                        "Réservé à la famille {} (vous êtes {}).",
                        restriction,
                        effective_family.label()
                    )),
                });
            }
        }
    }
    None
}

fn check_prestige_rank_prereq(
    path: &PathStatic,
    profile: Option<&ProfileStatic>,
    current_acquired: &[AcquiredAbility],
) -> Option<EligibilityCheck> {
    let min_req = path
        .prerequisites
        .as_ref()
        .and_then(|p| p.min_profile_paths_at_rank.as_ref())?;
    let profile_paths = profile.map_or(&[][..], |p| p.paths.as_slice());
    let matching_count = profile_paths
        .iter()
        .filter(|pid| {
            current_acquired
                .iter()
                .any(|a| &a.path_id == *pid && a.rank >= min_req.rank)
        })
        .count();

    if matching_count >= min_req.count {
        return None;
    }

    let reason = if min_req.count == 1 {
        format!(
            "Prérequis : avoir acquis au moins le rang {} dans une voie de votre profil principal.",
            min_req.rank
        )
    } else {
        format!(
            "Prérequis : avoir acquis au moins le rang {} dans {} voies de votre profil principal ({}/{} actuellement).",
            min_req.rank, min_req.count, matching_count, min_req.count
        )
    };
    Some(EligibilityCheck {
        eligible: false,
        reason: Some(reason),
    })
}

fn check_prestige_with_ctx(
    record: &CharacterRecord,
    path_id: &str,
    target_level: u8,
    current_acquired: &[AcquiredAbility],
    ctx: &PrestigePrereqContext<'_>,
    rules: &RulesDatabase,
) -> EligibilityCheck {
    let Some(path) = rules.paths.get(path_id) else {
        return EligibilityCheck {
            eligible: false,
            reason: Some("Cette voie n'est pas une voie de prestige.".to_string()),
        };
    };
    if path.path_type != Some(PathType::Prestige) {
        return EligibilityCheck {
            eligible: false,
            reason: Some("Cette voie n'est pas une voie de prestige.".to_string()),
        };
    }

    let already_started = record
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == path_id);
    if !already_started && ctx.non_racial_count >= 6 {
        return EligibilityCheck {
            eligible: false,
            reason: Some(
                "Plafond atteint : un personnage ne peut jamais posséder plus de 6 voies au total, plus la voie de peuple (Règles COF2, p. 622)."
                    .to_string(),
            ),
        };
    }

    if let Some(existing_prestige) = ctx.existing_prestige {
        if existing_prestige.id != path_id {
            return EligibilityCheck {
                eligible: false,
                reason: Some(format!(
                    "Vous possédez déjà une voie de prestige ({}). Un héros ne peut choisir qu'une seule voie de prestige dans sa carrière.",
                    existing_prestige.name
                )),
            };
        }
    }

    let min_level = path
        .prerequisites
        .as_ref()
        .and_then(|p| p.min_level)
        .unwrap_or(if path_id == "voie-du-familier-fantastique" {
            3
        } else {
            5
        });
    if target_level < min_level {
        return EligibilityCheck {
            eligible: false,
            reason: Some(format!(
                "Niveau {min_level} requis (votre niveau actuel ou cible est {target_level})."
            )),
        };
    }

    if let Some(failed) = check_prestige_family_restriction(path, ctx.effective_family) {
        return failed;
    }
    if let Some(failed) = check_prestige_rank_prereq(path, ctx.profile, current_acquired) {
        return failed;
    }

    EligibilityCheck {
        eligible: true,
        reason: None,
    }
}

pub fn check_prestige_path_prerequisites(
    record: &CharacterRecord,
    path_id: &str,
    target_level: u8,
    current_acquired: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> EligibilityCheck {
    let ctx = PrestigePrereqContext::from_record(record, rules);
    check_prestige_with_ctx(record, path_id, target_level, current_acquired, &ctx, rules)
}

pub fn get_eligible_prestige_paths(
    record: &CharacterRecord,
    target_level: u8,
    current_acquired: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> Vec<PrestigePathEligibility> {
    let ctx = PrestigePrereqContext::from_record(record, rules);
    rules
        .paths_order
        .iter()
        .filter_map(|id| rules.paths.get(id))
        .filter(|p| p.path_type == Some(PathType::Prestige))
        .map(|p| {
            let check =
                check_prestige_with_ctx(record, &p.id, target_level, current_acquired, &ctx, rules);
            PrestigePathEligibility {
                path_id: p.id.clone(),
                eligible: check.eligible,
                reason: check.reason,
            }
        })
        .collect()
}

pub fn get_accessible_path_ids_for_level_up(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<String> {
    let profile = rules.profiles.get(&record.profile_id);
    let mut ordered_ids: Vec<String> = profile.map(|p| p.paths.clone()).unwrap_or_default();

    for id in &record.selected_path_ids {
        if !ordered_ids.contains(id) {
            ordered_ids.push(id.clone());
        }
    }

    if let Some(p) = profile {
        if !p.optional_paths.is_empty() {
            let pool = get_profile_all_pool_path_ids(p);
            let invested_count = pool
                .iter()
                .filter(|pid| {
                    record.acquired_abilities.iter().any(|a| &a.path_id == *pid)
                        || record.selected_path_ids.contains(pid)
                })
                .count();
            if invested_count < p.paths.len() {
                for id in &p.optional_paths {
                    if !ordered_ids.contains(id) {
                        ordered_ids.push(id.clone());
                    }
                }
            }
        }
    }

    let at_six_cap = get_non_racial_active_paths_count(record, rules) >= 6;
    ordered_ids
        .into_iter()
        .filter(|id| {
            rules.paths.contains_key(id)
                && (!has_conflicting_path(record, id)
                    || record.acquired_abilities.iter().any(|a| &a.path_id == id))
                && (!at_six_cap
                    || record.acquired_abilities.iter().any(|a| &a.path_id == id)
                    || is_racial_or_replacement_path(id, &record.people_id, rules))
        })
        .collect()
}

pub fn get_character_mastered_profile_ids(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut ids = Vec::new();

    if !record.profile_id.is_empty() && seen.insert(record.profile_id.clone()) {
        ids.push(record.profile_id.clone());
    }
    if let Some(ref sec) = record.secondary_profile_id {
        if !sec.is_empty() && seen.insert(sec.clone()) {
            ids.push(sec.clone());
        }
    }

    let mut ranks_by_path: HashMap<&str, usize> = HashMap::new();
    for a in &record.acquired_abilities {
        *ranks_by_path.entry(a.path_id.as_str()).or_insert(0) += 1;
    }

    for pid in &rules.profiles_order {
        if let Some(p) = rules.profiles.get(pid) {
            let ranks_in_profile: usize = p
                .paths
                .iter()
                .filter_map(|path_id| ranks_by_path.get(path_id.as_str()))
                .sum();
            if ranks_in_profile >= 2 && seen.insert(p.id.clone()) {
                ids.push(p.id.clone());
            }
        }
    }

    ids
}

pub fn is_racial_or_replacement_path(
    path_id: &str,
    people_id: &str,
    rules: &RulesDatabase,
) -> bool {
    let Some(pth) = rules.paths.get(path_id) else {
        return false;
    };
    matches!(
        pth.path_type,
        Some(PathType::Racial | PathType::Domain | PathType::Mage)
    ) || path_id == get_racial_path_id(people_id, rules)
}

pub fn get_non_racial_active_paths_count(record: &CharacterRecord, rules: &RulesDatabase) -> u32 {
    let active: HashSet<&str> = record
        .acquired_abilities
        .iter()
        .map(|a| a.path_id.as_str())
        .filter(|pid| !is_racial_or_replacement_path(pid, &record.people_id, rules))
        .collect();
    active.len() as u32
}

pub fn can_character_adopt_hybrid_path(
    record: &CharacterRecord,
    candidate_path_id: Option<&str>,
    rules: &RulesDatabase,
) -> EligibilityCheck {
    let Some(profile) = rules.profiles.get(&record.profile_id) else {
        return EligibilityCheck {
            eligible: true,
            reason: None,
        };
    };

    let pool = get_profile_all_pool_path_ids(profile);
    let profile_paths_invested = pool
        .iter()
        .filter(|pid| record.acquired_abilities.iter().any(|a| &a.path_id == *pid))
        .count();

    if profile_paths_invested >= profile.paths.len() {
        return EligibilityCheck {
            eligible: false,
            reason: Some(
                "Vous avez déjà acquis des capacités dans les 5 voies de votre profil principal. L'hybridation n'est plus permise (Règles COF2, chap. 9)."
                    .to_string(),
            ),
        };
    }

    let current_non_racial_count = get_non_racial_active_paths_count(record, rules);
    let is_new_path = candidate_path_id
        .is_none_or(|cid| !record.acquired_abilities.iter().any(|a| a.path_id == cid));

    if is_new_path && current_non_racial_count >= 6 {
        return EligibilityCheck {
            eligible: false,
            reason: Some(
                "Plafond atteint : un personnage ne peut jamais posséder plus de 6 voies au total, plus la voie de peuple (Règles COF2, p. 622)."
                    .to_string(),
            ),
        };
    }

    EligibilityCheck {
        eligible: true,
        reason: None,
    }
}

fn resolve_path_hp(
    record: &CharacterRecord,
    path_id: &str,
    profile_hp: i32,
    profile_fam_label: &'static str,
    rules: &RulesDatabase,
) -> (i32, &'static str) {
    if is_historical_path(path_id, rules) {
        return (4, "Historique");
    }
    if is_racial_or_replacement_path(path_id, &record.people_id, rules) {
        return (profile_hp, profile_fam_label);
    }
    if let Some(owning) = rules
        .path_owner_profile
        .get(path_id)
        .and_then(|pid| rules.profiles.get(pid))
    {
        let owning_hp = rules.profile_hp_per_level(owning, record.profile_family);
        let owning_label = owning.family.map_or_else(
            || {
                if owning.id == record.profile_id {
                    profile_fam_label
                } else {
                    "Psionique"
                }
            },
            ProfileFamily::label,
        );
        return (owning_hp, owning_label);
    }
    (profile_hp, profile_fam_label)
}

fn compute_hybrid_hp_average(
    hp_infos: &[(i32, &'static str)],
    unique_families: &[&'static str],
    con_bonus: i32,
    pending_half_hp: bool,
) -> LevelUpHpGainResult {
    let total_hp: i32 = hp_infos.iter().map(|(hp, _)| *hp).sum();
    let count = hp_infos.len() as i32;
    let has_half_point = (total_hp * 2 / count) % 2 != 0 && (total_hp % count) * 2 == count;
    let floor_avg = total_hp / count;
    let ceil_avg = (total_hp + count - 1) / count;

    let (base_hp, new_half_hp_pending) = if has_half_point {
        if pending_half_hp {
            (ceil_avg, false)
        } else {
            (floor_avg, true)
        }
    } else {
        (floor_avg, pending_half_hp)
    };

    let half_note = if has_half_point {
        if pending_half_hp {
            " + ½ PV récupéré"
        } else {
            " - ½ PV reporté"
        }
    } else {
        ""
    };
    let details = format!(
        "{base_hp} base (moyenne {}{half_note}) + {con_bonus} CON",
        unique_families.join("/")
    );

    LevelUpHpGainResult {
        hp_gain: base_hp + con_bonus,
        base_hp,
        con_bonus,
        new_half_hp_pending,
        details,
    }
}

pub fn calculate_level_up_hp_gain(
    record: &CharacterRecord,
    newly_acquired_ranks: &[AcquiredAbility],
    pending_half_hp: bool,
    rules: &RulesDatabase,
) -> Result<LevelUpHpGainResult, RuleError> {
    if record.level < 1 || record.level > 20 {
        return Err(RuleError::InvalidLevel(record.level));
    }
    let profile = rules
        .profiles
        .get(&record.profile_id)
        .or_else(|| {
            rules
                .default_profile_id()
                .and_then(|id| rules.profiles.get(id))
        })
        .ok_or_else(|| RuleError::ProfileNotFound(record.profile_id.clone()))?;
    let people = rules
        .peoples
        .get(&record.people_id)
        .ok_or_else(|| RuleError::PeopleNotFound(record.people_id.clone()))?;

    let effective_abilities = resolve_effective_abilities(record, rules);
    let no_mana_granted = std::collections::HashSet::new();
    let no_magic = crate::models::StatBlock::default();
    let stat_decomp = stats::compute_stats(
        record,
        people,
        &effective_abilities,
        &no_mana_granted,
        &no_magic,
        rules,
    );
    let con_bonus = stat_decomp.final_stats.get(StatCode::CON);

    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family);
    let profile_fam_label = rules
        .effective_family(profile, record.profile_family)
        .label();

    if newly_acquired_ranks.is_empty() {
        return Ok(LevelUpHpGainResult {
            hp_gain: profile_hp + con_bonus,
            base_hp: profile_hp,
            con_bonus,
            new_half_hp_pending: pending_half_hp,
            details: format!("{profile_hp} base ({profile_fam_label}) + {con_bonus} CON"),
        });
    }

    let hp_infos: Vec<(i32, &'static str)> = newly_acquired_ranks
        .iter()
        .map(|r| resolve_path_hp(record, &r.path_id, profile_hp, profile_fam_label, rules))
        .collect();
    let mut unique_families: Vec<&'static str> = Vec::new();
    for (_, fam) in &hp_infos {
        if !unique_families.contains(fam) {
            unique_families.push(*fam);
        }
    }

    if unique_families.len() <= 1 {
        let base_hp = hp_infos[0].0;
        return Ok(LevelUpHpGainResult {
            hp_gain: base_hp + con_bonus,
            base_hp,
            con_bonus,
            new_half_hp_pending: pending_half_hp,
            details: format!(
                "{} base ({}) + {} CON",
                base_hp, unique_families[0], con_bonus
            ),
        });
    }

    Ok(compute_hybrid_hp_average(
        &hp_infos,
        &unique_families,
        con_bonus,
        pending_half_hp,
    ))
}

pub fn calculate_armor_spell_mana_cost(
    record: &CharacterRecord,
    path_id: &str,
    rank: u8,
    rules: &RulesDatabase,
) -> i32 {
    if is_divine_ability_slot(record, path_id, rank, rules) {
        return 0;
    }
    let Some(pth) = rules.paths.get(path_id) else {
        return 0;
    };
    let is_spell = pth
        .ranks
        .iter()
        .find(|r| r.rank == rank)
        .is_some_and(|r| r.is_spell);
    if !is_spell {
        return 0;
    }

    let Some(ref armor_id) = record.equipped_armor_id else {
        return 0;
    };
    let Some(armor) = rules.armors.get(armor_id) else {
        return 0;
    };
    if armor.def <= 0 || matches!(pth.path_type, Some(PathType::Domain | PathType::Mage)) {
        return 0;
    }

    let owning_profile = rules
        .path_owner_profile
        .get(path_id)
        .and_then(|pid| rules.profiles.get(pid));

    if let Some(er) = owning_profile.and_then(|p| p.equipment_rules.as_ref()) {
        return match er.max_spellcasting_armor_def {
            None => 0,
            Some(max_def) => (armor.def - max_def).max(0),
        };
    }

    armor.def
}

/// Calcule les surcoûts en PM liés à l'armure pour les sorts des voies du personnage.
pub fn compute_armor_spell_costs(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> HashMap<String, i32> {
    let Some(armor_def) = record
        .equipped_armor_id
        .as_deref()
        .and_then(|id| rules.armors.get(id))
        .map(|a| a.def)
        .filter(|&def| def > 0)
    else {
        return HashMap::new();
    };

    let mut path_ids: HashSet<&str> = record
        .selected_path_ids
        .iter()
        .map(String::as_str)
        .collect();
    for acq in &record.acquired_abilities {
        path_ids.insert(acq.path_id.as_str());
    }

    let mut costs = HashMap::new();
    for path_id in path_ids {
        let Some(pth) = rules.paths.get(path_id) else {
            continue;
        };
        if matches!(pth.path_type, Some(PathType::Domain | PathType::Mage)) {
            continue;
        }
        let max_allowed_def = rules
            .path_owner_profile
            .get(path_id)
            .and_then(|pid| rules.profiles.get(pid))
            .and_then(|p| p.equipment_rules.as_ref())
            .map(|er| er.max_spellcasting_armor_def);

        let path_cost = match max_allowed_def {
            Some(None) => 0,
            Some(Some(max_def)) => (armor_def - max_def).max(0),
            None => armor_def,
        };
        if path_cost <= 0 {
            continue;
        }

        for r in &pth.ranks {
            if is_divine_ability_slot(record, path_id, r.rank, rules) {
                continue;
            }
            let is_effective_spell = get_effective_rank(record, path_id, r.rank, rules)
                .map_or(r.is_spell, |er| er.is_spell);
            if is_effective_spell {
                costs.insert(format!("{path_id}_{}", r.rank), path_cost);
            }
        }
    }
    costs
}

pub fn get_level_up_context(
    record: &CharacterRecord,
    target_level: u8,
    rules: &RulesDatabase,
) -> LevelUpContext {
    LevelUpContext {
        capability_points: calculate_capability_points(record, rules),
        accessible_path_ids: get_accessible_path_ids_for_level_up(record, rules),
        prestige_paths: get_eligible_prestige_paths(
            record,
            target_level,
            &record.acquired_abilities,
            rules,
        ),
        mastered_profile_ids: get_character_mastered_profile_ids(record, rules),
        non_racial_active_paths_count: get_non_racial_active_paths_count(record, rules),
        hybrid_eligibility: can_character_adopt_hybrid_path(record, None, rules),
    }
}

fn remap_prefixed_keys<V>(
    map: HashMap<String, V>,
    old_pid: &str,
    new_pid: &str,
) -> HashMap<String, V> {
    let old_prefix = format!("{old_pid}_");
    let mut remapped = HashMap::with_capacity(map.len());
    for (k, v) in map {
        let next_key = if let Some(rest) = k.strip_prefix(&old_prefix) {
            format!("{new_pid}_{rest}")
        } else {
            k
        };
        remapped.insert(next_key, v);
    }
    remapped
}

fn replace_path_id_in_vec(ids: &mut Vec<String>, old_pid: &str, new_pid: &str) {
    let mut seen_new = ids.iter().any(|id| id == new_pid);
    let mut next = Vec::with_capacity(ids.len());
    for id in ids.drain(..) {
        if id == old_pid {
            if !seen_new {
                next.push(new_pid.to_string());
                seen_new = true;
            }
        } else {
            next.push(id);
        }
    }
    *ids = next;
}

fn remap_racial_path_in_record(record: &mut CharacterRecord, old_pid: &str, new_pid: &str) {
    replace_path_id_in_vec(&mut record.selected_path_ids, old_pid, new_pid);
    for ab in &mut record.acquired_abilities {
        if ab.path_id == old_pid {
            ab.path_id = new_pid.to_string();
        }
    }
    record.path_rank_choices = remap_prefixed_keys(
        std::mem::take(&mut record.path_rank_choices),
        old_pid,
        new_pid,
    );
    record.external_ability_choices = remap_prefixed_keys(
        std::mem::take(&mut record.external_ability_choices),
        old_pid,
        new_pid,
    );
    for step in &mut record.progression_history {
        replace_path_id_in_vec(&mut step.selected_path_ids, old_pid, new_pid);
        for ab in &mut step.abilities_learned {
            if ab.path_id == old_pid {
                ab.path_id = new_pid.to_string();
            }
        }
        step.path_rank_choices = remap_prefixed_keys(
            std::mem::take(&mut step.path_rank_choices),
            old_pid,
            new_pid,
        );
        step.external_ability_choices = remap_prefixed_keys(
            std::mem::take(&mut step.external_ability_choices),
            old_pid,
            new_pid,
        );
    }
}

/// Convertit un personnage issu d'une ancienne édition d'un peuple vers sa révision `supersededBy`.
pub(crate) fn upgrade_people_revision(
    record: &mut CharacterRecord,
    keep_racial_path: bool,
    rules: &RulesDatabase,
) -> Result<ComputedCharacterSheet, RuleError> {
    let old_people = rules
        .peoples
        .get(&record.people_id)
        .ok_or_else(|| RuleError::PeopleNotFound(record.people_id.clone()))?;
    let superseded = old_people.superseded_by.as_ref().ok_or_else(|| {
        RuleError::Custom("Ce peuple n'a pas de révision plus récente disponible.".to_string())
    })?;
    let new_people = rules
        .peoples
        .get(&superseded.id)
        .ok_or_else(|| RuleError::PeopleNotFound(superseded.id.clone()))?;

    let old_racial_pid = old_people.racial_path_id.as_deref();
    let new_racial_pid = new_people.racial_path_id.as_deref();

    if keep_racial_path {
        if let Some(old_pid) = old_racial_pid {
            let allowed = new_people
                .selectable_racial_paths
                .as_ref()
                .is_some_and(|list| list.iter().any(|p| p == old_pid));
            if !allowed && Some(old_pid) != new_racial_pid {
                return Err(RuleError::Custom(format!(
                    "La voie raciale \"{old_pid}\" ne peut pas être conservée avec {}.",
                    new_people.name
                )));
            }
        }
    } else if let (Some(old_pid), Some(new_pid)) = (old_racial_pid, new_racial_pid) {
        if old_pid != new_pid {
            remap_racial_path_in_record(record, old_pid, new_pid);
        }
    }

    record.people_id = new_people.id.clone();
    if let Some(ref fixed) = new_people.fixed_sex {
        record.sex = fixed.clone();
    }
    record.racial_stat_modifiers =
        crate::engine::stats::compute_racial_stat_modifiers_for_people_mode(
            Some(new_people),
            &record.racial_stat_choices,
            None,
            false,
        );
    let (_, updated_at) = crate::engine::creation::generate_character_id_and_timestamp();
    record.updated_at = updated_at;

    let mut computed = RulesEngine::compute_sheet(record, rules)?;
    record.current_hp = record.current_hp.min(computed.max_hp);
    record.current_dr = record.current_dr.min(computed.max_dr);
    record.current_pc = record.current_pc.min(computed.max_pc);
    record.current_pm = record.current_pm.min(computed.max_pm);
    computed.record.current_hp = record.current_hp;
    computed.record.current_dr = record.current_dr;
    computed.record.current_pc = record.current_pc;
    computed.record.current_pm = record.current_pm;

    Ok(computed)
}
