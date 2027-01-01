use crate::engine::paths::get_effective_rank;
use crate::models::{CharacterRecord, ComputedCharacterSheet};
use crate::rules::{
    CompanionFormulaStatic, CompanionStatBlockStatic, ProfileStatic, RulesDatabase,
};
use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedCompanionAttack {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attack_bonus: Option<String>,
    pub damage: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedCompanionStats {
    pub path_id: String,
    pub rank: u8,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub defense: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hp: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub initiative: Option<String>,
    pub attacks: Vec<ResolvedCompanionAttack>,
}

pub fn evaluate_companion_formula(
    formula: Option<&CompanionFormulaStatic>,
    level: i32,
    max_rank_in_path: i32,
    sheet: &ComputedCharacterSheet,
    profile_rank5_count: i32,
) -> Option<i32> {
    let formula = formula?;
    let mut total = formula.base.unwrap_or(0);
    if let Some(per_rank) = formula.per_rank {
        total += per_rank * max_rank_in_path;
    }
    if let Some(per_level) = formula.per_level {
        total += per_level * level;
    }
    if let Some(per_r5) = formula.per_profile_rank5 {
        if formula
            .profile_rank5_min_path_rank
            .is_none_or(|min_r| max_rank_in_path >= min_r)
        {
            total += per_r5 * profile_rank5_count;
        }
    }
    if let Some(stat) = formula.stat {
        total += sheet.final_stats.get(stat);
    }
    if let Some(ref hero_ref) = formula.hero_stat_ref {
        match hero_ref.as_str() {
            "initiative" => total += sheet.initiative,
            "magicAttack" => total += sheet.attacks.magique,
            "contactAttack" => total += sheet.attacks.contact,
            "distanceAttack" => total += sheet.attacks.distance,
            "defense" => total += sheet.defense,
            _ => {}
        }
    }
    if let Some(offset) = formula.offset {
        total += offset;
    }
    Some(total)
}

fn profile_contains_path(profile: &ProfileStatic, path_id: &str) -> bool {
    profile.paths.iter().any(|pid| pid == path_id)
        || profile.optional_paths.iter().any(|pid| pid == path_id)
}

fn resolve_owner_profile<'a>(
    record: &CharacterRecord,
    path_id: &str,
    rules: &'a RulesDatabase,
) -> Option<&'a ProfileStatic> {
    if let Some(primary) = rules.profiles.get(&record.profile_id) {
        if profile_contains_path(primary, path_id) {
            return Some(primary);
        }
    }
    if record.is_hybrid.unwrap_or(false) {
        if let Some(secondary) = record
            .secondary_profile_id
            .as_deref()
            .and_then(|id| rules.profiles.get(id))
        {
            if profile_contains_path(secondary, path_id) {
                return Some(secondary);
            }
        }
    }
    rules
        .path_owner_profile
        .get(path_id)
        .and_then(|owner_id| rules.profiles.get(owner_id))
        .or_else(|| rules.profiles.get(&record.profile_id))
}

pub fn resolve_companion_block(
    companion: &CompanionStatBlockStatic,
    record: &CharacterRecord,
    sheet: &ComputedCharacterSheet,
    path_id: &str,
    rank: u8,
    rules: &RulesDatabase,
) -> ResolvedCompanionStats {
    let level = i32::from(record.level.max(1));
    let max_rank_in_path = i32::from(
        record
            .acquired_abilities
            .iter()
            .filter(|a| a.path_id == path_id)
            .map(|a| a.rank)
            .max()
            .unwrap_or(1),
    );

    let owner_profile = resolve_owner_profile(record, path_id, rules);

    let profile_rank5_count = owner_profile
        .map(|p| {
            p.paths
                .iter()
                .chain(p.optional_paths.iter().filter(|pid| !p.paths.contains(pid)))
                .filter(|pid| {
                    record
                        .acquired_abilities
                        .iter()
                        .any(|a| &a.path_id == *pid && a.rank >= 5)
                })
                .count() as i32
        })
        .unwrap_or(0)
        .max(1);

    let def_val = evaluate_companion_formula(
        companion.defense_formula.as_ref(),
        level,
        max_rank_in_path,
        sheet,
        profile_rank5_count,
    );
    let hp_val = evaluate_companion_formula(
        companion.hp_formula.as_ref(),
        level,
        max_rank_in_path,
        sheet,
        profile_rank5_count,
    );
    let init_val = evaluate_companion_formula(
        companion.initiative_formula.as_ref(),
        level,
        max_rank_in_path,
        sheet,
        profile_rank5_count,
    );

    let attacks = companion
        .attacks
        .iter()
        .map(|atk| {
            let atk_val = evaluate_companion_formula(
                atk.attack_formula.as_ref(),
                level,
                max_rank_in_path,
                sheet,
                profile_rank5_count,
            );
            let attack_bonus = match atk_val {
                Some(v) if v >= 0 => Some(format!("+{v}")),
                Some(v) => Some(v.to_string()),
                None => atk.attack_bonus.clone(),
            };
            ResolvedCompanionAttack {
                name: atk.name.clone(),
                attack_bonus,
                damage: atk.damage.clone(),
            }
        })
        .collect();

    ResolvedCompanionStats {
        path_id: path_id.to_string(),
        rank,
        name: companion.name.clone(),
        defense: def_val
            .map(|v| v.to_string())
            .or_else(|| companion.defense.clone()),
        hp: hp_val
            .map(|v| v.to_string())
            .or_else(|| companion.hp.clone()),
        initiative: init_val
            .map(|v| v.to_string())
            .or_else(|| companion.initiative.clone()),
        attacks,
    }
}

