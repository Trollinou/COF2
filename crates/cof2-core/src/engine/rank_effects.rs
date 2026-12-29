use crate::engine::bonuses::{
    compute_bonus_value, count_owner_profile_paths_at_rank, count_profile_paths_at_rank_ext,
    resolve_path_rank_metrics, ProfileRankCounts,
};
use crate::engine::paths::get_effective_rank;
use crate::models::{AcquiredAbility, CharacterRecord, EnergyType, StatBlock, WeaponModifierRule};
use crate::rules::{
    BonusCondition, BonusTarget, DynamicEffectRuleStatic, RulesDatabase, ScalingBonusRuleStatic,
};
use std::collections::HashMap;

fn bonus_target_label(target: BonusTarget, energy_type: EnergyType) -> &'static str {
    match target {
        BonusTarget::Defense => "DEF",
        BonusTarget::Hp => "PV",
        BonusTarget::Initiative => "Init",
        BonusTarget::Pc => "PC",
        BonusTarget::Dr => "DR",
        BonusTarget::Pm if energy_type == EnergyType::PE => "PE",
        BonusTarget::Pm => "PM",
        BonusTarget::DamageReduction => "RD",
        BonusTarget::AtkContact => "ATQ Contact",
        BonusTarget::AtkDistance => "ATQ Distance",
        BonusTarget::AtkMagic => "ATQ Magique",
        BonusTarget::DmContact => "DM Contact",
        BonusTarget::DmDistance => "DM Distance",
        BonusTarget::DmMagic => "DM Magique",
        BonusTarget::CritRange => "Crit",
        BonusTarget::ScalingDieStep => "Dé évolutif",
    }
}

fn condition_suffix(cond: Option<BonusCondition>) -> &'static str {
    match cond {
        Some(BonusCondition::NoArmor) => " (sans armure)",
        Some(BonusCondition::NoShield) => " (sans bouclier)",
        Some(BonusCondition::LightArmor) => " (armure légère)",
        Some(BonusCondition::HeavyArmor) => " (armure lourde)",
        None => "",
    }
}

fn lookup_threshold_value(table: &[(i32, i32)], key: i32) -> Option<i32> {
    table
        .iter()
        .rev()
        .find(|(threshold, _)| *threshold <= key)
        .map(|(_, val)| *val)
}

fn push_unique(out: &mut Vec<String>, item: String) {
    if !out.contains(&item) {
        out.push(item);
    }
}

struct RankEffectCtx<'a> {
    level: i32,
    final_stats: &'a StatBlock,
    effective_abilities: &'a [AcquiredAbility],
    energy_type: EnergyType,
    rules: &'a RulesDatabase,
}

fn format_permanent_bonus_badge(
    b: &ScalingBonusRuleStatic,
    path_id: &str,
    rank: u8,
    ctx: &RankEffectCtx<'_>,
) -> Option<String> {
    if b.per_profile_rank3.is_none()
        && b.per_profile_rank4.is_none()
        && b.per_profile_rank5.is_none()
    {
        return None;
    }

    let (max_rank_in_path, effective_rank_count) =
        resolve_path_rank_metrics(path_id, rank, ctx.effective_abilities, ctx.rules);
    let profile_ranks = ProfileRankCounts {
        rank3: if b.per_profile_rank3.is_some() {
            count_owner_profile_paths_at_rank(path_id, 3, ctx.effective_abilities, ctx.rules)
        } else {
            0
        },
        rank4: if b.per_profile_rank4.is_some() {
            count_owner_profile_paths_at_rank(path_id, 4, ctx.effective_abilities, ctx.rules)
        } else {
            0
        },
        rank5: if b.per_profile_rank5.is_some() {
            count_owner_profile_paths_at_rank(path_id, 5, ctx.effective_abilities, ctx.rules)
        } else {
            0
        },
    };
    let val = compute_bonus_value(
        b,
        max_rank_in_path,
        effective_rank_count,
        ctx.level,
        profile_ranks,
        ctx.final_stats,
    );
    let sign = if val >= 0 { "+" } else { "" };
    let label = bonus_target_label(b.target, ctx.energy_type);
    let cond = condition_suffix(b.condition);
    Some(format!("Actuel : {sign}{val} {label}{cond}"))
}

fn format_weapon_modifier_badges(
    wm: &WeaponModifierRule,
    path_id: &str,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
    out: &mut Vec<String>,
) {
    let tag_label = wm
        .tags
        .as_deref()
        .and_then(|tags| tags.first())
        .map(String::as_str)
        .unwrap_or("arme");

    if let Some(per_r5) = wm.damage_per_profile_rank5 {
        let count = count_owner_profile_paths_at_rank(path_id, 5, effective_abilities, rules);
        let total = wm.damage_bonus.unwrap_or(0) + per_r5 * count;
        push_unique(out, format!("Actuel : +{total} DM ({tag_label})"));
    }

    if let Some(per_r4) = wm.crit_range_per_profile_rank4 {
        let count = count_owner_profile_paths_at_rank(path_id, 4, effective_abilities, rules);
        let total = wm.crit_range_bonus.unwrap_or(0) + per_r4 * count;
        let crit_label = if tag_label == "sabre" {
            "sabres"
        } else {
            tag_label
        };
        push_unique(out, format!("Actuel : +{total} Crit ({crit_label})"));
    }
}

