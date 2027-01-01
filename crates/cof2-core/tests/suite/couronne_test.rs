use cof2_core::engine::creation::{apply_racial_defaults, auto_assign_characteristic_array};
use cof2_core::engine::wizard::validate_wizard_state;
use cof2_core::{
    AcquiredAbility, CharacterRecord, LevelProgressionStep, RulesDatabase, RulesEngine, StatBlock,
    StatCode,
};

fn base_hero(people_id: &str, profile_id: &str) -> CharacterRecord {
    CharacterRecord {
        id: "couronne-test".to_string(),
        level: 1,
        people_id: people_id.to_string(),
        profile_id: profile_id.to_string(),
        stat_array_preset: Some("polyvalent".to_string()),
        ..Default::default()
    }
}

#[test]
fn automaton_locks_sex_and_applies_non_stacking_defense_and_rank5_stats() {
    let rules = RulesDatabase::global().expect("rules should load");
    let rec = apply_racial_defaults(
        &base_hero("humain", "guerrier"),
        "automaton",
        None,
        true,
        rules,
    );
    assert_eq!(rec.sex, "Asexué");
    assert!(rec
        .selected_path_ids
        .iter()
        .any(|p| p == "voie-de-l-automaton"));

    let mut r1 = rec.clone();
    r1.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-automaton".to_string(),
        rank: 1,
    }];
    let sheet_r1 = RulesEngine::compute_sheet(&r1, rules).expect("r1 sheet");

    let mut r2 = r1;
    r2.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-automaton".to_string(),
        rank: 2,
    });
    let sheet_r2 = RulesEngine::compute_sheet(&r2, rules).expect("r2 sheet");
    assert_eq!(sheet_r2.defense, sheet_r1.defense + 1);

    let mut r3 = r2.clone();
    r3.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-automaton".to_string(),
        rank: 3,
    });
    let sheet_r3 = RulesEngine::compute_sheet(&r3, rules).expect("r3 sheet");
    assert!(sheet_r3
        .situational_notes
        .iter()
        .any(|n| n.contains("RD 3") && n.contains("feu")));

    let mut r5 = r3;
    r5.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-automaton".to_string(),
        rank: 5,
    });
    let sheet_r5 = RulesEngine::compute_sheet(&r5, rules).expect("r5 sheet");
    assert_eq!(sheet_r5.path_bonus_stats.FOR, 1);
    assert_eq!(sheet_r5.path_bonus_stats.CON, 1);

    let switched = apply_racial_defaults(&rec, "humain", None, true, rules);
    assert_eq!(switched.sex, "");
}

#[test]
fn creation_max_stats_enforced_in_step3_and_auto_assign_but_not_final_stats() {
    let rules = RulesDatabase::global().expect("rules should load");

    // Fée (Compagnon): FOR racial -2, maxStats FOR = -2 => base FOR must be <= 0.
    let mut fee = base_hero("fee", "guerrier");
    fee.base_stats = StatBlock {
        FOR: 3,
        AGI: 2,
        CON: 1,
        PER: 1,
        INT: 0,
        VOL: -1,
        CHA: -1,
    };
    let step3_fee = validate_wizard_state(&fee, 3, rules);
    assert!(!step3_fee.step_result.valid);

    let auto_fee = auto_assign_characteristic_array(&fee, "polyvalent", rules);
    let step3_auto_fee = validate_wizard_state(&auto_fee, 3, rules);
    assert!(
        step3_auto_fee.step_result.valid,
        "auto-assign should satisfy maxStats: {:?}",
        step3_auto_fee.step_result.reason
    );
    assert!(auto_fee.base_stats.FOR <= 0);

    // Farfadet (Compagnon) & Lutin (Couronne): FOR racial -2, maxStats FOR = -1 => base FOR must be <= 1.
    for people_id in ["farfadet", "lutin-couronne"] {
        let mut lutin = base_hero(people_id, "guerrier");
        lutin.base_stats = StatBlock {
            FOR: 2,
            AGI: 3,
            CON: 1,
            PER: 1,
            INT: 0,
            VOL: -1,
            CHA: -1,
        };
        let invalid = validate_wizard_state(&lutin, 3, rules);
        assert!(
            !invalid.step_result.valid,
            "{people_id} should reject FOR total 0"
        );

        // Post-creation bonuses MUST NOT be capped in compute_sheet.
        lutin.base_stats.FOR = 0;
        lutin.manual_stat_bonuses.add(StatCode::FOR, 3);
        let sheet = RulesEngine::compute_sheet(&lutin, rules).expect("sheet computes");
        assert_eq!(sheet.final_stats.FOR, 1);
    }
}

