use cof2_core::models::{AcquiredAbility, CharacterRecord};
use cof2_core::rules::{PathType, RulesDatabase};
use cof2_core::validation::validate_and_migrate_record;
use cof2_core::RulesEngine;
use serde_json::json;
use std::collections::{HashMap, HashSet};

fn base_char(people_id: &str, profile_id: &str, abilities: Vec<(&str, u8)>) -> CharacterRecord {
    let rules = RulesDatabase::global().expect("rules load");
    let mut c = cof2_core::engine::creation::default_character_record(rules);
    c.people_id = people_id.to_string();
    c.profile_id = profile_id.to_string();
    c.level = 1;
    c.equipped_armor_id = None;
    c.equipped_shield_id = None;
    c.acquired_abilities = abilities
        .into_iter()
        .map(|(pid, r)| AcquiredAbility {
            path_id: pid.to_string(),
            rank: r,
        })
        .collect();
    c.selected_path_ids = c
        .acquired_abilities
        .iter()
        .map(|a| a.path_id.clone())
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    c
}

#[test]
fn test_no_duplicate_ids_and_both_expert_paths_present() {
    let rules = RulesDatabase::global().expect("rules load");
    for (label, order) in [
        ("peoples", &rules.peoples_order),
        ("profiles", &rules.profiles_order),
        ("armors", &rules.armors_order),
        ("weapons", &rules.weapons_order),
        ("paths", &rules.paths_order),
        ("deities", &rules.deities_order),
    ] {
        let mut seen = HashSet::new();
        for id in order {
            assert!(seen.insert(id.as_str()), "Duplicate ID in {label}: {id}");
        }
    }

    let prestige = rules
        .paths
        .get("voie-de-l-expert")
        .expect("prestige expert path must exist");
    assert_eq!(prestige.path_type, Some(PathType::Prestige));
    assert_eq!(
        prestige.ranks.iter().map(|r| r.rank).collect::<Vec<_>>(),
        vec![4, 5, 6, 7, 8]
    );

    let pro = rules
        .paths
        .get("voie-de-l-expert-professionnel")
        .expect("historical pro expert path must exist");
    assert_eq!(pro.path_type, Some(PathType::HistoricalPro));
    assert_eq!(
        pro.ranks.iter().map(|r| r.rank).collect::<Vec<_>>(),
        vec![1, 2, 3, 4, 5]
    );
}

#[test]
fn test_legacy_expert_pro_migration_and_prestige_preservation() {
    let rules = RulesDatabase::global().expect("rules load");

    // Historical sheet using legacy ID must migrate cleanly.
    let legacy_hist = json!({
        "id": "hist-1",
        "peopleId": "humain",
        "profileId": "voleur",
        "level": 3,
        "useHistoricalPaths": true,
        "selectedPathIds": ["voie-de-l-expert"],
        "acquiredAbilities": [
            { "pathId": "voie-de-l-expert", "rank": 1 },
            { "pathId": "voie-de-l-expert", "rank": 3 }
        ],
        "pathRankChoices": {
            "voie-de-l-expert_3": "Talent artisanal"
        }
    });
    let res = validate_and_migrate_record(&legacy_hist, rules);
    assert!(res
        .character
        .selected_path_ids
        .contains(&"voie-de-l-expert-professionnel".to_string()));
    assert!(!res
        .character
        .selected_path_ids
        .contains(&"voie-de-l-expert".to_string()));
    assert_eq!(
        res.character
            .path_rank_choices
            .get("voie-de-l-expert-professionnel_3")
            .map(String::as_str),
        Some("Talent artisanal")
    );

    // Non-historical prestige sheet at rank 4 must stay on voie-de-l-expert.
    let prestige_sheet = json!({
        "id": "pres-1",
        "peopleId": "humain",
        "profileId": "voleur",
        "level": 5,
        "useHistoricalPaths": false,
        "selectedPathIds": ["voie-de-l-expert"],
        "acquiredAbilities": [
            { "pathId": "voie-de-l-expert", "rank": 4 }
        ]
    });
    let res_p = validate_and_migrate_record(&prestige_sheet, rules);
    assert!(res_p
        .character
        .selected_path_ids
        .contains(&"voie-de-l-expert".to_string()));
    assert_eq!(
        res_p.character.acquired_abilities[0].path_id,
        "voie-de-l-expert"
    );
}

