use crate::engine::bonuses::CollectedBonus;
use std::collections::HashSet;

use crate::engine::paths::get_effective_rank;
use crate::models::{AcquiredAbility, CharacterRecord, StatBlock, StatCode, WeaponModifierRule};
use crate::rules::{
    PeopleStatic, RacialStatOption, RankModifiersStatic, RulesDatabase, StatSubstitutionRuleStatic,
};
use std::collections::HashMap;

pub(crate) const ALL_STAT_CODES: [StatCode; 7] = [
    StatCode::FOR,
    StatCode::AGI,
    StatCode::CON,
    StatCode::PER,
    StatCode::INT,
    StatCode::VOL,
    StatCode::CHA,
];

#[derive(Debug, Clone)]
pub(crate) struct CollectedSubstitution<'a> {
    pub path_id: &'a str,
    pub rank: u8,
    pub rule: &'a StatSubstitutionRuleStatic,
}

pub(crate) struct StatDecomposition<'a> {
    pub base_stats: StatBlock,
    pub racial_bonus_stats: StatBlock,
    pub path_bonus_stats: StatBlock,
    pub manual_bonus_stats: StatBlock,
    pub age_bonus_stats: StatBlock,
    pub magic_bonus_stats: StatBlock,
    pub other_bonus_stats: StatBlock,
    pub final_stats: StatBlock,
    pub collected_bonuses: Vec<CollectedBonus<'a>>,
    pub stat_substitutions: Vec<CollectedSubstitution<'a>>,
    pub active_weapon_modifiers: Vec<WeaponModifierRule>,
    pub luck_stat_replacement: Option<StatCode>,
    pub mana_stat_replacement: Option<StatCode>,
    pub path_situational_notes: Vec<String>,
    pub spell_count: i32,
}

pub(crate) fn empty_stat_map() -> StatBlock {
    StatBlock::default()
}

pub(crate) fn parse_stat(s: &str) -> Result<StatCode, ()> {
    match s {
        "FOR" => Ok(StatCode::FOR),
        "AGI" => Ok(StatCode::AGI),
        "CON" => Ok(StatCode::CON),
        "PER" => Ok(StatCode::PER),
        "INT" => Ok(StatCode::INT),
        "VOL" => Ok(StatCode::VOL),
        "CHA" => Ok(StatCode::CHA),
        _ => Err(()),
    }
}

struct ModifierCollector<'a> {
    path_bonus_stats: StatBlock,
    collected_bonuses: Vec<CollectedBonus<'a>>,
    stat_substitutions: Vec<CollectedSubstitution<'a>>,
    active_weapon_modifiers: Vec<WeaponModifierRule>,
    luck_stat_replacement: Option<StatCode>,
    mana_stat_replacement: Option<StatCode>,
    path_situational_notes: Vec<String>,
}

impl<'a> ModifierCollector<'a> {
    fn new() -> Self {
        Self {
            path_bonus_stats: empty_stat_map(),
            collected_bonuses: Vec::new(),
            stat_substitutions: Vec::new(),
            active_weapon_modifiers: Vec::new(),
            luck_stat_replacement: None,
            mana_stat_replacement: None,
            path_situational_notes: Vec::new(),
        }
    }

    /// Collecte récursivement les modificateurs de rang (stats, bonus évolutifs, substitutions, notes).
    fn collect(
        &mut self,
        modifiers: &'a RankModifiersStatic,
        path_id: &'a str,
        rank: u8,
        path_rank_choices: &HashMap<String, String>,
        effective_abilities: &[AcquiredAbility],
        rules: &RulesDatabase,
    ) {
        if let Some(ref choice_options) = modifiers.choice_options {
            if !choice_options.is_empty() {
                let choice_key = format!("{path_id}_{rank}");
                if let Some(opt) = path_rank_choices
                    .get(&choice_key)
                    .and_then(|chosen_id| choice_options.iter().find(|o| &o.id == chosen_id))
                {
                    if let Some(ref opt_mods) = opt.modifiers {
                        self.collect(
                            opt_mods,
                            path_id,
                            rank,
                            path_rank_choices,
                            effective_abilities,
                            rules,
                        );
                    }
                }
            }
        }

        if let Some(ref stats) = modifiers.stats {
            for &(stat, val) in stats {
                self.path_bonus_stats.add(stat, val);
            }
        }

        if let Some(ref bonuses) = modifiers.bonuses {
            for bonus in bonuses {
                self.collected_bonuses.push(CollectedBonus {
                    path_id,
                    rank,
                    bonus,
                });
            }
        }

        if let Some(ref subs) = modifiers.stat_substitutions {
            for rule in subs {
                self.stat_substitutions.push(CollectedSubstitution {
                    path_id,
                    rank,
                    rule,
                });
            }
        }

        if let Some(ref wms) = modifiers.weapon_modifiers {
            for wm in wms {
                let mut resolved = wm.clone();
                if let Some(per_r5) = wm.damage_per_profile_rank5 {
                    let count = crate::engine::bonuses::count_owner_profile_paths_at_rank(
                        path_id,
                        5,
                        effective_abilities,
                        rules,
                    );
                    resolved.damage_bonus =
                        Some(resolved.damage_bonus.unwrap_or(0) + per_r5 * count);
                }
                if let Some(per_r4) = wm.crit_range_per_profile_rank4 {
                    let count = crate::engine::bonuses::count_owner_profile_paths_at_rank(
                        path_id,
                        4,
                        effective_abilities,
                        rules,
                    );
                    resolved.crit_range_bonus =
                        Some(resolved.crit_range_bonus.unwrap_or(0) + per_r4 * count);
                }
                self.active_weapon_modifiers.push(resolved);
            }
        }

        if let Some(rep) = modifiers.luck_stat_replacement {
            self.luck_stat_replacement = Some(rep);
        }
        if let Some(rep) = modifiers.mana_stat_replacement {
            self.mana_stat_replacement = Some(rep);
        }

        if let Some(ref notes) = modifiers.situational_notes {
            for n in notes {
                if !self.path_situational_notes.contains(n) {
                    self.path_situational_notes.push(n.clone());
                }
            }
        }
    }
}

