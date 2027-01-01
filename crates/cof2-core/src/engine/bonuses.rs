use crate::models::{AcquiredAbility, ScalingDieBonusSource, StatBlock};
use crate::rules::{
    ArmorStatic, BonusCondition, BonusTarget, CapRule, FallbackDefenseBonusStatic, PathType,
    RulesDatabase, ScalingBonusRuleStatic,
};
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub(crate) struct CollectedBonus<'a> {
    pub path_id: &'a str,
    pub rank: u8,
    pub bonus: &'a ScalingBonusRuleStatic,
}

#[derive(Debug, Default)]
pub(crate) struct EvaluatedBonuses {
    pub defense: i32,
    pub hp: i32,
    pub initiative: i32,
    pub pc: i32,
    pub dr: i32,
    pub pm: i32,
    pub has_direct_stat_pm_bonus: bool,
    pub atk_contact: i32,
    pub atk_distance: i32,
    pub atk_magic: i32,
    pub dm_contact: i32,
    pub dm_distance: i32,
    pub dm_magic: i32,
    pub crit_range: i32,
    pub rd_notes: Vec<String>,
    pub scaling_die_steps: i32,
    pub scaling_die_sources: Vec<ScalingDieBonusSource>,
}

fn condition_met(
    cond: Option<BonusCondition>,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
) -> bool {
    match cond {
        Some(BonusCondition::NoArmor) => !armor.is_some_and(|a| a.def > 0),
        Some(BonusCondition::NoShield) => shield.is_none(),
        Some(BonusCondition::LightArmor) => !armor.is_some_and(|a| a.def > 3),
        Some(BonusCondition::HeavyArmor) => armor.is_some_and(|a| a.def >= 6),
        None => true,
    }
}

fn lookup_threshold(table: &[(i32, i32)], key: i32) -> Option<i32> {
    table
        .iter()
        .rev()
        .find(|(threshold, _)| *threshold <= key)
        .map(|(_, val)| *val)
}

#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct ProfileRankCounts {
    pub rank3: i32,
    pub rank4: i32,
    pub rank5: i32,
}

