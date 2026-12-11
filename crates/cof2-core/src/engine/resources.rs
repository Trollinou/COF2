use crate::engine::bonuses::EvaluatedBonuses;
use crate::models::{AcquiredAbility, CharacterRecord, EnergyType, ProfileFamily, StatBlock, StatCode};
use crate::rules::{ProfileStatic, RulesDatabase};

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

/// Calcule les ressources vitales et d'énergie (PV, DR, PC, PM/PE), incluant hybrides et sorts.
#[allow(clippy::too_many_arguments)]
pub(crate) fn compute_resources(
    record: &CharacterRecord,
    profile: &ProfileStatic,
    final_stats: &StatBlock,
    bonuses: &EvaluatedBonuses,
    luck_stat_replacement: Option<StatCode>,
    mana_stat_replacement: Option<StatCode>,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> ResourcesSummary {
    let level = record.level as i32;
    let stat_con = final_stats.get(StatCode::CON);
    let stat_cha = final_stats.get(StatCode::CHA);
    let stat_vol = final_stats.get(StatCode::VOL);

    let is_hybrid_lvl1 = level == 1
        && (record.is_hybrid == Some(true)
            || record
                .secondary_profile_id
                .as_deref()
                .is_some_and(|sec| sec != record.profile_id));

    let profile_hp = rules.profile_hp_per_level(profile, record.profile_family.as_ref());
    let base_hp: i32 = if !record.level_up_hp_gains.is_empty() {
        record.level_up_hp_gains.iter().sum()
    } else if is_hybrid_lvl1 {
        let sec_hp = record
            .secondary_profile_id
            .as_deref()
            .and_then(|sec_id| rules.profiles.get(sec_id))
            .map(|p| rules.profile_hp_per_level(p, record.profile_family.as_ref()))
            .unwrap_or(profile_hp);
        profile_hp + sec_hp
    } else {
        (level + 1) * profile_hp
    };

    let max_hp = (base_hp + (level * stat_con) + record.max_hp_bonus + bonuses.hp).max(1);

    let effective_family = rules.effective_family(profile, record.profile_family.as_ref());
    let fam_rules = rules.family_rules(&effective_family);
    let dr_dice = fam_rules.hd.clone();
    let bonus_dr = fam_rules.bonus_dr;
    let bonus_pc = fam_rules.bonus_pc;
    let (age_bonus_pc, age_bonus_dr) = crate::engine::age::age_resource_bonuses(
        record.starting_age_category,
        record.very_young_bonus,
    );

    let max_dr = (2 + stat_con + bonus_dr + bonuses.dr + age_bonus_dr).max(0);

    let luck_stat_val = luck_stat_replacement
        .map(|s| final_stats.get(s))
        .unwrap_or(stat_cha);
    let max_pc = (2 + luck_stat_val + bonus_pc + bonuses.pc + age_bonus_pc).max(0);

    let spell_count = effective_abilities
        .iter()
        .filter(|acq| {
            rules
                .paths
                .get(&acq.path_id)
                .and_then(|p| p.ranks.iter().find(|r| r.rank == acq.rank))
                .is_some_and(|r| r.is_spell)
        })
        .count() as i32;

    let mana_base_stat = mana_stat_replacement
        .map(|s| final_stats.get(s))
        .unwrap_or(stat_vol);

    let max_pm = if spell_count > 0 {
        (mana_base_stat + spell_count + bonuses.pm).max(0)
    } else if bonuses.has_direct_stat_pm_bonus {
        bonuses.pm.max(0)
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
            rules
                .paths
                .get(&a.path_id)
                .and_then(|p| p.path_type.as_deref())
                == Some("profile")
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
        effective_family: effective_family.clone(),
        is_hybrid,
        secondary_profile_name,
        age_bonus_pc,
        age_bonus_dr,
    }
}