fn evaluate_dynamic_value(
    rule: &DynamicEffectRuleStatic,
    path_id: &str,
    max_rank_in_path: i32,
    level: i32,
    final_stats: &StatBlock,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> i32 {
    let mut val = rule.base;
    if let Some(ref at_rank) = rule.at_rank {
        if let Some(v) = lookup_threshold_value(at_rank, max_rank_in_path) {
            val = v;
        }
    }
    if let Some(per_rank) = rule.per_rank {
        val += per_rank * max_rank_in_path;
    }
    if let Some(per_level) = rule.per_level {
        val += per_level * level;
    }
    if let Some(per_r3) = rule.per_profile_rank3 {
        val += per_r3
            * count_profile_paths_at_rank_ext(
                path_id,
                3,
                rule.exclude_self_path,
                &rule.extra_counted_paths,
                effective_abilities,
                rules,
            );
    }
    if let Some(per_r4) = rule.per_profile_rank4 {
        val += per_r4
            * count_profile_paths_at_rank_ext(
                path_id,
                4,
                rule.exclude_self_path,
                &rule.extra_counted_paths,
                effective_abilities,
                rules,
            );
    }
    if let Some(per_r5) = rule.per_profile_rank5 {
        val += per_r5
            * count_profile_paths_at_rank_ext(
                path_id,
                5,
                rule.exclude_self_path,
                &rule.extra_counted_paths,
                effective_abilities,
                rules,
            );
    }
    if let Some(stat) = rule.stat {
        val += final_stats.get(stat);
    }
    if let Some(max_val) = rule.max_value {
        val = val.min(max_val);
    }
    if let Some(max_stat) = rule.max_stat {
        val = val.min(final_stats.get(max_stat).max(0));
    }
    val.max(0)
}

fn format_signed_term(base: &str, add: i32, suffix: &str) -> String {
    let trimmed_suffix = suffix.trim();
    let tail = if trimmed_suffix.is_empty() {
        String::new()
    } else {
        format!(" {trimmed_suffix}")
    };
    if add > 0 {
        format!("{base} + {add}{tail}")
    } else if add < 0 {
        format!("{base} - {}{tail}", add.abs())
    } else {
        format!("{base}{tail}")
    }
}

fn format_dynamic_effect_badge(
    rule: &DynamicEffectRuleStatic,
    path_id: &str,
    rank: u8,
    level: i32,
    final_stats: &StatBlock,
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> Option<String> {
    let (max_rank_in_path, _) =
        resolve_path_rank_metrics(path_id, rank, effective_abilities, rules);
    let val = evaluate_dynamic_value(
        rule,
        path_id,
        max_rank_in_path,
        level,
        final_stats,
        effective_abilities,
        rules,
    );
    if rule.hide_if_zero && val <= 0 {
        return None;
    }

    let bonus_add = rule.bonus_stat.map_or(0, |s| final_stats.get(s))
        + if rule.bonus_level { level } else { 0 };

    let mut body = if let Some(ref dice) = rule.dice_prefix {
        format_signed_term(dice, val + bonus_add, &rule.unit)
    } else if rule.bonus_stat.is_some() || rule.bonus_level {
        let base_term = if rule.unit.starts_with("d4°") || rule.unit.starts_with('/') {
            format!("{}{val}{}", rule.value_prefix, rule.unit)
        } else {
            format!("{}{val} {}", rule.value_prefix, rule.unit)
        };
        format_signed_term(&base_term, bonus_add, rule.suffix.as_deref().unwrap_or(""))
    } else if rule.unit.starts_with("d4°") || rule.unit.starts_with('/') {
        format!("{}{val}{}", rule.value_prefix, rule.unit)
    } else {
        format!("{}{val} {}", rule.value_prefix, rule.unit)
    };

    if let (Some(d_stat), Some(ref d_unit)) = (rule.duration_stat, &rule.duration_unit) {
        let dur = final_stats.get(d_stat).max(1);
        body.push_str(&format!(" ({dur} {d_unit})"));
    }

    Some(format!("{} : {body}", rule.label))
}

/// Résout les badges « Valeur actuelle » des capacités acquises (effets permanents évolutifs et effets dynamiques).
pub(crate) fn compute_resolved_rank_effects(
    record: &CharacterRecord,
    effective_abilities: &[AcquiredAbility],
    final_stats: &StatBlock,
    energy_type: EnergyType,
    rules: &RulesDatabase,
) -> HashMap<String, Vec<String>> {
    let ctx = RankEffectCtx {
        level: i32::from(record.level.max(1)),
        final_stats,
        effective_abilities,
        energy_type,
        rules,
    };
    let mut resolved: HashMap<String, Vec<String>> = HashMap::new();

    for acq in effective_abilities {
        let Some(rank_data) = get_effective_rank(record, &acq.path_id, acq.rank, rules) else {
            continue;
        };
        let Some(ref mods) = rank_data.modifiers else {
            continue;
        };

        let mut badges: Vec<String> = Vec::new();
        if let Some(ref bonuses) = mods.bonuses {
            for b in bonuses {
                if let Some(badge) = format_permanent_bonus_badge(b, &acq.path_id, acq.rank, &ctx) {
                    push_unique(&mut badges, badge);
                }
            }
        }
        if let Some(ref wms) = mods.weapon_modifiers {
            for wm in wms {
                format_weapon_modifier_badges(
                    wm,
                    &acq.path_id,
                    effective_abilities,
                    rules,
                    &mut badges,
                );
            }
        }
        if let Some(ref dyn_effects) = mods.dynamic_effects {
            for eff in dyn_effects {
                if let Some(badge) = format_dynamic_effect_badge(
                    eff,
                    &acq.path_id,
                    acq.rank,
                    ctx.level,
                    final_stats,
                    effective_abilities,
                    rules,
                ) {
                    push_unique(&mut badges, badge);
                }
            }
        }

        if !badges.is_empty() {
            resolved.insert(format!("{}_{}", acq.path_id, acq.rank), badges);
        }
    }

    resolved
}
