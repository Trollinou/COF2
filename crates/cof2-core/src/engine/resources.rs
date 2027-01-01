use crate::engine::bonuses::EvaluatedBonuses;
use crate::engine::magic_items::MagicEquipmentEvaluation;
use crate::engine::ComputeContext;
use crate::models::{CharacterRecord, EnergyType, ProfileFamily, StatBlock, StatCode};
use crate::rules::{PathType, ProfileStatic, RulesDatabase};

pub(crate) struct ResourcesSummary {
    pub max_hp: i32,
    pub max_dr: i32,
    pub dr_dice: String,
    pub max_pc: i32,
    pub max_pm: i32,
    pub energy_type: EnergyType,
    pub effective_family: ProfileFamily,
    pub is_hybrid: bool,
    pub secondary_profile_name: Option<String>,
    pub age_bonus_pc: i32,
    pub age_bonus_dr: i32,
}

/// Calcule les PV de base au niveau 1 (hors modificateur de CON).
/// En COF2 : 2 × PV du profil, ou PV(profil principal) + PV(profil secondaire) pour un hybride de création.
pub(crate) fn compute_level1_base_hp(
    record: &CharacterRecord,
    profile: &ProfileStatic,
    rules: &RulesDatabase,
) -> i32 {
    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family);
    let has_secondary_profile = record
        .secondary_profile_id
        .as_deref()
        .is_some_and(|sec| sec != record.profile_id);
    if has_secondary_profile {
        let sec_hp = record
            .secondary_profile_id
            .as_deref()
            .and_then(|sec_id| rules.profiles.get(sec_id))
            .map_or(profile_hp, |p| {
                rules.profile_hp_per_level(p, record.profile_family)
            });
        profile_hp.saturating_add(sec_hp)
    } else {
        2i32.saturating_mul(profile_hp)
    }
}

/// Calcule les ressources vitales et d'énergie (PV, DR, PC, PM/PE), incluant hybrides et sorts.
pub(crate) fn compute_resources(
    ctx: &ComputeContext<'_>,
    final_stats: &StatBlock,
    bonuses: &EvaluatedBonuses,
    luck_stat_replacement: Option<StatCode>,
    mana_stat_replacement: Option<StatCode>,
    spell_count: i32,
    magic_eval: &MagicEquipmentEvaluation,
) -> ResourcesSummary {
    let record = ctx.record;
    let profile = ctx.profile;
    let rules = ctx.rules;
    let level = i32::from(record.level);
    let stat_con = final_stats.get(StatCode::CON);
    let stat_cha = final_stats.get(StatCode::CHA);
    let stat_vol = final_stats.get(StatCode::VOL);

    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family);
    let base_hp: i32 = if !record.level_up_hp_gains.is_empty() {
        record
            .level_up_hp_gains
            .iter()
            .copied()
            .fold(0i32, i32::saturating_add)
    } else {
        compute_level1_base_hp(record, profile, rules)
            .saturating_add(level.saturating_sub(1).max(0).saturating_mul(profile_hp))
    };

    let max_hp = base_hp
        .saturating_add(level.saturating_mul(stat_con))
        .saturating_add(record.max_hp_bonus)
        .saturating_add(bonuses.hp)
        .saturating_add(magic_eval.magic_bonus_hp)
        .max(1);

    let effective_family = rules.effective_family(profile, record.profile_family);
    let fam_rules = rules.family_rules(effective_family);
    let dr_dice = fam_rules.hd.clone();
    let bonus_dr = fam_rules.bonus_dr;
    let bonus_pc = fam_rules.bonus_pc;
    let (age_bonus_pc, age_bonus_dr) = crate::engine::age::age_resource_bonuses(
        record.starting_age_category,
        record.very_young_bonus,
    );

    let max_dr = 2i32
        .saturating_add(stat_con)
        .saturating_add(bonus_dr)
        .saturating_add(bonuses.dr)
        .saturating_add(magic_eval.magic_bonus_dr)
        .saturating_add(age_bonus_dr)
        .max(0);

    let luck_stat_val = luck_stat_replacement.map_or(stat_cha, |s| final_stats.get(s));
    let max_pc = 2i32
        .saturating_add(luck_stat_val)
        .saturating_add(bonus_pc)
        .saturating_add(bonuses.pc)
        .saturating_add(magic_eval.magic_bonus_pc)
        .saturating_add(age_bonus_pc)
        .max(0);

    let mana_base_stat = mana_stat_replacement.map_or(stat_vol, |s| final_stats.get(s));

    let max_pm = if spell_count > 0 {
        mana_base_stat
            .saturating_add(spell_count)
            .saturating_add(bonuses.pm)
            .saturating_add(magic_eval.magic_bonus_pm)
            .max(0)
    } else if bonuses.has_direct_stat_pm_bonus || bonuses.pm > 0 || magic_eval.magic_bonus_pm > 0 {
        bonuses.pm.saturating_add(magic_eval.magic_bonus_pm).max(0)
    } else {
        0
    };

    let energy_type = if record.profile_id == "psionique" {
        EnergyType::PE
    } else {
        EnergyType::PM
    };

    let is_hybrid = record.is_hybrid == Some(true)
        || record
            .secondary_profile_id
            .as_deref()
            .is_some_and(|sec| sec != record.profile_id)
        || record.acquired_abilities.iter().any(|a| {
            rules.paths.get(&a.path_id).and_then(|p| p.path_type) == Some(PathType::Profile)
                && !profile.paths.contains(&a.path_id)
        });

    let secondary_profile_name = record
        .secondary_profile_id
        .as_deref()
        .and_then(|id| rules.profiles.get(id))
        .map(|p| p.name.clone());

    ResourcesSummary {
        max_hp,
        max_dr,
        dr_dice,
        max_pc,
        max_pm,
        energy_type,
        effective_family,
        is_hybrid,
        secondary_profile_name,
        age_bonus_pc,
        age_bonus_dr,
    }
}
