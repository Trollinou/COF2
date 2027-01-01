pub mod age;
mod bonuses;
mod combat;
pub mod companion;
pub mod creation;
pub mod diversity;
pub mod equipment;
pub mod grants;
pub(crate) mod languages;
pub mod magic_items;
pub mod paths;
pub mod progression;
mod rank_effects;
pub(crate) mod resources;
mod scaling_die;
pub(crate) mod stats;
pub mod wizard;

use crate::models::{
    AcquiredAbility, AttackBonuses, CharacterRecord, ComputedCharacterSheet, LevelProgressionStep,
    StatCode,
};
use crate::rules::{ArmorStatic, PeopleStatic, ProfileStatic, RuleError, RulesDatabase};
use std::collections::HashMap;

pub(crate) struct ComputeContext<'a> {
    pub record: &'a CharacterRecord,
    pub profile: &'a ProfileStatic,
    pub people: &'a PeopleStatic,
    pub armor: Option<&'a ArmorStatic>,
    pub shield: Option<&'a ArmorStatic>,
    pub effective_abilities: &'a [AcquiredAbility],
    pub rules: &'a RulesDatabase,
}

pub struct RulesEngine;

impl RulesEngine {
    /// Calcule la fiche complète de statistiques dérivées à partir d'un enregistrement.
    pub fn compute_sheet(
        record: &CharacterRecord,
        rules: &RulesDatabase,
    ) -> Result<ComputedCharacterSheet, RuleError> {
        if record.level < 1 || record.level > 20 {
            return Err(RuleError::InvalidLevel(record.level));
        }

        let profile = rules
            .profiles
            .get(&record.profile_id)
            .ok_or_else(|| RuleError::ProfileNotFound(record.profile_id.clone()))?;
        let people = rules
            .peoples
            .get(&record.people_id)
            .ok_or_else(|| RuleError::PeopleNotFound(record.people_id.clone()))?;

        let armor = record
            .equipped_armor_id
            .as_ref()
            .and_then(|id| rules.armors.get(id));
        let shield = record
            .equipped_shield_id
            .as_ref()
            .and_then(|id| rules.armors.get(id));

        let magic_eval = magic_items::evaluate_magic_equipment(record, armor, shield);

        let (effective_abilities, external_grants, no_mana_granted) =
            grants::resolve_abilities_and_grants(record, rules);
        let stat_decomp = stats::compute_stats(
            record,
            people,
            &effective_abilities,
            &no_mana_granted,
            &magic_eval.magic_bonus_stats,
            rules,
        );

        let ctx = ComputeContext {
            record,
            profile,
            people,
            armor,
            shield,
            effective_abilities: &effective_abilities,
            rules,
        };

        let mut non_stacking_best = HashMap::new();
        let mut evaluated_bonuses = bonuses::evaluate_bonuses(
            &stat_decomp.collected_bonuses,
            i32::from(record.level),
            armor,
            shield,
            &stat_decomp.final_stats,
            &effective_abilities,
            rules,
            &mut non_stacking_best,
        );

        let combat_summary = combat::compute_combat(
            &ctx,
            &stat_decomp.final_stats,
            &mut evaluated_bonuses,
            &stat_decomp.stat_substitutions,
            &stat_decomp.path_situational_notes,
            &magic_eval,
        );

        let res_summary = resources::compute_resources(
            &ctx,
            &stat_decomp.final_stats,
            &evaluated_bonuses,
            stat_decomp.luck_stat_replacement,
            stat_decomp.mana_stat_replacement,
            stat_decomp.spell_count,
            &magic_eval,
        );

        let stat_int = stat_decomp.final_stats.get(StatCode::INT);
        let languages_info = languages::compute_languages_info(record, people, stat_int);

        let mut updated_record = record.clone();
        combat::resolve_weapon_instances(
            &mut updated_record.weapons,
            &stat_decomp.final_stats,
            &stat_decomp.stat_substitutions,
            rules,
        );

        let scaling_die = scaling_die::compute_scaling_die(record.level, &evaluated_bonuses);

        let mut sheet = build_base_sheet(
            updated_record,
            stat_decomp,
            combat_summary,
            res_summary,
            &evaluated_bonuses,
            languages_info,
            external_grants,
            paths::is_historical_mode(record, rules),
            &magic_eval,
            scaling_die,
        );

        finalize_sheet(&mut sheet, record, &effective_abilities, armor, rules);
        Ok(sheet)
    }

    /// Applique une montée de niveau avec validation des capacités et historisation complète.
    pub fn apply_level_up(
        record: &mut CharacterRecord,
        step: LevelProgressionStep,
        rules: &RulesDatabase,
    ) -> Result<ComputedCharacterSheet, RuleError> {
        progression::apply_level_up(record, step, rules)
    }

    /// Rétrograde le personnage à un niveau antérieur en annulant proprement les apprentissages.
    pub fn rollback_to_level(
        record: &mut CharacterRecord,
        target_level: u8,
        rules: &RulesDatabase,
    ) -> Result<ComputedCharacterSheet, RuleError> {
        progression::rollback_to_level(record, target_level, rules)
    }

    /// Convertit un personnage d'une ancienne édition de peuple vers sa révision `supersededBy`.
    pub fn upgrade_people_revision(
        record: &mut CharacterRecord,
        keep_racial_path: bool,
        rules: &RulesDatabase,
    ) -> Result<ComputedCharacterSheet, RuleError> {
        progression::upgrade_people_revision(record, keep_racial_path, rules)
    }
}