#[test]
fn upgrade_people_revision_remaps_paths_history_and_kobold_option() {
    let rules = RulesDatabase::global().expect("rules should load");

    // 1. Demi-ogre Couronne -> Compagnon (AGI -2 -> -1, path remapped incl. history).
    let mut demi_ogre = base_hero("demi-ogre-couronne", "guerrier");
    demi_ogre.selected_path_ids = vec!["voie-du-demi-ogre-couronne".to_string()];
    demi_ogre.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-demi-ogre-couronne".to_string(),
        rank: 1,
    }];
    demi_ogre.progression_history.push(LevelProgressionStep {
        level: 2,
        selected_path_ids: vec!["voie-du-demi-ogre-couronne".to_string()],
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-du-demi-ogre-couronne".to_string(),
            rank: 2,
        }],
        ..Default::default()
    });

    // Reject keep_racial_path=true for demi-ogre-couronne.
    let err = RulesEngine::upgrade_people_revision(&mut demi_ogre.clone(), true, rules);
    assert!(err.is_err());

    let upgraded_ogre =
        RulesEngine::upgrade_people_revision(&mut demi_ogre, false, rules).expect("upgrade ok");
    assert_eq!(upgraded_ogre.record.people_id, "demi-ogre");
    assert_eq!(upgraded_ogre.racial_bonus_stats.AGI, -1);
    assert_eq!(
        upgraded_ogre.record.selected_path_ids,
        vec!["voie-du-demi-ogre"]
    );
    assert_eq!(
        upgraded_ogre.record.acquired_abilities[0].path_id,
        "voie-du-demi-ogre"
    );
    assert_eq!(
        upgraded_ogre.record.progression_history[0].selected_path_ids,
        vec!["voie-du-demi-ogre"]
    );

    // 2. Kobold Couronne -> Compagnon: keep_racial_path=true vs false.
    let mut kobold_keep = base_hero("kobold-couronne", "voleur");
    kobold_keep.selected_path_ids = vec!["voie-du-kobold-couronne".to_string()];
    kobold_keep.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-kobold-couronne".to_string(),
        rank: 1,
    }];
    let mut kobold_switch = kobold_keep.clone();

    let kept = RulesEngine::upgrade_people_revision(&mut kobold_keep, true, rules)
        .expect("kobold keep path ok");
    assert_eq!(kept.record.people_id, "kobold");
    assert_eq!(
        kept.record.selected_path_ids,
        vec!["voie-du-kobold-couronne"]
    );

    let switched = RulesEngine::upgrade_people_revision(&mut kobold_switch, false, rules)
        .expect("kobold switch path ok");
    assert_eq!(switched.record.people_id, "kobold");
    assert_eq!(switched.record.selected_path_ids, vec!["voie-du-kobold"]);

    // 3. Lutin Couronne -> Farfadet remaps external_ability_choices keys.
    let mut lutin = base_hero("lutin-couronne", "rodeur");
    lutin.selected_path_ids = vec!["voie-du-lutin-couronne".to_string()];
    lutin.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-lutin-couronne".to_string(),
        rank: 1,
    }];
    lutin.external_ability_choices.insert(
        "voie-du-lutin-couronne_2".to_string(),
        AcquiredAbility {
            path_id: "voie-des-animaux".to_string(),
            rank: 1,
        },
    );
    let upgraded_lutin =
        RulesEngine::upgrade_people_revision(&mut lutin, false, rules).expect("lutin upgrade ok");
    assert_eq!(upgraded_lutin.record.people_id, "farfadet");
    assert!(upgraded_lutin
        .record
        .external_ability_choices
        .contains_key("voie-du-farfadet_2"));
}

#[test]
fn kobold_keeps_default_racial_path_in_wizard_defaults() {
    let rules = RulesDatabase::global().expect("rules should load");
    let rec = apply_racial_defaults(
        &base_hero("humain", "roublard"),
        "kobold",
        None,
        true,
        rules,
    );
    assert!(rec.selected_path_ids.iter().any(|p| p == "voie-du-kobold"));
}

#[test]
fn fixed_sex_constraints_enforced_in_creation_step6_and_upgrade() {
    let rules = RulesDatabase::global().expect("rules should load");

    for (people_id, expected_sex) in [
        ("farfadet", "Masculin"),
        ("lutin-couronne", "Masculin"),
        ("fee", "Féminin"),
        ("fee-couronne", "Féminin"),
        ("automaton", "Asexué"),
    ] {
        let rec = apply_racial_defaults(
            &base_hero("humain", "guerrier"),
            people_id,
            None,
            true,
            rules,
        );
        assert_eq!(rec.sex, expected_sex, "unexpected fixedSex for {people_id}");
    }

    // Switching away from automaton with preserve_empty_choices=false must still clear Asexué.
    let automaton = apply_racial_defaults(
        &base_hero("humain", "guerrier"),
        "automaton",
        None,
        true,
        rules,
    );
    let back_to_human = apply_racial_defaults(&automaton, "humain", None, false, rules);
    assert_eq!(back_to_human.sex, "");

    // Step 6 validation rejects Asexué on humain and mismatched fixedSex on constrained peoples.
    let mut human = back_to_human;
    human.name = "Alric".to_string();
    human.player_name = "Alice".to_string();
    human.age = "25".to_string();
    human.height = "1m75".to_string();
    human.weight = "70 kg".to_string();
    human.sex = "Asexué".to_string();
    let human_step6 = validate_wizard_state(&human, 6, rules);
    assert!(!human_step6.step_result.valid);

    let mut lutin = apply_racial_defaults(&human, "lutin-couronne", None, false, rules);
    lutin.sex = "Féminin".to_string();
    assert!(!validate_wizard_state(&lutin, 6, rules).step_result.valid);

    let mut fee = apply_racial_defaults(&human, "fee-couronne", None, false, rules);
    fee.sex = "Masculin".to_string();
    assert!(!validate_wizard_state(&fee, 6, rules).step_result.valid);

    // upgrade_people_revision normalizes sex to new_people.fixed_sex.
    let mut lutin_upg = lutin;
    lutin_upg.selected_path_ids = vec!["voie-du-lutin-couronne".to_string()];
    lutin_upg.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-lutin-couronne".to_string(),
        rank: 1,
    }];
    let upgraded_lutin =
        RulesEngine::upgrade_people_revision(&mut lutin_upg, false, rules).expect("lutin upgrade");
    assert_eq!(upgraded_lutin.record.sex, "Masculin");

    let mut fee_upg = fee;
    fee_upg.selected_path_ids = vec!["voie-de-la-fee-couronne".to_string()];
    fee_upg.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-fee-couronne".to_string(),
        rank: 1,
    }];
    let upgraded_fee =
        RulesEngine::upgrade_people_revision(&mut fee_upg, false, rules).expect("fee upgrade");
    assert_eq!(upgraded_fee.record.sex, "Féminin");
}
