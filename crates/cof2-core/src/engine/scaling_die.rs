use crate::engine::bonuses::EvaluatedBonuses;
use crate::models::ScalingDieInfo;

const MAX_STEP: u8 = 5;

fn step_spec(step: u8) -> (u8, u8, &'static str) {
    match step {
        0 => (1, 4, "d4"),
        1 => (1, 6, "d6"),
        2 => (1, 8, "d8"),
        3 => (1, 10, "d10"),
        4 => (1, 12, "d12"),
        _ => (2, 6, "2d6"),
    }
}

fn level_tier(level: u8) -> (u8, &'static str, Option<u8>) {
    match level {
        0..=5 => (0, "1-5", Some(6)),
        6..=8 => (1, "6-8", Some(9)),
        9..=11 => (2, "9-11", Some(12)),
        12..=14 => (3, "12-14", Some(15)),
        _ => (4, "15+", None),
    }
}

fn clamp_step(step: i32) -> u8 {
    match step {
        s if s <= 0 => 0,
        s if s >= i32::from(MAX_STEP) => MAX_STEP,
        s => s as u8,
    }
}

/// Calcule la valeur courante et la traçabilité du dé évolutif (`d4°`).
pub(crate) fn compute_scaling_die(
    level: u8,
    evaluated_bonuses: &EvaluatedBonuses,
) -> ScalingDieInfo {
    let (base_step, tier_range, next_tier_level) = level_tier(level);
    let (_, _, base_label) = step_spec(base_step);

    let bonus_steps = evaluated_bonuses.scaling_die_steps;
    let effective_step = clamp_step(i32::from(base_step) + bonus_steps);
    let (dice_count, dice_sides, label) = step_spec(effective_step);

    let next_tier_label = next_tier_level.map(|_| {
        let next_step = clamp_step(i32::from(base_step + 1) + bonus_steps);
        let (_, _, next_lbl) = step_spec(next_step);
        next_lbl.to_string()
    });

    ScalingDieInfo {
        label: label.to_string(),
        dice_count,
        dice_sides,
        base_step,
        base_label: base_label.to_string(),
        tier_range: tier_range.to_string(),
        bonus_steps,
        effective_step,
        bonus_sources: evaluated_bonuses.scaling_die_sources.clone(),
        next_tier_level,
        next_tier_label,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::ScalingDieBonusSource;

    fn bonuses_with_steps(steps: i32) -> EvaluatedBonuses {
        let mut b = EvaluatedBonuses {
            scaling_die_steps: steps,
            ..EvaluatedBonuses::default()
        };
        if steps != 0 {
            b.scaling_die_sources.push(ScalingDieBonusSource {
                label: "Capacité d'apprentissage".to_string(),
                steps,
            });
        }
        b
    }

    #[test]
    fn standard_level_tiers() {
        let none = EvaluatedBonuses::default();
        let cases = [
            (1, "d4", 1, 4, "1-5", Some(6), Some("d6")),
            (5, "d4", 1, 4, "1-5", Some(6), Some("d6")),
            (6, "d6", 1, 6, "6-8", Some(9), Some("d8")),
            (8, "d6", 1, 6, "6-8", Some(9), Some("d8")),
            (9, "d8", 1, 8, "9-11", Some(12), Some("d10")),
            (11, "d8", 1, 8, "9-11", Some(12), Some("d10")),
            (12, "d10", 1, 10, "12-14", Some(15), Some("d12")),
            (14, "d10", 1, 10, "12-14", Some(15), Some("d12")),
            (15, "d12", 1, 12, "15+", None, None),
            (20, "d12", 1, 12, "15+", None, None),
        ];

        for (lvl, label, count, sides, tier, next_lvl, next_lbl) in cases {
            let info = compute_scaling_die(lvl, &none);
            assert_eq!(info.label, label, "level {lvl}");
            assert_eq!(info.dice_count, count, "level {lvl}");
            assert_eq!(info.dice_sides, sides, "level {lvl}");
            assert_eq!(info.tier_range, tier, "level {lvl}");
            assert_eq!(info.next_tier_level, next_lvl, "level {lvl}");
            assert_eq!(info.next_tier_label.as_deref(), next_lbl, "level {lvl}");
        }
    }

    #[test]
    fn half_elf_plus_one_step_progression() {
        let plus_one = bonuses_with_steps(1);
        let cases = [
            (1, "d6", "d4", 1, 6, Some(6), Some("d8")),
            (5, "d6", "d4", 1, 6, Some(6), Some("d8")),
            (6, "d8", "d6", 1, 8, Some(9), Some("d10")),
            (9, "d10", "d8", 1, 10, Some(12), Some("d12")),
            (12, "d12", "d10", 1, 12, Some(15), Some("2d6")),
            (15, "2d6", "d12", 2, 6, None, None),
        ];

        for (lvl, label, base_lbl, count, sides, next_lvl, next_lbl) in cases {
            let info = compute_scaling_die(lvl, &plus_one);
            assert_eq!(info.label, label, "level {lvl}");
            assert_eq!(info.base_label, base_lbl, "level {lvl}");
            assert_eq!(info.dice_count, count, "level {lvl}");
            assert_eq!(info.dice_sides, sides, "level {lvl}");
            assert_eq!(info.bonus_steps, 1, "level {lvl}");
            assert_eq!(info.bonus_sources.len(), 1, "level {lvl}");
            assert_eq!(info.next_tier_level, next_lvl, "level {lvl}");
            assert_eq!(info.next_tier_label.as_deref(), next_lbl, "level {lvl}");
        }
    }

    #[test]
    fn clamps_extreme_bonus_steps() {
        let high = bonuses_with_steps(10);
        let info = compute_scaling_die(15, &high);
        assert_eq!(info.effective_step, 5);
        assert_eq!(info.label, "2d6");

        let low = bonuses_with_steps(-5);
        let info_low = compute_scaling_die(1, &low);
        assert_eq!(info_low.effective_step, 0);
        assert_eq!(info_low.label, "d4");
    }
}