fn finalize_sheet(
    sheet: &mut ComputedCharacterSheet,
    record: &CharacterRecord,
    effective_abilities: &[AcquiredAbility],
    armor: Option<&ArmorStatic>,
    rules: &RulesDatabase,
) {
    sheet.companions = companion::resolve_character_companions(record, sheet, rules);
    sheet.computed_weapons = equipment::compute_weapons_info(sheet, rules);
    sheet.capability_points = progression::calculate_capability_points(&sheet.record, rules);
    sheet.equipment_options = equipment::get_equipment_options_with_modifiers(
        &sheet.record,
        &sheet.active_weapon_modifiers,
        rules,
    );
    sheet.resolved_human_diversity = if diversity::has_human_diversity_rank1(&sheet.record) {
        diversity::resolve_human_diversity(sheet.record.human_diversity.as_ref())
    } else {
        None
    };
    sheet.armor_spell_costs = progression::compute_armor_spell_costs(&sheet.record, rules);
    sheet.resolved_rank_effects = rank_effects::compute_resolved_rank_effects(
        record,
        effective_abilities,
        &sheet.final_stats,
        sheet.energy_type,
        rules,
    );
    sheet.required_books = crate::books::detect_required_books(&sheet.record, rules);
    combat::enrich_situational_notes(sheet, record, armor, rules);
}

#[allow(clippy::too_many_arguments)]
fn build_base_sheet(
    record: CharacterRecord,
    stat_decomp: stats::StatDecomposition<'_>,
    combat_summary: combat::CombatSummary,
    res_summary: resources::ResourcesSummary,
    evaluated_bonuses: &bonuses::EvaluatedBonuses,
    languages_info: crate::models::LanguageSummary,
    external_grants: Vec<grants::ResolvedExternalGrant>,
    is_historical_mode: bool,
    magic_eval: &magic_items::MagicEquipmentEvaluation,
    scaling_die: crate::models::ScalingDieInfo,
) -> ComputedCharacterSheet {
    ComputedCharacterSheet {
        record,
        base_stats: stat_decomp.base_stats,
        racial_bonus_stats: stat_decomp.racial_bonus_stats,
        path_bonus_stats: stat_decomp.path_bonus_stats,
        manual_bonus_stats: stat_decomp.manual_bonus_stats,
        age_bonus_stats: stat_decomp.age_bonus_stats,
        magic_bonus_stats: stat_decomp.magic_bonus_stats,
        other_bonus_stats: stat_decomp.other_bonus_stats,
        final_stats: stat_decomp.final_stats,
        bab: combat_summary.bab,
        defense: combat_summary.defense,
        defense_stat: combat_summary.defense_stat,
        defense_stat_source: combat_summary.defense_stat_source,
        effective_agi: combat_summary.effective_agi,
        armor_defense: combat_summary.armor_defense,
        shield_defense: combat_summary.shield_defense,
        magic_bonus_defense: magic_eval.magic_bonus_defense,
        parrying_bonus_defense: magic_eval.parrying_bonus_defense,
        initiative: combat_summary.initiative,
        max_hp: res_summary.max_hp,
        max_dr: res_summary.max_dr,
        dr_dice: res_summary.dr_dice,
        max_pc: res_summary.max_pc,
        max_pm: res_summary.max_pm,
        energy_type: res_summary.energy_type,
        effective_family: res_summary.effective_family,
        is_hybrid: res_summary.is_hybrid,
        secondary_profile_name: res_summary.secondary_profile_name,
        attacks: combat_summary.attacks,
        contact_attack_stat: combat_summary.contact_attack_stat,
        contact_attack_stat_source: combat_summary.contact_attack_stat_source,
        distance_attack_stat: combat_summary.distance_attack_stat,
        distance_attack_stat_source: combat_summary.distance_attack_stat_source,
        path_bonus_defense: evaluated_bonuses.defense,
        path_bonus_initiative: evaluated_bonuses.initiative,
        path_bonus_hp: evaluated_bonuses.hp,
        path_bonus_attacks: AttackBonuses {
            contact: evaluated_bonuses.atk_contact,
            distance: evaluated_bonuses.atk_distance,
            magique: evaluated_bonuses.atk_magic,
        },
        path_bonus_damage: AttackBonuses {
            contact: evaluated_bonuses.dm_contact,
            distance: evaluated_bonuses.dm_distance,
            magique: evaluated_bonuses.dm_magic,
        },
        path_crit_range_bonus: evaluated_bonuses.crit_range,
        path_bonus_pc: evaluated_bonuses.pc,
        path_bonus_dr: evaluated_bonuses.dr,
        path_bonus_pm: evaluated_bonuses.pm,
        magic_bonus_hp: magic_eval.magic_bonus_hp,
        magic_bonus_dr: magic_eval.magic_bonus_dr,
        magic_bonus_pc: magic_eval.magic_bonus_pc,
        magic_bonus_pm: magic_eval.magic_bonus_pm,
        magic_bonus_attack_magic: magic_eval.magic_bonus_attack_magic,
        magic_bonus_damage_magic: magic_eval.magic_bonus_damage_magic,
        age_bonus_pc: res_summary.age_bonus_pc,
        age_bonus_dr: res_summary.age_bonus_dr,
        active_weapon_modifiers: stat_decomp.active_weapon_modifiers,
        situational_notes: combat_summary.situational_notes,
        languages_info,
        companions: Vec::new(),
        computed_weapons: Vec::new(),
        capability_points: Default::default(),
        equipment_options: Default::default(),
        external_grants,
        resolved_human_diversity: None,
        armor_spell_costs: HashMap::new(),
        resolved_rank_effects: HashMap::new(),
        armor_penalty: combat_summary.armor_penalty,
        base_armor_penalty: combat_summary.base_armor_penalty,
        is_historical_mode,
        required_books: Vec::new(),
        magic_summary: magic_eval.summary.clone(),
        scaling_die,
    }
}