#[test]
fn test_grants_mana_rules_for_racial_abilities() {
    let rules = RulesDatabase::global().expect("rules load");

    // 0 PM for non-mana spells via direct grantsMana=false
    for (people, path, rank) in [
        ("demi-elfe", "voie-du-demi-elfe", 4),
        ("cambion", "voie-du-cambion", 4),
        ("nephilim", "voie-du-nephilim", 4),
    ] {
        let c = base_char(people, "guerrier", vec![(path, rank)]);
        let sheet = RulesEngine::compute_sheet(&c, rules).expect("compute");
        assert_eq!(sheet.max_pm, 0, "{path} R{rank} must grant 0 PM");
    }

    // 0 PM for non-spell racial capacities
    for (people, path, rank) in [
        ("ame-forgee", "voie-de-l-ame-forgee", 3),
        ("ame-forgee", "voie-de-l-ame-forgee", 4),
        ("drakonide", "voie-du-drakonide", 2),
        ("felis", "voie-du-felis", 4),
        ("wolfer", "voie-du-wolfer", 4),
        ("fee", "voie-de-la-fee", 4),
    ] {
        let c = base_char(people, "guerrier", vec![(path, rank)]);
        let sheet = RulesEngine::compute_sheet(&c, rules).expect("compute");
        assert_eq!(sheet.max_pm, 0, "{path} R{rank} must grant 0 PM");
    }

    // +1 PM for spells explicitly granting mana
    for (people, path, rank) in [
        ("cambion", "voie-du-cambion", 2),
        ("nephilim", "voie-du-nephilim", 2),
        ("humain", "voie-des-esprits-des-choses", 2),
    ] {
        let c = base_char(people, "guerrier", vec![(path, rank)]);
        let sheet = RulesEngine::compute_sheet(&c, rules).expect("compute");
        assert!(sheet.max_pm >= 1, "{path} R{rank} must grant PM");
    }

    // 0 PM for external spell grant with grantsMana=false
    let mut fee = base_char("fee", "guerrier", vec![("voie-de-la-fee", 3)]);
    fee.external_ability_choices = HashMap::from([(
        "voie-de-la-fee_3".to_string(),
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".to_string(),
            rank: 1,
        },
    )]);
    assert_eq!(
        RulesEngine::compute_sheet(&fee, rules)
            .expect("compute")
            .max_pm,
        0
    );

    let mut satyre = base_char("satyre", "guerrier", vec![("voie-du-satyre", 4)]);
    satyre.external_ability_choices = HashMap::from([(
        "voie-du-satyre_4".to_string(),
        AcquiredAbility {
            path_id: "voie-de-l-air".to_string(),
            rank: 1,
        },
    )]);
    assert_eq!(
        RulesEngine::compute_sheet(&satyre, rules)
            .expect("compute")
            .max_pm,
        0
    );

    let farfadet = base_char("farfadet", "guerrier", vec![("voie-du-farfadet", 3)]);
    assert_eq!(
        RulesEngine::compute_sheet(&farfadet, rules)
            .expect("compute")
            .max_pm,
        0
    );

    // Elfe des profondeurs R2: 0 PM for warrior capacity, +1 PM (not +2) for sorcier spell
    let mut edp_war = base_char(
        "elfe-des-profondeurs",
        "guerrier",
        vec![("voie-de-l-elfe-des-profondeurs", 2)],
    );
    edp_war.external_ability_choices = HashMap::from([(
        "voie-de-l-elfe-des-profondeurs_2".to_string(),
        AcquiredAbility {
            path_id: "voie-du-bouclier".to_string(),
            rank: 1,
        },
    )]);
    assert_eq!(
        RulesEngine::compute_sheet(&edp_war, rules)
            .expect("compute")
            .max_pm,
        0
    );

    let mut edp_spell = base_char(
        "elfe-des-profondeurs",
        "guerrier",
        vec![("voie-de-l-elfe-des-profondeurs", 2)],
    );
    edp_spell.base_stats.VOL = 2;
    edp_spell.external_ability_choices = HashMap::from([(
        "voie-de-l-elfe-des-profondeurs_2".to_string(),
        AcquiredAbility {
            path_id: "voie-de-la-sombre-magie".to_string(),
            rank: 1,
        },
    )]);
    // VOL (2) + 1 spell = 3 PM (not 4 PM double-counted!)
    assert_eq!(
        RulesEngine::compute_sheet(&edp_spell, rules)
            .expect("compute")
            .max_pm,
        3
    );
}