pub(crate) fn compute_racial_stat_modifiers_for_people(
    people: Option<&PeopleStatic>,
    racial_stat_choices: &[StatCode],
    fallback_modifiers: Option<&StatBlock>,
) -> StatBlock {
    let mut mods = empty_stat_map();
    let Some(people) = people else {
        if let Some(fb) = fallback_modifiers {
            mods = *fb;
        }
        return mods;
    };

    if let Some(ref racial_mods) = people.stats {
        for &(stat, modif) in racial_mods {
            mods.add(stat, modif);
        }
    }
    if let Some(ref choices) = people.stat_choices {
        for (idx, choice) in choices.iter().enumerate() {
            if let Some(chosen_stat) = racial_stat_choices.get(idx) {
                mods.add(*chosen_stat, choice.value);
            } else if let Some(RacialStatOption::Stat(st)) = choice.options.first() {
                mods.add(*st, choice.value);
            }
        }
    }
    if ALL_STAT_CODES.iter().all(|&s| mods.get(s) == 0)
        && people.stats.is_none()
        && people.stat_choices.is_none()
    {
        if let Some(fb) = fallback_modifiers {
            mods = *fb;
        }
    }
    mods
}

/// Calcule les modificateurs de caractéristiques raciaux d'un peuple selon les choix sélectionnés.
pub fn compute_racial_stat_modifiers(
    people_id: &str,
    racial_stat_choices: &[StatCode],
    fallback_modifiers: Option<&StatBlock>,
    rules: &RulesDatabase,
) -> StatBlock {
    compute_racial_stat_modifiers_for_people(
        rules.peoples.get(people_id),
        racial_stat_choices,
        fallback_modifiers,
    )
}

/// Calcule la décomposition unitaire des 7 caractéristiques et collecte les modificateurs de Passe 1.
pub(crate) fn compute_stats<'a>(
    record: &CharacterRecord,
    people: &PeopleStatic,
    effective_abilities: &[AcquiredAbility],
    no_mana_granted: &HashSet<(String, u8)>,
    magic_bonus_stats: &StatBlock,
    rules: &'a RulesDatabase,
) -> StatDecomposition<'a> {
    let base_stats = record.base_stats;

    let racial_bonus_stats = compute_racial_stat_modifiers_for_people(
        Some(people),
        &record.racial_stat_choices,
        Some(&record.racial_stat_modifiers),
    );

    let mut collector = ModifierCollector::new();
    let mut spell_count = 0i32;

    for acq in effective_abilities {
        if let Some(path) = rules.paths.get(&acq.path_id) {
            if let Some(rank_data) = get_effective_rank(record, &acq.path_id, acq.rank, rules) {
                if rank_data.is_spell
                    && rank_data.grants_mana
                    && !no_mana_granted
                        .iter()
                        .any(|(pid, r)| pid == &acq.path_id && *r == acq.rank)
                {
                    spell_count += 1;
                }
                if let Some(ref mods) = rank_data.modifiers {
                    collector.collect(
                        mods,
                        path.id.as_str(),
                        acq.rank,
                        &record.path_rank_choices,
                        effective_abilities,
                        rules,
                    );
                }
            }
        }
    }

    let manual_bonus_stats = record.manual_stat_bonuses;
    let age_bonus_stats = crate::engine::age::age_stat_modifiers(record.starting_age_category);

    let mut other_bonus_stats = empty_stat_map();
    let mut final_stats = empty_stat_map();
    for stat in ALL_STAT_CODES {
        let base = base_stats.get(stat);
        let racial = racial_bonus_stats.get(stat);
        let path = collector.path_bonus_stats.get(stat);
        let manual = manual_bonus_stats.get(stat);
        let age = age_bonus_stats.get(stat);
        let magic = magic_bonus_stats.get(stat);
        let other = path + manual + age + magic;
        other_bonus_stats.set(stat, other);
        final_stats.set(stat, base + racial + other);
    }

    StatDecomposition {
        base_stats,
        racial_bonus_stats,
        path_bonus_stats: collector.path_bonus_stats,
        manual_bonus_stats,
        age_bonus_stats,
        magic_bonus_stats: *magic_bonus_stats,
        other_bonus_stats,
        final_stats,
        collected_bonuses: collector.collected_bonuses,
        stat_substitutions: collector.stat_substitutions,
        active_weapon_modifiers: collector.active_weapon_modifiers,
        luck_stat_replacement: collector.luck_stat_replacement,
        mana_stat_replacement: collector.mana_stat_replacement,
        path_situational_notes: collector.path_situational_notes,
        spell_count,
    }
}
