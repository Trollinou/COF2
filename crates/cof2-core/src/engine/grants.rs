use crate::engine::paths::get_effective_rank;
use crate::models::{AcquiredAbility, CharacterRecord};
use crate::rules::{
    AllowedFamiliesRule, AllowedProfilesRule, ExternalAbilityGrantRuleStatic, RulesDatabase,
};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashSet;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedExternalGrant {
    pub source_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ability: Option<AcquiredAbility>,
    pub available_options: Vec<AcquiredAbility>,
    pub is_auto_granted: bool,
}

fn ability_key(path_id: &str, rank: u8) -> (String, u8) {
    (path_id.to_string(), rank)
}

fn rank_choice_key(path_id: &str, rank: u8) -> String {
    format!("{path_id}_{rank}")
}

fn list_replacement_options(
    rule: &ExternalAbilityGrantRuleStatic,
    owned: &HashSet<(String, u8)>,
    rules: &RulesDatabase,
) -> Vec<(String, u8)> {
    let mut candidates: Vec<(String, u8)> = Vec::new();

    if let Some(ref explicit) = rule.replacement_abilities {
        for c in explicit {
            candidates.push((c.path_id.clone(), c.rank));
        }
    } else {
        let mut path_ids: HashSet<String> = HashSet::new();
        if let Some(ref allowed_profiles) = rule.allowed_profiles {
            match allowed_profiles {
                AllowedProfilesRule::Keyword(kw) if kw == "any" => {
                    for p in rules.profiles.values() {
                        path_ids.extend(p.paths.iter().cloned());
                    }
                }
                AllowedProfilesRule::List(list) => {
                    for pid in list {
                        if let Some(p) = rules.profiles.get(pid) {
                            path_ids.extend(p.paths.iter().cloned());
                        }
                    }
                }
                _ => {}
            }
        }
        if let Some(ref allowed_families) = rule.allowed_families {
            match allowed_families {
                AllowedFamiliesRule::Keyword(kw) if kw == "All" || kw == "any" => {
                    for p in rules.profiles.values() {
                        path_ids.extend(p.paths.iter().cloned());
                    }
                }
                AllowedFamiliesRule::List(families) => {
                    for p in rules.profiles.values() {
                        let eff_family = rules.effective_family(p, None);
                        if families.contains(&eff_family) {
                            path_ids.extend(p.paths.iter().cloned());
                        }
                    }
                }
                _ => {}
            }
        }

        for pid in path_ids {
            if let Some(path) = rules.paths.get(&pid) {
                for r in &path.ranks {
                    if r.rank <= rule.max_rank {
                        candidates.push((pid.clone(), r.rank));
                    }
                }
            }
        }
    }

    candidates
        .into_iter()
        .filter(|(pid, r)| rules.paths.contains_key(pid) && !owned.contains(&(pid.clone(), *r)))
        .collect()
}

/// Résout en une passe les capacités effectives, les dons externes et les capacités accordées sans gain de PM.
pub(crate) fn resolve_abilities_and_grants(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> (
    Vec<AcquiredAbility>,
    Vec<ResolvedExternalGrant>,
    HashSet<(String, u8)>,
) {
    let mut effective = record.acquired_abilities.clone();
    let directly_owned: HashSet<(String, u8)> = record
        .acquired_abilities
        .iter()
        .map(|a| ability_key(&a.path_id, a.rank))
        .collect();
    let mut owned = directly_owned.clone();
    let mut no_mana_granted: HashSet<(String, u8)> = HashSet::new();
    let mut grants = Vec::new();

    for acq in &record.acquired_abilities {
        let grant_rule = get_effective_rank(record, &acq.path_id, acq.rank, rules)
            .and_then(|r| r.modifiers.as_ref())
            .and_then(|m| m.grant_external_ability.as_ref());

        let Some(rule) = grant_rule else {
            continue;
        };

        let source_key = rank_choice_key(&acq.path_id, acq.rank);
        let choice = record.external_ability_choices.get(&source_key);

        if let Some(ref def) = rule.default_ability {
            let def_key = ability_key(&def.path_id, def.rank);
            if !owned.contains(&def_key) {
                if !rule.grants_mana && !directly_owned.contains(&def_key) {
                    no_mana_granted.insert(def_key.clone());
                }
                owned.insert(def_key);
                let granted = AcquiredAbility {
                    path_id: def.path_id.clone(),
                    rank: def.rank,
                };
                effective.push(granted.clone());
                grants.push(ResolvedExternalGrant {
                    source_key,
                    ability: Some(granted),
                    available_options: Vec::new(),
                    is_auto_granted: true,
                });
                continue;
            }
        }

        let options: Vec<AcquiredAbility> = list_replacement_options(rule, &owned, rules)
            .into_iter()
            .map(|(path_id, rank)| AcquiredAbility { path_id, rank })
            .collect();

        let selected = choice.and_then(|c| {
            options
                .iter()
                .find(|o| o.path_id == c.path_id && o.rank == c.rank)
                .cloned()
        });
        if let Some(ref sel) = selected {
            let sel_key = ability_key(&sel.path_id, sel.rank);
            if !rule.grants_mana && !directly_owned.contains(&sel_key) {
                no_mana_granted.insert(sel_key.clone());
            }
            owned.insert(sel_key);
            effective.push(sel.clone());
        } else if rule.default_ability.is_none() {
            if let Some(chosen) = choice {
                if !chosen.path_id.is_empty() && chosen.rank > 0 {
                    let chosen_key = ability_key(&chosen.path_id, chosen.rank);
                    if owned.insert(chosen_key.clone()) {
                        if !rule.grants_mana && !directly_owned.contains(&chosen_key) {
                            no_mana_granted.insert(chosen_key);
                        }
                        effective.push(chosen.clone());
                    }
                }
            }
        }

        grants.push(ResolvedExternalGrant {
            source_key,
            ability: selected,
            available_options: options,
            is_auto_granted: false,
        });
    }

    (effective, grants, no_mana_granted)
}

/// Résout les capacités effectives (acquises + empruntées via `grantExternalAbility`).
pub(crate) fn resolve_effective_abilities(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<AcquiredAbility> {
    resolve_abilities_and_grants(record, rules).0
}

/// Résout les dons externes détaillés (source, capacité effective, options disponibles).
pub fn resolve_external_grants(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<ResolvedExternalGrant> {
    resolve_abilities_and_grants(record, rules).1
}