/// Résout tous les compagnons liés aux capacités acquises d'un personnage.
pub fn resolve_character_companions(
    record: &CharacterRecord,
    sheet: &ComputedCharacterSheet,
    rules: &RulesDatabase,
) -> Vec<ResolvedCompanionStats> {
    let mut out = Vec::new();
    for acq in &record.acquired_abilities {
        let Some(rank_data) = get_effective_rank(record, &acq.path_id, acq.rank, rules) else {
            continue;
        };
        let Some(ref companions) = rank_data.companions else {
            continue;
        };
        if companions.len() > 1 {
            let choice_key = format!("{}_{}", acq.path_id, acq.rank);
            if let Some(comp) = record
                .path_rank_choices
                .get(&choice_key)
                .and_then(|chosen_name| companions.iter().find(|c| &c.name == chosen_name))
            {
                out.push(resolve_companion_block(
                    comp,
                    record,
                    sheet,
                    &acq.path_id,
                    acq.rank,
                    rules,
                ));
                continue;
            }
        }
        for comp in companions {
            out.push(resolve_companion_block(
                comp,
                record,
                sheet,
                &acq.path_id,
                acq.rank,
                rules,
            ));
        }
    }
    out
}

#[cfg(all(test, feature = "embed-extensions"))]
mod tests {
    use super::resolve_owner_profile;
    use crate::engine::{creation::default_character_record, RulesEngine};
    use crate::models::AcquiredAbility;
    use crate::rules::RulesDatabase;

    #[test]
    fn resolve_owner_profile_is_deterministic_for_primary_optional_hybrid_and_external() {
        let Ok(rules) = RulesDatabase::global() else {
            panic!("RulesDatabase::global() devrait se charger");
        };
        let mut record = default_character_record(rules);

        record.profile_id = "caravanier".to_string();
        record.is_hybrid = Some(false);
        record.secondary_profile_id = None;
        let primary_owner = resolve_owner_profile(&record, "voie-du-marchand", rules);
        assert_eq!(primary_owner.map(|p| p.id.as_str()), Some("caravanier"));

        record.profile_id = "magicien".to_string();
        let optional_owner = resolve_owner_profile(&record, "voie-des-arcanes-exhumes", rules);
        assert_eq!(optional_owner.map(|p| p.id.as_str()), Some("magicien"));

        record.profile_id = "guerrier".to_string();
        record.is_hybrid = Some(true);
        record.secondary_profile_id = Some("caravanier".to_string());
        let hybrid_owner = resolve_owner_profile(&record, "voie-du-marchand", rules);
        assert_eq!(hybrid_owner.map(|p| p.id.as_str()), Some("caravanier"));

        record.is_hybrid = Some(false);
        record.secondary_profile_id = None;
        let external_owner = resolve_owner_profile(&record, "voie-du-marchand", rules);
        assert_eq!(external_owner.map(|p| p.id.as_str()), Some("caravanier"));
    }

    #[test]
    fn companion_giant_mount_scales_with_profile_rank5_paths() {
        let Ok(rules) = RulesDatabase::global() else {
            panic!("RulesDatabase::global() devrait se charger");
        };
        let mut record = default_character_record(rules);
        record.profile_id = "caravanier".to_string();
        record.level = 10;
        record.selected_path_ids = vec![
            "voie-du-marchand".to_string(),
            "voie-du-baroudeur".to_string(),
        ];
        record.acquired_abilities = vec![
            AcquiredAbility {
                path_id: "voie-du-marchand".to_string(),
                rank: 5,
            },
            AcquiredAbility {
                path_id: "voie-du-baroudeur".to_string(),
                rank: 5,
            },
        ];

        let Ok(sheet) = RulesEngine::compute_sheet(&record, rules) else {
            panic!("RulesEngine::compute_sheet devrait réussir");
        };
        let mount = sheet.companions.iter().find(|c| c.name == "Monture géante");
        let Some(mount) = mount else {
            panic!("La monture géante doit être résolue pour le rang 5 de voie-du-marchand");
        };

        // 2 voies de caravanier au rang 5 => M = 2 : DEF 16 + 2 = 18, ATK +10 + 2 = +12.
        assert_eq!(mount.defense.as_deref(), Some("18"));
        assert_eq!(mount.attacks[0].attack_bonus.as_deref(), Some("+12"));
    }
}