pub(crate) fn resolve_path_rank_metrics(
    path_id: &str,
    fallback_rank: u8,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> (i32, i32) {
    let is_prestige =
        rules.paths.get(path_id).and_then(|p| p.path_type) == Some(PathType::Prestige);
    let (max_rank, count) = effective_abilities
        .iter()
        .filter(|a| a.path_id == path_id)
        .fold((0u8, 0i32), |(max_r, cnt), a| (max_r.max(a.rank), cnt + 1));
    let max_rank_in_path = if max_rank == 0 {
        i32::from(fallback_rank)
    } else {
        i32::from(max_rank)
    };
    let effective_rank_count = if is_prestige {
        count.max(1)
    } else {
        max_rank_in_path
    };
    (max_rank_in_path, effective_rank_count)
}

pub(crate) fn count_profile_paths_at_rank_ext(
    path_id: &str,
    min_rank: u8,
    exclude_self: bool,
    extra_paths: &[String],
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> i32 {
    let mut seen: Vec<&str> = Vec::new();
    let mut count = 0i32;

    let owner_profile = rules
        .path_owner_profile
        .get(path_id)
        .and_then(|owner_id| rules.profiles.get(owner_id));
    let profile_iter = owner_profile.into_iter().flat_map(|p| {
        p.paths
            .iter()
            .chain(p.optional_paths.iter())
            .map(String::as_str)
    });
    for pid in profile_iter.chain(extra_paths.iter().map(String::as_str)) {
        if (exclude_self && pid == path_id) || seen.contains(&pid) {
            continue;
        }
        seen.push(pid);
        if effective_abilities
            .iter()
            .any(|a| a.path_id == pid && a.rank >= min_rank)
        {
            count += 1;
        }
    }

    count
}

pub(crate) fn count_owner_profile_paths_at_rank(
    path_id: &str,
    min_rank: u8,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> i32 {
    count_profile_paths_at_rank_ext(path_id, min_rank, false, &[], effective_abilities, rules)
}

pub(crate) fn compute_bonus_value(
    b: &ScalingBonusRuleStatic,
    max_rank_in_path: i32,
    effective_rank_count: i32,
    level: i32,
    profile_ranks: ProfileRankCounts,
    final_stats: &StatBlock,
) -> i32 {
    let mut val = b.flat.unwrap_or(0);

    if let Some(ref at_rank) = b.at_rank {
        if let Some(v) = lookup_threshold(at_rank, max_rank_in_path) {
            val = v;
        }
    }
    if let Some(ref at_level) = b.at_level {
        if let Some(v) = lookup_threshold(at_level, level) {
            val = v;
        }
    }
    if let Some(per_rank) = b.per_rank {
        val = val.saturating_add(per_rank.saturating_mul(effective_rank_count));
    }
    if let Some(per_level) = b.per_level {
        val = val.saturating_add(per_level.saturating_mul(level));
    }
    if let Some(per_r3) = b.per_profile_rank3 {
        val = val.saturating_add(per_r3.saturating_mul(profile_ranks.rank3));
    }
    if let Some(per_r4) = b.per_profile_rank4 {
        val = val.saturating_add(per_r4.saturating_mul(profile_ranks.rank4));
    }
    if let Some(per_r5) = b.per_profile_rank5 {
        val = val.saturating_add(per_r5.saturating_mul(profile_ranks.rank5));
    }
    if let Some(stat) = b.stat {
        let stat_val = final_stats.get(stat);
        let delta = if b.target == BonusTarget::Defense {
            stat_val.max(0)
        } else {
            stat_val
        };
        val = val.saturating_add(delta);
    }
    match b.cap {
        Some(CapRule::Rank) => val = val.min(effective_rank_count),
        Some(CapRule::Number(n)) => val = val.min(n),
        None => {}
    }
    val
}

fn apply_bonus_to_target(b: &ScalingBonusRuleStatic, val: i32, out: &mut EvaluatedBonuses) {
    match b.target {
        BonusTarget::Defense => out.defense = out.defense.saturating_add(val),
        BonusTarget::Hp => out.hp = out.hp.saturating_add(val),
        BonusTarget::Initiative => out.initiative = out.initiative.saturating_add(val),
        BonusTarget::Pc => out.pc = out.pc.saturating_add(val),
        BonusTarget::Dr => out.dr = out.dr.saturating_add(val),
        BonusTarget::Pm => {
            out.pm = out.pm.saturating_add(val);
            if b.stat.is_some() {
                out.has_direct_stat_pm_bonus = true;
            }
        }
        BonusTarget::DamageReduction if val > 0 => {
            let note = match &b.note {
                Some(n) => format!("RD {val} ({n})"),
                None => format!("RD {val}"),
            };
            if !out.rd_notes.contains(&note) {
                out.rd_notes.push(note);
            }
        }
        BonusTarget::DamageReduction => {}
        BonusTarget::AtkContact => out.atk_contact = out.atk_contact.saturating_add(val),
        BonusTarget::AtkDistance => out.atk_distance = out.atk_distance.saturating_add(val),
        BonusTarget::AtkMagic => out.atk_magic = out.atk_magic.saturating_add(val),
        BonusTarget::DmContact => out.dm_contact = out.dm_contact.saturating_add(val),
        BonusTarget::DmDistance => out.dm_distance = out.dm_distance.saturating_add(val),
        BonusTarget::DmMagic => out.dm_magic = out.dm_magic.saturating_add(val),
        BonusTarget::CritRange => out.crit_range = out.crit_range.saturating_add(val),
        BonusTarget::ScalingDieStep if val != 0 => {
            out.scaling_die_steps = out.scaling_die_steps.saturating_add(val);
            out.scaling_die_sources.push(ScalingDieBonusSource {
                label: b
                    .note
                    .clone()
                    .unwrap_or_else(|| "Bonus de voie".to_string()),
                steps: val,
            });
        }
        BonusTarget::ScalingDieStep => {}
    }
}

/// Évalue un bonus défensif de repli lorsqu'une substitution de stat défensive n'est pas retenue.
pub(crate) fn evaluate_fallback_defense_bonus(
    fb: &FallbackDefenseBonusStatic,
    path_id: &str,
    rank: u8,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
    out: &mut EvaluatedBonuses,
) {
    let (max_rank_in_path, _) =
        resolve_path_rank_metrics(path_id, rank, effective_abilities, rules);
    let mut val = fb.flat;
    if let Some(ref at_rank) = fb.at_rank {
        if let Some(v) = lookup_threshold(at_rank, max_rank_in_path) {
            val = v;
        }
    }
    out.defense += val;
}

/// Évalue une règle de bonus évolutive et l'accumule dans `EvaluatedBonuses`.
#[allow(clippy::too_many_arguments)]
pub(crate) fn evaluate_single_bonus<'a>(
    b: &'a ScalingBonusRuleStatic,
    path_id: &str,
    rank: u8,
    level: i32,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
    final_stats: &StatBlock,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
    non_stacking_best: &mut HashMap<(BonusTarget, &'a str), i32>,
    out: &mut EvaluatedBonuses,
) {
    if !condition_met(b.condition, armor, shield) {
        return;
    }

    let (max_rank_in_path, effective_rank_count) =
        resolve_path_rank_metrics(path_id, rank, effective_abilities, rules);
    let profile_ranks = ProfileRankCounts {
        rank3: if b.per_profile_rank3.is_some() {
            count_owner_profile_paths_at_rank(path_id, 3, effective_abilities, rules)
        } else {
            0
        },
        rank4: if b.per_profile_rank4.is_some() {
            count_owner_profile_paths_at_rank(path_id, 4, effective_abilities, rules)
        } else {
            0
        },
        rank5: if b.per_profile_rank5.is_some() {
            count_owner_profile_paths_at_rank(path_id, 5, effective_abilities, rules)
        } else {
            0
        },
    };
    let mut val = compute_bonus_value(
        b,
        max_rank_in_path,
        effective_rank_count,
        level,
        profile_ranks,
        final_stats,
    );

    if let Some(ref group) = b.non_stacking_group {
        let key = (b.target, group.as_str());
        if let Some(&prev) = non_stacking_best.get(&key) {
            if val <= prev {
                return;
            }
            non_stacking_best.insert(key, val);
            val = val.saturating_sub(prev);
        } else {
            non_stacking_best.insert(key, val);
        }
    }

    apply_bonus_to_target(b, val, out);
}

/// Évalue l'ensemble des règles de bonus collectées en Passe 1.
#[allow(clippy::too_many_arguments)]
pub(crate) fn evaluate_bonuses<'a>(
    collected: &[CollectedBonus<'a>],
    level: i32,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
    final_stats: &StatBlock,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
    non_stacking_best: &mut HashMap<(BonusTarget, &'a str), i32>,
) -> EvaluatedBonuses {
    let mut out = EvaluatedBonuses::default();
    for item in collected {
        evaluate_single_bonus(
            item.bonus,
            item.path_id,
            item.rank,
            level,
            armor,
            shield,
            final_stats,
            effective_abilities,
            rules,
            non_stacking_best,
            &mut out,
        );
    }
    out
}
