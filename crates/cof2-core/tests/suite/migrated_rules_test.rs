use cof2_core::engine::creation::{
    apply_racial_defaults, auto_assign_characteristic_array, blank_wizard_character_record,
    default_character_record, detect_characteristic_array_preset, evaluate_point_buy_stats,
    sanitize_wizard_paths, select_profile_with_defaults, toggle_wizard_profile_path,
};
use cof2_core::engine::diversity::{
    format_human_diversity_note, has_human_diversity_rank1, is_human_diversity_valid,
    resolve_human_diversity,
};
use cof2_core::engine::equipment::{
    check_weapon_proficiency, get_allowed_armor_ids, get_allowed_shield_ids,
    get_default_equipment_for_profile, sanitize_character_equipment,
};
use cof2_core::engine::grants::resolve_external_grants;
use cof2_core::engine::progression::{
    calculate_armor_spell_mana_cost, calculate_capability_points, calculate_level_up_hp_gain,
    can_character_adopt_hybrid_path, check_prestige_path_prerequisites,
    get_accessible_path_ids_for_level_up, get_level_up_context,
};
use cof2_core::engine::wizard::{get_max_unlocked_wizard_step, validate_wizard_step};
use cof2_core::models::{
    AcquiredAbility, HumanDiversityChoice, LevelProgressionStep, StartingAgeCategory, StatBlock,
    StatCode,
};
use cof2_core::{validate_and_migrate_record, RulesDatabase, RulesEngine, APP_VERSION};
use serde_json::json;
use std::collections::HashMap;

#[test]
fn test_validation_and_migration_repairs_corrupted_and_legacy_records() {
    let rules = RulesDatabase::load_embedded().unwrap();

    let invalid = validate_and_migrate_record(&json!("not_an_object"), &rules);
    assert!(!invalid.is_valid);
    assert!(!invalid.warnings.is_empty());
    assert_eq!(invalid.character.level, 1);

    let legacy = json!({
        "id": "legacy_1",
        "name": "Borin",
        "peopleId": "nain",
        "profileId": "guerrier",
        "level": 3,
        "baseStats": {
            "FOR": 3, "AGI": 0, "CON": 2, "PER": 1, "INT": 0, "VOL": 1, "CHA": -1
        },
        "pathRankChoices": {
            "__proto__": "evil",
            "valid_key_1": "opt_a"
        }
    });
    let res = validate_and_migrate_record(&legacy, &rules);
    assert!(res.is_valid);
    assert_eq!(res.character.name, "Borin");
    assert_eq!(res.character.level, 3);
    assert!(!res.character.path_rank_choices.contains_key("__proto__"));
    assert_eq!(
        res.character
            .path_rank_choices
            .get("valid_key_1")
            .map(String::as_str),
        Some("opt_a")
    );
}

#[test]
fn test_creation_point_buy_and_array_presets() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let def = default_character_record(&rules);
    assert_eq!(def.level, 1);
    assert_eq!(def.people_id, "humain");
    assert!(!def.weapons.is_empty());

    let blank = blank_wizard_character_record(&rules);
    assert_eq!(blank.creation_completed, Some(false));
    assert!(blank.people_id.is_empty());

    let mut stats = StatBlock::default();
    stats.set(StatCode::FOR, 3); // 4
    stats.set(StatCode::AGI, 2); // 2
    stats.set(StatCode::CON, 1); // 1
    stats.set(StatCode::PER, 1); // 1
    stats.set(StatCode::INT, 0); // 0
    stats.set(StatCode::VOL, 0); // 0
    stats.set(StatCode::CHA, -1); // +1 budget -> total 8, spent 8
    let pb = evaluate_point_buy_stats(&stats);
    assert!(pb.is_valid);
    assert!(pb.is_complete);
    assert_eq!(pb.remaining, 0);

    let mut poly_stats = def.base_stats;
    poly_stats.set(StatCode::VOL, 2); // [2, 2, 2, 1, 1, 0, -1]
    let preset = detect_characteristic_array_preset(&poly_stats, &rules);
    assert_eq!(preset, "polyvalent");

    let elf = apply_racial_defaults(&def, "elfe-haut", None, false, &rules);
    assert_eq!(elf.people_id, "elfe-haut");
    assert_eq!(elf.racial_stat_modifiers.get(StatCode::FOR), -1);
    assert_eq!(elf.racial_stat_modifiers.get(StatCode::INT), 1);
}

#[test]
fn test_human_diversity_resolution_and_validation() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let def = default_character_record(&rules);
    assert!(has_human_diversity_rank1(&def));

    let valid_choice = HumanDiversityChoice {
        origin_id: "montagnard".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: Some(1),
        replacement_trade: Some("Forgeron".to_string()),
        historical_trade_bonus: None,
    };
    assert!(is_human_diversity_valid(Some(&valid_choice)));
    let resolved = resolve_human_diversity(Some(&valid_choice)).unwrap();
    assert_eq!(resolved.effective_domains[1], "Forgeron");
    let note = format_human_diversity_note(Some(&valid_choice)).unwrap();
    assert!(note.contains("Forgeron (gagne-pain)"));
}

#[test]
fn test_equipment_proficiency_defaults_and_sanitization() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mage_armors = get_allowed_armor_ids("magicien", None, Some("humain"), &rules);
    assert!(mage_armors.is_empty());
    let mage_shields = get_allowed_shield_ids("magicien", None, &rules);
    assert!(mage_shields.is_empty());

    let warrior_shields = get_allowed_shield_ids("guerrier", None, &rules);
    assert!(!warrior_shields.is_empty());

    let halfling_greatsword = check_weapon_proficiency(
        "epee-deux-mains",
        "guerrier",
        "halfelin",
        None,
        None,
        &[],
        &rules,
    );
    assert!(!halfling_greatsword.allowed);

    let def_eq = get_default_equipment_for_profile("guerrier", "halfelin", &rules);
    assert!(!def_eq.weapons.is_empty());

    let mut bad_mage = default_character_record(&rules);
    bad_mage.profile_id = "magicien".to_string();
    bad_mage.equipped_armor_id = Some("plaques".to_string());
    let sanitized = sanitize_character_equipment(&bad_mage, &rules);
    assert_ne!(sanitized.equipped_armor_id.as_deref(), Some("plaques"));
}

#[test]
fn test_progression_prestige_hybrid_and_hp_calculations() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut hero = default_character_record(&rules);
    hero.level = 5;

    let cap = calculate_capability_points(&hero, &rules);
    assert_eq!(cap.total_earned, 8);
    assert_eq!(cap.available, 8);

    let ctx = get_level_up_context(&hero, 5, &rules);
    assert!(!ctx.accessible_path_ids.is_empty());
    assert!(ctx.hybrid_eligibility.eligible);

    let prestige = check_prestige_path_prerequisites(
        &hero,
        "voie-de-l-entite",
        5,
        &hero.acquired_abilities,
        &rules,
    );
    assert!(!prestige.eligible);

    let hp_res = calculate_level_up_hp_gain(
        &hero,
        &[AcquiredAbility {
            path_id: hero.selected_path_ids[0].clone(),
            rank: 2,
        }],
        false,
        &rules,
    )
    .unwrap();
    assert!(hp_res.hp_gain >= 1);

    assert!(can_character_adopt_hybrid_path(&hero, None, &rules).eligible);
    assert_eq!(
        calculate_armor_spell_mana_cost(&hero, &hero.selected_path_ids[0], 1, &rules),
        0
    );
}

#[test]
fn test_wizard_validation_and_companions_in_computed_sheet() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let blank = blank_wizard_character_record(&rules);
    assert!(!validate_wizard_step(1, &blank, &rules).valid);
    assert_eq!(get_max_unlocked_wizard_step(&blank, &rules), 1);

    let mut def = default_character_record(&rules);
    def.base_stats.set(StatCode::VOL, 2);
    def.player_name = "Alice".to_string();
    def.languages = vec!["Elfe".to_string()];
    def.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });
    assert_eq!(get_max_unlocked_wizard_step(&def, &rules), 7);

    let _grants = resolve_external_grants(&def, &rules);
    let sheet = RulesEngine::compute_sheet(&def, &rules).unwrap();
    assert_eq!(sheet.record.id, def.id);
}

#[test]
fn test_wizard_coherence_functions() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut blank = blank_wizard_character_record(&rules);
    blank = apply_racial_defaults(&blank, "humain", None, true, &rules);

    // Sélection du profil magicien -> voie raciale non auto-sélectionnée (mage peut choisir voie-du-mage)
    let mut mage = select_profile_with_defaults(&blank, "magicien", &rules);
    assert_eq!(mage.profile_id, "magicien");
    assert!(mage.selected_path_ids.is_empty());

    // Ajout de deux voies de profil + voie-du-mage + rang 2 bonus
    let mage_paths = rules.profiles.get("magicien").unwrap().paths.clone();
    mage = toggle_wizard_profile_path(&mage, &mage_paths[0], &rules);
    mage = toggle_wizard_profile_path(&mage, &mage_paths[1], &rules);
    assert_eq!(mage.selected_path_ids.len(), 2);

    // Toggling a 3rd profile path replaces the 2nd profile path
    mage = toggle_wizard_profile_path(&mage, &mage_paths[2], &rules);
    assert_eq!(
        mage.selected_path_ids,
        vec![mage_paths[0].clone(), mage_paths[2].clone()]
    );

    mage.selected_path_ids.push("voie-du-mage".to_string());
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: mage_paths[0].clone(),
        rank: 2,
    });
    assert!(sanitize_wizard_paths(&mage, &rules)
        .acquired_abilities
        .iter()
        .any(|a| a.rank == 2));

    // Changement vers guerrier : sanitize_wizard_paths doit retirer voie-du-mage et le rang 2
    mage.profile_id = "guerrier".to_string();
    let sanitized = sanitize_wizard_paths(&mage, &rules);
    assert!(!sanitized
        .selected_path_ids
        .contains(&"voie-du-mage".to_string()));
    assert!(!sanitized.acquired_abilities.iter().any(|a| a.rank == 2));

    // Auto-assignation du tableau de caractéristiques selon le profil
    let warrior = select_profile_with_defaults(&blank, "guerrier", &rules);
    let assigned = auto_assign_characteristic_array(&warrior, "polyvalent", &rules);
    assert_eq!(assigned.stat_array_preset.as_deref(), Some("polyvalent"));
    assert_eq!(
        detect_characteristic_array_preset(&assigned.base_stats, &rules),
        "polyvalent"
    );
}

#[test]
fn test_priest_soins_and_corruption_mutual_exclusion() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut blank = blank_wizard_character_record(&rules);
    blank = apply_racial_defaults(&blank, "humain", None, true, &rules);
    let mut priest = select_profile_with_defaults(&blank, "pretre", &rules);

    // 1. Wizard : Soins bloque Corruption (avec 1 puis 2 voies), puis la désélection débloque
    priest = toggle_wizard_profile_path(&priest, "voie-des-soins", &rules);
    assert!(priest
        .selected_path_ids
        .contains(&"voie-des-soins".to_string()));

    let blocked = toggle_wizard_profile_path(&priest, "voie-de-la-corruption", &rules);
    assert!(!blocked
        .selected_path_ids
        .contains(&"voie-de-la-corruption".to_string()));

    priest = toggle_wizard_profile_path(&priest, "voie-de-la-foi", &rules);
    let blocked_with_two = toggle_wizard_profile_path(&priest, "voie-de-la-corruption", &rules);
    assert!(!blocked_with_two
        .selected_path_ids
        .contains(&"voie-de-la-corruption".to_string()));

    // Option Atlas du Prêtre : uniquement Voie de la corruption
    assert_eq!(
        rules.profiles.get("pretre").unwrap().optional_paths,
        vec!["voie-de-la-corruption".to_string()]
    );

    // Désélection de Soins puis sélection de Corruption -> autorisé, puis Soins est bloqué
    priest = toggle_wizard_profile_path(&priest, "voie-des-soins", &rules);
    priest = toggle_wizard_profile_path(&priest, "voie-de-la-corruption", &rules);
    assert!(priest
        .selected_path_ids
        .contains(&"voie-de-la-corruption".to_string()));
    let blocked_soins = toggle_wizard_profile_path(&priest, "voie-des-soins", &rules);
    assert!(!blocked_soins
        .selected_path_ids
        .contains(&"voie-des-soins".to_string()));

    // 2. Validation étape 4 rejette un record corrompu contenant les deux voies
    let mut invalid_priest = priest.clone();
    invalid_priest
        .selected_path_ids
        .push("voie-des-soins".to_string());
    let step4 = validate_wizard_step(4, &invalid_priest, &rules);
    assert!(!step4.valid);

    // 3. Montée de niveau : get_accessible_path_ids_for_level_up masque l'antagoniste
    let accessible_with_corruption = get_accessible_path_ids_for_level_up(&priest, &rules);
    assert!(accessible_with_corruption.contains(&"voie-de-la-corruption".to_string()));
    assert!(!accessible_with_corruption.contains(&"voie-des-soins".to_string()));

    // Si aucune des deux n'est présente, les deux restent accessibles
    let mut neutral_priest = select_profile_with_defaults(&blank, "pretre", &rules);
    neutral_priest = toggle_wizard_profile_path(&neutral_priest, "voie-de-la-foi", &rules);
    neutral_priest = toggle_wizard_profile_path(&neutral_priest, "voie-de-la-priere", &rules);
    let accessible_neutral = get_accessible_path_ids_for_level_up(&neutral_priest, &rules);
    assert!(accessible_neutral.contains(&"voie-des-soins".to_string()));
    assert!(accessible_neutral.contains(&"voie-de-la-corruption".to_string()));

    // 4. apply_level_up rejette l'apprentissage de la voie antagoniste
    let err = RulesEngine::apply_level_up(
        &mut priest,
        LevelProgressionStep {
            level: 2,
            hp_gain: 5,
            abilities_learned: vec![AcquiredAbility {
                path_id: "voie-des-soins".to_string(),
                rank: 1,
            }],
            selected_path_ids: vec![],
            path_rank_choices: HashMap::new(),
            manual_stat_bonuses: HashMap::new(),
            languages_learned: vec![],
            secondary_talents_learned: vec![],
            divine_ability_replaced_path_id: None,
            external_ability_choices: HashMap::new(),
            previous_half_hp_pending: None,
            timestamp: "2026-12-12T00:00:00Z".to_string(),
        },
        &rules,
    );
    assert!(err.is_err());

    // Et rejette l'apprentissage simultané des deux voies sur un prêtre neutre
    let err_both = RulesEngine::apply_level_up(
        &mut neutral_priest,
        LevelProgressionStep {
            level: 2,
            hp_gain: 5,
            abilities_learned: vec![
                AcquiredAbility {
                    path_id: "voie-des-soins".to_string(),
                    rank: 1,
                },
                AcquiredAbility {
                    path_id: "voie-de-la-corruption".to_string(),
                    rank: 1,
                },
            ],
            selected_path_ids: vec![],
            path_rank_choices: HashMap::new(),
            manual_stat_bonuses: HashMap::new(),
            languages_learned: vec![],
            secondary_talents_learned: vec![],
            divine_ability_replaced_path_id: None,
            external_ability_choices: HashMap::new(),
            previous_half_hp_pending: None,
            timestamp: "2026-12-12T00:00:00Z".to_string(),
        },
        &rules,
    );
    assert!(err_both.is_err());
}

#[test]
fn test_deities_database_integrity_and_stylet_no_str_damage() {
    let rules = RulesDatabase::load_embedded().unwrap();
    assert_eq!(rules.deities_order.len(), 52);

    for id in &rules.deities_order {
        let deity = rules.deities.get(id).expect("deity id in order");
        assert!(
            !deity.sacred_weapon_ids.is_empty(),
            "deity {} missing sacred_weapon_ids",
            deity.name
        );
        for wid in &deity.sacred_weapon_ids {
            assert!(
                rules.weapons.contains_key(wid),
                "deity {} references missing weapon {}",
                deity.name,
                wid
            );
        }
        if let Some(ref dp_id) = deity.domain_path_id {
            assert!(
                rules.paths.contains_key(dp_id),
                "deity {} references missing domain path {}",
                deity.name,
                dp_id
            );
        }
        assert!(
            rules.resolve_divine_ability_rank(deity).is_some(),
            "deity {} divine ability does not resolve",
            deity.name
        );
    }

    // Stylet : pas de FOR aux DM
    let mut blank = blank_wizard_character_record(&rules);
    blank = apply_racial_defaults(&blank, "humain", None, true, &rules);
    let mut priest = select_profile_with_defaults(&blank, "pretre", &rules);
    priest = toggle_wizard_profile_path(&priest, "voie-de-la-foi", &rules);
    priest = toggle_wizard_profile_path(&priest, "voie-de-la-priere", &rules);
    priest
        .selected_path_ids
        .push("voie-de-l-humain".to_string());
    priest.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-humain".to_string(),
        rank: 1,
    });
    priest.deity = Some("Khalima".to_string());
    priest.base_stats.set(StatCode::FOR, 3);
    priest
        .weapons
        .push(cof2_core::models::CharacterWeaponInstance {
            id: "w-stylet".to_string(),
            weapon_ref_id: "stylet".to_string(),
            name: "Stylet".to_string(),
            damage: "1d3".to_string(),
            range: "Contact".to_string(),
            category: cof2_core::models::WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            attack_stat_used: None,
            attack_stat_source: None,
            ..cof2_core::models::CharacterWeaponInstance::default()
        });

    let prof = cof2_core::engine::equipment::check_weapon_proficiency(
        "stylet",
        "pretre",
        "humain",
        Some("Khalima"),
        None,
        &priest.acquired_abilities,
        &rules,
    );
    assert!(
        prof.allowed,
        "Khalima priest should be proficient with stylet"
    );

    let sheet = RulesEngine::compute_sheet(&priest, &rules).unwrap();
    let stylet_info = sheet
        .computed_weapons
        .iter()
        .find(|w| w.weapon_id == "w-stylet")
        .expect("computed stylet");
    assert_eq!(stylet_info.dm_bonus, "");
}

#[test]
fn test_priest_specialist_divine_ability_creation_levelup_and_rollback() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut blank = blank_wizard_character_record(&rules);
    blank = apply_racial_defaults(&blank, "humain", None, true, &rules);

    // Cas 1 : Capacité divine de Rang 1 (Méphistère sans Voie de Domaine -> Discrétion R1)
    let mut meph = select_profile_with_defaults(&blank, "pretre", &rules);
    meph = toggle_wizard_profile_path(&meph, "voie-de-la-foi", &rules);
    meph = toggle_wizard_profile_path(&meph, "voie-de-la-priere", &rules);
    meph.selected_path_ids.push("voie-de-l-humain".to_string());
    meph.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-humain".to_string(),
        rank: 1,
    });
    meph.deity = Some("Méphistère".to_string());
    meph.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });

    // Sans voie remplacée désignée, l'étape 4 est invalide
    let missing_rep = validate_wizard_step(4, &meph, &rules);
    assert!(!missing_rep.valid);

    // En remplaçant la voie raciale (interdit), l'étape 4 reste invalide
    meph.divine_ability_replaced_path_id = Some("voie-de-l-humain".to_string());
    assert!(!validate_wizard_step(4, &meph, &rules).valid);

    // En remplaçant une voie de profil, valide + substitution mécanique active (Discrétion R1 = +2 AGI -> non, +0? Vérifions compute_sheet)
    meph.divine_ability_replaced_path_id = Some("voie-de-la-priere".to_string());
    assert!(validate_wizard_step(4, &meph, &rules).valid);
    let sheet_meph = RulesEngine::compute_sheet(&meph, &rules).unwrap();
    assert!(sheet_meph
        .situational_notes
        .iter()
        .any(|n| n.contains("Méphistère") && n.contains("Discrétion")));

    // Cas 2 : Capacité divine de Rang 2 (Arcanna sans Voie de Domaine -> Maîtrise de la magie R2, sort = +1 PM)
    let mut arcanna = select_profile_with_defaults(&blank, "pretre", &rules);
    arcanna = toggle_wizard_profile_path(&arcanna, "voie-de-la-foi", &rules);
    arcanna = toggle_wizard_profile_path(&arcanna, "voie-de-la-priere", &rules);
    arcanna
        .selected_path_ids
        .push("voie-de-l-humain".to_string());
    arcanna.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-humain".to_string(),
        rank: 1,
    });
    arcanna.deity = Some("Arcanna".to_string());
    arcanna.base_stats.set(StatCode::VOL, 2);

    let base_sheet = RulesEngine::compute_sheet(&arcanna, &rules).unwrap();
    let base_pm = base_sheet.max_pm;

    // Au niveau 2, si on apprend un rang 2 de profil sans déclarer divine_ability_replaced_path_id -> rejeté
    let err_no_rep = RulesEngine::apply_level_up(
        &mut arcanna.clone(),
        LevelProgressionStep {
            level: 2,
            hp_gain: 4,
            abilities_learned: vec![AcquiredAbility {
                path_id: "voie-de-la-foi".to_string(),
                rank: 2,
            }],
            selected_path_ids: vec![],
            path_rank_choices: HashMap::new(),
            manual_stat_bonuses: HashMap::new(),
            languages_learned: vec![],
            secondary_talents_learned: vec![],
            divine_ability_replaced_path_id: None,
            external_ability_choices: HashMap::new(),
            previous_half_hp_pending: None,
            timestamp: "2026-12-13T00:00:00Z".to_string(),
        },
        &rules,
    );
    assert!(err_no_rep.is_err());

    // Avec divine_ability_replaced_path_id = voie-de-la-foi : accepté et substitue Maîtrise de la magie (sort => +1 PM vs Paroles divines non-sort)
    let sheet_lvl2 = RulesEngine::apply_level_up(
        &mut arcanna,
        LevelProgressionStep {
            level: 2,
            hp_gain: 4,
            abilities_learned: vec![AcquiredAbility {
                path_id: "voie-de-la-foi".to_string(),
                rank: 2,
            }],
            selected_path_ids: vec![],
            path_rank_choices: HashMap::new(),
            manual_stat_bonuses: HashMap::new(),
            languages_learned: vec![],
            secondary_talents_learned: vec![],
            divine_ability_replaced_path_id: Some("voie-de-la-foi".to_string()),
            external_ability_choices: HashMap::new(),
            previous_half_hp_pending: None,
            timestamp: "2026-12-13T00:00:00Z".to_string(),
        },
        &rules,
    )
    .unwrap();
    assert_eq!(
        arcanna.divine_ability_replaced_path_id.as_deref(),
        Some("voie-de-la-foi")
    );
    // voie-de-la-foi R2 n'est pas un sort, alors que Maîtrise de la magie R2 est un sort => +1 PM
    assert_eq!(sheet_lvl2.max_pm, base_pm + 1);

    // Rollback au niveau 1 réinitialise divine_ability_replaced_path_id
    let rolled_back = RulesEngine::rollback_to_level(&mut arcanna, 1, &rules).unwrap();
    assert_eq!(arcanna.divine_ability_replaced_path_id, None);
    assert_eq!(rolled_back.max_pm, base_pm);
}

#[test]
fn test_priest_sacred_weapon_in_equipment_options() {
    let rules = RulesDatabase::global().unwrap();
    let mut priest =
        select_profile_with_defaults(&blank_wizard_character_record(rules), "pretre", rules);
    priest = apply_racial_defaults(&priest, "humain", None, false, rules);
    priest
        .selected_path_ids
        .push("voie-du-domaine-axender".to_string());
    priest.deity = Some("Axënder".to_string());

    let sheet = RulesEngine::compute_sheet(&priest, rules).unwrap();
    assert!(
        sheet
            .equipment_options
            .allowed_weapons
            .iter()
            .any(|w| w.weapon_id == "epee-longue"),
        "L'arme sacrée d'Axënder (épée longue) doit être présente dans equipment_options.allowed_weapons"
    );
}

#[test]
fn test_level_up_and_rollback_preserve_computed_weapons() {
    let rules = RulesDatabase::global().unwrap();
    let mut hero = default_character_record(rules);
    hero.profile_id = "guerrier".to_string();
    hero.base_stats.set(StatCode::AGI, 4);
    hero.base_stats.set(StatCode::FOR, 1);
    hero.weapons = vec![cof2_core::models::CharacterWeaponInstance {
        id: "w_fouet".to_string(),
        weapon_ref_id: "fouet".to_string(),
        name: "Fouet".to_string(),
        damage: "1d4".to_string(),
        range: "Contact".to_string(),
        category: cof2_core::models::WeaponCategory::Contact,
        bonus_attack: 0,
        bonus_damage: 0,
        requires_two_hands: false,
        attack_stat_used: None,
        attack_stat_source: None,
        ..cof2_core::models::CharacterWeaponInstance::default()
    }];

    let step2 = LevelProgressionStep {
        level: 2,
        hp_gain: 6,
        abilities_learned: vec![],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-12-13T00:00:00Z".to_string(),
    };
    let sheet_lvl2 = RulesEngine::apply_level_up(&mut hero, step2, rules).unwrap();
    assert_eq!(
        sheet_lvl2.record.weapons[0].attack_stat_used,
        Some(StatCode::AGI)
    );
    assert!(sheet_lvl2.record.weapons[0].attack_stat_source.is_some());

    let sheet_rb = RulesEngine::rollback_to_level(&mut hero, 1, rules).unwrap();
    assert_eq!(
        sheet_rb.record.weapons[0].attack_stat_used,
        Some(StatCode::AGI)
    );
    assert!(sheet_rb.record.weapons[0].attack_stat_source.is_some());
}

#[test]
fn test_rollback_restores_half_hp_pending_and_hp_gains() {
    let rules = RulesDatabase::global().unwrap();
    let mut hero = default_character_record(rules);
    hero.level_up_hp_gains = vec![5];
    hero.half_hp_pending = None;

    // Montée niveau 2 : false -> true
    hero.half_hp_pending = Some(true);
    let step2 = LevelProgressionStep {
        level: 2,
        hp_gain: 5,
        abilities_learned: vec![],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: Some(false),
        timestamp: "2026-12-13T00:00:00Z".to_string(),
    };
    RulesEngine::apply_level_up(&mut hero, step2, rules).unwrap();
    assert_eq!(hero.level_up_hp_gains.len(), 2);

    // Montée niveau 3 : true -> false
    hero.half_hp_pending = None;
    let step3 = LevelProgressionStep {
        level: 3,
        hp_gain: 6,
        abilities_learned: vec![],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: Some(true),
        timestamp: "2026-12-13T00:01:00Z".to_string(),
    };
    RulesEngine::apply_level_up(&mut hero, step3, rules).unwrap();
    assert_eq!(hero.level_up_hp_gains.len(), 3);

    // Rollback au niveau 2 -> restaure Some(true) et 2 gains PV
    let rb2 = RulesEngine::rollback_to_level(&mut hero, 2, rules).unwrap();
    assert_eq!(hero.half_hp_pending, Some(true));
    assert_eq!(rb2.record.half_hp_pending, Some(true));
    assert_eq!(hero.level_up_hp_gains, vec![5, 5]);

    // Rollback au niveau 1 -> restaure None et 1 gain PV
    let rb1 = RulesEngine::rollback_to_level(&mut hero, 1, rules).unwrap();
    assert_eq!(hero.half_hp_pending, None);
    assert_eq!(rb1.record.half_hp_pending, None);
    assert_eq!(hero.level_up_hp_gains, vec![5]);
}

#[test]
fn test_global_rules_database_indexes_and_app_version() {
    let rules = RulesDatabase::global().unwrap();
    let embedded = RulesDatabase::load_embedded().unwrap();
    assert_eq!(rules.peoples.len(), embedded.peoples.len());
    assert_eq!(rules.paths.len(), embedded.paths.len());

    assert_eq!(
        rules.find_deity("axender").map(|d| d.id.as_str()),
        Some("axender")
    );
    assert_eq!(
        rules.find_deity("  Axënder  ").map(|d| d.id.as_str()),
        Some("axender")
    );
    assert_eq!(
        rules
            .find_deity("voie-du-domaine-axender")
            .map(|d| d.id.as_str()),
        Some("axender")
    );
    assert_eq!(
        rules.find_deity("Méphistère").map(|d| d.id.as_str()),
        Some("mephistere")
    );

    assert_eq!(
        rules
            .path_owner_profile
            .get("voie-du-bouclier")
            .map(String::as_str),
        Some("guerrier")
    );
    assert_eq!(
        rules
            .path_owner_profile
            .get("voie-de-la-corruption")
            .map(String::as_str),
        Some("pretre")
    );

    assert_eq!(default_character_record(rules).version, APP_VERSION);
    assert_eq!(blank_wizard_character_record(rules).version, APP_VERSION);
}

#[test]
fn test_lightweight_wizard_step6_and_hp_gain_parity() {
    let rules = RulesDatabase::global().unwrap();
    let mut hero = default_character_record(rules);
    hero.base_stats.set(StatCode::INT, 3);
    hero.base_stats.set(StatCode::CON, 2);
    hero.starting_age_category = Some(cof2_core::models::StartingAgeCategory::Venerable);
    hero.age = "75 ans".to_string();
    hero.player_name = "Etienne".to_string();
    // Venerable donne -1 AGI, -1 CON -> CON final = 1
    // Voie du demi-orc R5 (+1 CON) -> CON final = 2
    hero.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-demi-orc".to_string(),
        rank: 5,
    });

    // INT = 3 -> 3 slots de langues bonus non utilisés => étape 6 invalide
    let step6_missing = validate_wizard_step(6, &hero, rules);
    assert!(!step6_missing.valid);
    hero.languages = vec!["Elfique".into(), "Nain".into(), "Orc".into()];
    let step6_ok = validate_wizard_step(6, &hero, rules);
    assert!(step6_ok.valid, "{}", step6_ok.reason.unwrap_or_default());

    let hp_res = calculate_level_up_hp_gain(&hero, &[], false, rules).unwrap();
    let full_sheet = RulesEngine::compute_sheet(&hero, rules).unwrap();
    assert_eq!(hp_res.con_bonus, full_sheet.final_stats.get(StatCode::CON));
}

#[test]
fn test_portrait_migration_and_validation() {
    let rules = RulesDatabase::global().unwrap();
    let base = default_character_record(rules);
    let mut raw = serde_json::to_value(&base).unwrap();

    // Rétro-compatibilité : champ absent -> None sans warning.
    raw.as_object_mut().unwrap().remove("portrait");
    let res_missing = validate_and_migrate_record(&raw, rules);
    assert!(res_missing.is_valid);
    assert!(res_missing.character.portrait.is_none());
    assert!(res_missing.warnings.is_empty());

    // Portrait WebP valide -> conservé.
    let rgba = [180u8, 120, 60, 255].repeat(4 * 6);
    let valid_uri = cof2_core::encode_portrait_rgba_to_data_uri(&rgba, 4, 6).unwrap();
    raw.as_object_mut()
        .unwrap()
        .insert("portrait".to_string(), serde_json::json!(valid_uri));
    let res_valid = validate_and_migrate_record(&raw, rules);
    assert!(res_valid.is_valid);
    assert_eq!(
        res_valid.character.portrait.as_deref(),
        Some(valid_uri.as_str())
    );

    // SVG interdit -> ignoré avec warning.
    raw.as_object_mut().unwrap().insert(
        "portrait".to_string(),
        serde_json::json!("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="),
    );
    let res_svg = validate_and_migrate_record(&raw, rules);
    assert!(!res_svg.is_valid);
    assert!(res_svg.character.portrait.is_none());
    assert!(res_svg
        .warnings
        .iter()
        .any(|w| w.contains("Portrait ignoré")));

    // Payload > 512 Kio -> ignoré avec warning.
    let oversized = format!(
        "{}{}",
        cof2_core::PORTRAIT_DATA_URI_PREFIX,
        "A".repeat(cof2_core::MAX_PORTRAIT_DATA_URI_BYTES)
    );
    raw.as_object_mut()
        .unwrap()
        .insert("portrait".to_string(), serde_json::json!(oversized));
    let res_large = validate_and_migrate_record(&raw, rules);
    assert!(!res_large.is_valid);
    assert!(res_large.character.portrait.is_none());
    assert!(res_large
        .warnings
        .iter()
        .any(|w| w.contains("Portrait ignoré")));
}

#[test]
fn test_sanitize_wizard_paths_preserves_level_2_plus_character() {
    let rules = RulesDatabase::global().unwrap();
    let mut hero = default_character_record(rules);
    hero.people_id = "humain".to_string();
    hero.profile_id = "guerrier".to_string();
    hero.level = 3;
    hero.selected_path_ids = vec![
        "voie-du-bouclier".to_string(),
        "voie-du-combat".to_string(),
        "voie-de-la-resistance".to_string(),
        "voie-de-l-humain".to_string(),
        "voie-du-mage".to_string(),
    ];
    hero.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-du-bouclier".to_string(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-bouclier".to_string(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-du-combat".to_string(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-resistance".to_string(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-mage".to_string(),
            rank: 2,
        },
    ];
    hero.deity = Some("Axënder".to_string());

    let sanitized = sanitize_wizard_paths(&hero, rules);
    assert_eq!(sanitized.selected_path_ids, hero.selected_path_ids);
    assert_eq!(sanitized.acquired_abilities, hero.acquired_abilities);
    assert_eq!(sanitized.deity, hero.deity);
}

#[test]
fn test_validate_normalizes_creation_completed_for_level_2_plus() {
    let rules = RulesDatabase::global().unwrap();
    let base = default_character_record(rules);

    let mut raw_lvl3 = serde_json::to_value(&base).unwrap();
    raw_lvl3
        .as_object_mut()
        .unwrap()
        .insert("level".to_string(), serde_json::json!(3));
    raw_lvl3
        .as_object_mut()
        .unwrap()
        .insert("creationCompleted".to_string(), serde_json::json!(false));
    let res_lvl3 = validate_and_migrate_record(&raw_lvl3, rules);
    assert_eq!(res_lvl3.character.creation_completed, Some(true));
    assert!(res_lvl3
        .warnings
        .iter()
        .any(|w| w.contains("statut de création normalisé")));

    let mut raw_lvl1 = serde_json::to_value(&base).unwrap();
    raw_lvl1
        .as_object_mut()
        .unwrap()
        .insert("level".to_string(), serde_json::json!(1));
    raw_lvl1
        .as_object_mut()
        .unwrap()
        .insert("creationCompleted".to_string(), serde_json::json!(false));
    let res_lvl1 = validate_and_migrate_record(&raw_lvl1, rules);
    assert_eq!(res_lvl1.character.creation_completed, Some(false));
    assert!(!res_lvl1
        .warnings
        .iter()
        .any(|w| w.contains("statut de création normalisé")));
}

#[test]
fn test_step1_allows_empty_racial_choices_and_step3_requires_them() {
    let rules = RulesDatabase::load_embedded().unwrap();

    for (people_id, racial_path) in [
        ("humain", None),
        ("demi-elfe", Some("voie-de-l-humain")),
        ("nain", None),
    ] {
        let mut rec = blank_wizard_character_record(&rules);
        rec = apply_racial_defaults(&rec, people_id, racial_path, true, &rules);
        assert!(rec.racial_stat_choices.is_empty());
        assert!(
            validate_wizard_step(1, &rec, &rules).valid,
            "Étape 1 doit rester valide sans choix raciaux pour {people_id}"
        );

        let mut with_prof = select_profile_with_defaults(&rec, "guerrier", &rules);
        with_prof.stat_array_preset = Some("polyvalent".to_string());
        with_prof.base_stats = StatBlock {
            FOR: 2,
            AGI: 2,
            CON: 2,
            PER: 1,
            INT: 1,
            VOL: 0,
            CHA: -1,
        };
        assert!(
            !validate_wizard_step(3, &with_prof, &rules).valid,
            "Étape 3 doit exiger les choix raciaux pour {people_id}"
        );
    }
}

#[test]
fn test_partial_out_of_order_racial_choice_has_no_implicit_fallback_during_creation() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "demi-elfe", Some("voie-de-l-humain"), true, &rules);
    rec = select_profile_with_defaults(&rec, "guerrier", &rules);
    assert_eq!(rec.creation_completed, Some(false));

    // Only malus FOR chosen (before bonus PER/CHA)
    rec.racial_stat_choices = vec![StatCode::FOR];
    let sheet = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::FOR), -1);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::PER), 0);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::CHA), 0);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::CON), 0);
}

#[test]
fn test_human_lowest_two_validation_across_methods_and_age_invariance() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "humain", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "guerrier", &rules);

    // 1. Polyvalent: FOR +2, AGI +2, CON +2, PER +1, INT +1, VOL 0, CHA -1 -> eligible: VOL, CHA
    rec.stat_array_preset = Some("polyvalent".to_string());
    rec.base_stats = StatBlock {
        FOR: 2,
        AGI: 2,
        CON: 2,
        PER: 1,
        INT: 1,
        VOL: 0,
        CHA: -1,
    };
    rec.racial_stat_choices = vec![StatCode::CHA];
    assert!(validate_wizard_step(3, &rec, &rules).valid);
    rec.racial_stat_choices = vec![StatCode::VOL];
    assert!(validate_wizard_step(3, &rec, &rules).valid);
    rec.racial_stat_choices = vec![StatCode::PER];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);
    rec.racial_stat_choices = vec![StatCode::FOR];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);

    // Variable starting age ("Vénérable" = -1 AGI, -1 CON) must NOT affect eligibility!
    rec.starting_age_category = Some(StartingAgeCategory::Venerable);
    rec.racial_stat_choices = vec![StatCode::AGI];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);
    rec.racial_stat_choices = vec![StatCode::CON];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);
    rec.racial_stat_choices = vec![StatCode::VOL];
    assert!(validate_wizard_step(3, &rec, &rules).valid);
    let sheet_venerable = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_venerable.age_bonus_stats.get(StatCode::AGI), -1);
    assert_eq!(sheet_venerable.age_bonus_stats.get(StatCode::CON), -1);
    assert_eq!(sheet_venerable.racial_bonus_stats.get(StatCode::VOL), 1);
    assert_eq!(sheet_venerable.final_stats.get(StatCode::VOL), 1);
    assert_eq!(sheet_venerable.final_stats.get(StatCode::AGI), 1); // base +2 + age -1
    rec.starting_age_category = None;

    // 2. Expert: eligible are -1 and both 0s (INT, VOL, CHA)
    rec.stat_array_preset = Some("expert".to_string());
    rec.base_stats = StatBlock {
        FOR: 3,
        AGI: 2,
        CON: 1,
        PER: 1,
        INT: 0,
        VOL: 0,
        CHA: -1,
    };
    for ok in [StatCode::INT, StatCode::VOL, StatCode::CHA] {
        rec.racial_stat_choices = vec![ok];
        assert!(validate_wizard_step(3, &rec, &rules).valid);
    }
    rec.racial_stat_choices = vec![StatCode::CON];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);

    // 3. Spécialiste: eligible are both -1s (VOL, CHA)
    rec.stat_array_preset = Some("specialiste".to_string());
    rec.base_stats = StatBlock {
        FOR: 4,
        AGI: 2,
        CON: 1,
        PER: 0,
        INT: 0,
        VOL: -1,
        CHA: -1,
    };
    for ok in [StatCode::VOL, StatCode::CHA] {
        rec.racial_stat_choices = vec![ok];
        assert!(validate_wizard_step(3, &rec, &rules).valid);
    }
    rec.racial_stat_choices = vec![StatCode::PER];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);

    // 4. Point-buy (achat): [3, 2, 1, 0, 0, 0, 0] -> eligible are all four 0s
    rec.stat_array_preset = Some("achat".to_string());
    rec.base_stats = StatBlock {
        FOR: 3,
        AGI: 2,
        CON: 1,
        PER: 0,
        INT: 0,
        VOL: 0,
        CHA: 0,
    };
    for ok in [StatCode::PER, StatCode::INT, StatCode::VOL, StatCode::CHA] {
        rec.racial_stat_choices = vec![ok];
        assert!(validate_wizard_step(3, &rec, &rules).valid);
    }
    rec.racial_stat_choices = vec![StatCode::CON];
    assert!(!validate_wizard_step(3, &rec, &rules).valid);
}

#[test]
fn test_auto_assign_selects_profile_coherent_racial_choices() {
    let rules = RulesDatabase::load_embedded().unwrap();

    for (people_id, racial_path, profile_id, preset_id) in [
        ("humain", None, "guerrier", "polyvalent"),
        ("demi-elfe", Some("voie-de-l-humain"), "barde", "expert"),
        ("nain", None, "guerrier", "specialiste"),
        ("humain", None, "magicien", "achat"),
    ] {
        let mut rec = blank_wizard_character_record(&rules);
        rec = apply_racial_defaults(&rec, people_id, racial_path, true, &rules);
        rec = select_profile_with_defaults(&rec, profile_id, &rules);
        let assigned = auto_assign_characteristic_array(&rec, preset_id, &rules);
        assert!(
            !assigned.racial_stat_choices.is_empty(),
            "auto_assign doit remplir les choix raciaux pour {people_id}/{profile_id}"
        );
        let step3 = validate_wizard_step(3, &assigned, &rules);
        assert!(
            step3.valid,
            "Étape 3 devrait être valide après auto_assign pour {people_id}/{profile_id}/{preset_id} : {:?}",
            step3.reason
        );
    }
}

#[test]
fn test_select_profile_on_default_human_keeps_human_path_and_drops_arquebusier() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let default_char = default_character_record(&rules);
    assert_eq!(default_char.people_id, "humain");
    assert_eq!(default_char.profile_id, "arquebusier");
    assert!(default_char
        .selected_path_ids
        .contains(&"voie-de-l-artilleur".to_string()));

    let updated = select_profile_with_defaults(&default_char, "guerrier", &rules);
    assert!(updated
        .selected_path_ids
        .contains(&"voie-de-l-humain".to_string()));
    assert!(!updated
        .selected_path_ids
        .contains(&"voie-de-l-artilleur".to_string()));
    assert!(!updated
        .selected_path_ids
        .contains(&"voie-des-explosifs".to_string()));
    assert!(updated
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == "voie-de-l-humain" && a.rank == 1));
    assert!(!updated
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == "voie-de-l-artilleur"));
}

#[test]
fn test_wizard_switch_profile_from_arquebusier_to_guerrier_allows_step4_human_diversity() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "humain", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "arquebusier", &rules);
    rec = toggle_wizard_profile_path(&rec, "voie-de-l-artilleur", &rules);

    rec = select_profile_with_defaults(&rec, "guerrier", &rules);
    assert!(rec
        .selected_path_ids
        .contains(&"voie-de-l-humain".to_string()));
    assert!(!rec
        .selected_path_ids
        .contains(&"voie-de-l-artilleur".to_string()));

    rec = toggle_wizard_profile_path(&rec, "voie-du-combat", &rules);
    rec = toggle_wizard_profile_path(&rec, "voie-du-bouclier", &rules);
    rec.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });

    let step4 = validate_wizard_step(4, &rec, &rules);
    assert!(
        step4.valid,
        "Étape 4 devrait être valide après bascule arquebusier -> guerrier : {:?}",
        step4.reason
    );
}

#[test]
fn test_demi_elfe_switch_profile_preserves_heritage_and_drops_old_profile_path() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "demi-elfe", Some("voie-de-l-elfe-haut"), true, &rules);
    rec = select_profile_with_defaults(&rec, "arquebusier", &rules);
    rec = toggle_wizard_profile_path(&rec, "voie-de-l-artilleur", &rules);

    rec = select_profile_with_defaults(&rec, "guerrier", &rules);
    assert!(rec
        .selected_path_ids
        .contains(&"voie-de-l-elfe-haut".to_string()));
    assert!(!rec
        .selected_path_ids
        .contains(&"voie-de-l-artilleur".to_string()));
}

#[test]
fn test_corrupted_stale_profile_path_rejected_and_sanitized() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "humain", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "guerrier", &rules);
    rec.selected_path_ids = vec![
        "voie-de-l-artilleur".to_string(),
        "voie-du-combat".to_string(),
        "voie-du-bouclier".to_string(),
    ];
    rec.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-l-artilleur".to_string(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-combat".to_string(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-bouclier".to_string(),
            rank: 1,
        },
    ];
    rec.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });

    assert!(
        !validate_wizard_step(4, &rec, &rules).valid,
        "Une ancienne voie de profil ne doit pas satisfaire la 3e voie"
    );

    let sanitized = sanitize_wizard_paths(&rec, &rules);
    assert!(!sanitized
        .selected_path_ids
        .contains(&"voie-de-l-artilleur".to_string()));
    assert!(sanitized
        .selected_path_ids
        .contains(&"voie-de-l-humain".to_string()));
    assert!(sanitized
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == "voie-de-l-humain" && a.rank == 1));
    assert!(
        validate_wizard_step(4, &sanitized, &rules).valid,
        "Après nettoyage, l'étape 4 doit être valide"
    );
}

#[test]
fn test_mage_with_voie_du_mage_switching_to_guerrier_restores_human_path() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "humain", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "magicien", &rules);
    rec.selected_path_ids.push("voie-du-mage".to_string());
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".to_string(),
        rank: 1,
    });

    let switched = select_profile_with_defaults(&rec, "guerrier", &rules);
    assert!(!switched
        .selected_path_ids
        .contains(&"voie-du-mage".to_string()));
    assert!(switched
        .selected_path_ids
        .contains(&"voie-de-l-humain".to_string()));
    assert!(switched
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == "voie-de-l-humain" && a.rank == 1));
}

#[test]
fn test_migrate_legacy_stat_array_preset_detection() {
    let rules = RulesDatabase::load_embedded().unwrap();

    let eirene_polyvalent = json!({
        "id": "eirene_legacy",
        "version": "1.0.0",
        "peopleId": "satyre",
        "profileId": "barde",
        "level": 1,
        "baseStats": {
            "FOR": -1,
            "AGI": 2,
            "CON": 0,
            "PER": 1,
            "INT": 2,
            "VOL": 1,
            "CHA": 2
        }
    });
    let res = validate_and_migrate_record(&eirene_polyvalent, &rules);
    assert_eq!(
        res.character.stat_array_preset.as_deref(),
        Some("polyvalent")
    );

    let expert_legacy = json!({
        "baseStats": { "FOR": 3, "AGI": 2, "CON": 1, "PER": 1, "INT": 0, "VOL": 0, "CHA": -1 }
    });
    assert_eq!(
        validate_and_migrate_record(&expert_legacy, &rules)
            .character
            .stat_array_preset
            .as_deref(),
        Some("expert")
    );

    let specialiste_legacy = json!({
        "baseStats": { "FOR": 4, "AGI": 2, "CON": 1, "PER": 0, "INT": 0, "VOL": -1, "CHA": -1 }
    });
    assert_eq!(
        validate_and_migrate_record(&specialiste_legacy, &rules)
            .character
            .stat_array_preset
            .as_deref(),
        Some("specialiste")
    );

    let point_buy_legacy = json!({
        "baseStats": { "FOR": 3, "AGI": 2, "CON": 2, "PER": 0, "INT": 0, "VOL": 0, "CHA": -1 }
    });
    assert_eq!(
        validate_and_migrate_record(&point_buy_legacy, &rules)
            .character
            .stat_array_preset
            .as_deref(),
        Some("achat")
    );

    let libre_legacy = json!({
        "statArrayPreset": "libre",
        "baseStats": { "FOR": 0, "AGI": 0, "CON": 0, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0 }
    });
    assert_eq!(
        validate_and_migrate_record(&libre_legacy, &rules)
            .character
            .stat_array_preset
            .as_deref(),
        Some("achat")
    );

    let zero_without_preset = json!({
        "baseStats": { "FOR": 0, "AGI": 0, "CON": 0, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0 }
    });
    assert_eq!(
        validate_and_migrate_record(&zero_without_preset, &rules)
            .character
            .stat_array_preset,
        None
    );

    let zero_with_explicit_preset = json!({
        "statArrayPreset": "polyvalent",
        "baseStats": { "FOR": 0, "AGI": 0, "CON": 0, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0 }
    });
    assert_eq!(
        validate_and_migrate_record(&zero_with_explicit_preset, &rules)
            .character
            .stat_array_preset
            .as_deref(),
        Some("polyvalent")
    );
}

#[test]
fn test_validate_step_3_fallback_for_missing_stat_array_preset() {
    let rules = RulesDatabase::load_embedded().unwrap();

    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "satyre", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "barde", &rules);
    rec.stat_array_preset = None;
    rec.base_stats = StatBlock {
        FOR: -1,
        AGI: 2,
        CON: 0,
        PER: 1,
        INT: 2,
        VOL: 1,
        CHA: 2,
    };
    rec.racial_stat_choices = vec![StatCode::CHA, StatCode::INT];
    assert!(
        validate_wizard_step(3, &rec, &rules).valid,
        "Étape 3 doit détecter la série polyvalent lorsque stat_array_preset est absent"
    );

    let mut blank = blank_wizard_character_record(&rules);
    blank.stat_array_preset = None;
    blank.base_stats = StatBlock::default();
    assert!(!validate_wizard_step(3, &blank, &rules).valid);

    blank.stat_array_preset = Some(String::new());
    assert!(!validate_wizard_step(3, &blank, &rules).valid);
}

#[test]
fn test_migrate_legacy_racial_choices_and_languages_string() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Full legacy Eiréné v1.0.0 fixture
    let eirene_legacy = json!({
        "id": "char_1793542400538_y1k4s",
        "version": "1.0.0",
        "name": "Eiréné",
        "peopleId": "satyre",
        "profileId": "barde",
        "level": 1,
        "languages": "Commun, Sylvain",
        "baseStats": {
            "FOR": -1,
            "AGI": 2,
            "CON": 0,
            "PER": 1,
            "INT": 2,
            "VOL": 1,
            "CHA": 2
        },
        "selectedRacialBonus": "CHA",
        "selectedRacialMalus": "INT",
        "selectedRacialBonuses": ["CHA"],
        "selectedRacialMaluses": ["INT"],
        "selectedPathIds": ["voie-de-l-escrime", "voie-du-vagabond", "voie-du-satyre"],
        "acquiredAbilities": [
            { "pathId": "voie-de-l-escrime", "rank": 1 },
            { "pathId": "voie-du-satyre", "rank": 1 },
            { "pathId": "voie-du-vagabond", "rank": 1 }
        ]
    });
    let res = validate_and_migrate_record(&eirene_legacy, &rules);
    assert_eq!(
        res.character.stat_array_preset.as_deref(),
        Some("polyvalent")
    );
    assert_eq!(
        res.character.racial_stat_choices,
        vec![StatCode::CHA, StatCode::INT]
    );
    assert_eq!(res.character.racial_stat_modifiers.CHA, 1);
    assert_eq!(res.character.racial_stat_modifiers.INT, -1);
    assert!(res.character.languages.is_empty());

    let sheet = RulesEngine::compute_sheet(&res.character, &rules).unwrap();
    assert_eq!(sheet.final_stats.CHA, 3);
    assert_eq!(sheet.final_stats.INT, 1);
    assert_eq!(
        sheet.languages_info.automatic_languages,
        vec!["Commun", "Sylvestre"]
    );
    assert_eq!(sheet.languages_info.used_bonus_slots, 0);
    assert_eq!(sheet.languages_info.bonus_language_slots, 1);
    assert!(validate_wizard_step(3, &res.character, &rules).valid);
    assert!(validate_wizard_step(4, &res.character, &rules).valid);

    // 2. Satyre with extra bonus language and duplicate
    let satyre_extra_lang = json!({
        "peopleId": "satyre",
        "languages": "Commun, Sylvain, Draconique, draconique"
    });
    assert_eq!(
        validate_and_migrate_record(&satyre_extra_lang, &rules)
            .character
            .languages,
        vec!["Draconique"]
    );

    // 3. Human (defaultLanguages: "Commun") with Sylvain bonus language and singular bonus
    let human_legacy = json!({
        "peopleId": "humain",
        "languages": "Commun, Sylvain",
        "selectedRacialBonus": "FOR"
    });
    let human_res = validate_and_migrate_record(&human_legacy, &rules);
    assert_eq!(human_res.character.languages, vec!["Sylvestre"]);
    assert_eq!(human_res.character.racial_stat_choices, vec![StatCode::FOR]);

    // 4. Malus-only people (ame-forgee)
    let ame_forgee_legacy = json!({
        "peopleId": "ame-forgee",
        "selectedRacialMalus": "INT"
    });
    let ame_res = validate_and_migrate_record(&ame_forgee_legacy, &rules);
    assert_eq!(ame_res.character.racial_stat_choices, vec![StatCode::INT]);
    assert_eq!(ame_res.character.racial_stat_modifiers.INT, -1);

    // 5. Modern arrays preserved unchanged
    let modern = json!({
        "peopleId": "satyre",
        "languages": ["Runique", "Draconique"],
        "racialStatChoices": ["PER", "VOL"]
    });
    let modern_res = validate_and_migrate_record(&modern, &rules);
    assert_eq!(
        modern_res.character.languages,
        vec!["Runique", "Draconique"]
    );
    assert_eq!(
        modern_res.character.racial_stat_choices,
        vec![StatCode::PER, StatCode::VOL]
    );
}

#[test]
fn test_nephilim_rank1_photosensible_diversity_classic_replaced_and_historical() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Classic Nephilim (guerrier + 2 profile paths)
    let mut rec = blank_wizard_character_record(&rules);
    rec = apply_racial_defaults(&rec, "nephilim", None, true, &rules);
    rec = select_profile_with_defaults(&rec, "guerrier", &rules);
    rec = toggle_wizard_profile_path(&rec, "voie-du-combat", &rules);
    rec = toggle_wizard_profile_path(&rec, "voie-du-bouclier", &rules);

    assert!(has_human_diversity_rank1(&rec));
    let missing_step4 = validate_wizard_step(4, &rec, &rules);
    assert!(!missing_step4.valid);
    assert!(
        missing_step4
            .reason
            .as_deref()
            .is_some_and(|r| r.contains("Photosensible")),
        "Attendu 'Photosensible' dans le message : {:?}",
        missing_step4.reason
    );

    rec.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: Some(1),
        replacement_trade: Some("Forgeron".to_string()),
        historical_trade_bonus: None,
    });
    let valid_step4 = validate_wizard_step(4, &rec, &rules);
    assert!(
        valid_step4.valid,
        "Étape 4 Nephilim devrait être valide : {:?}",
        valid_step4.reason
    );
    let sheet = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert!(sheet.resolved_human_diversity.is_some());
    assert!(
        sheet.situational_notes.contains(
            &"Photosensible (Citadin) : +3 aux tests de Commerce et Forgeron (gagne-pain)"
                .to_string()
        ),
        "Notes inattendues : {:?}",
        sheet.situational_notes
    );

    // 2. Nephilim Mage replacing voie-du-nephilim with voie-du-mage retains Photosensible diversity
    let mut mage = blank_wizard_character_record(&rules);
    mage = apply_racial_defaults(&mage, "nephilim", None, true, &rules);
    mage = select_profile_with_defaults(&mage, "magicien", &rules);
    mage.selected_path_ids.retain(|id| id != "voie-du-nephilim");
    mage.acquired_abilities
        .retain(|a| a.path_id != "voie-du-nephilim");
    mage.selected_path_ids.push("voie-du-mage".to_string());
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".to_string(),
        rank: 1,
    });
    mage.human_diversity = Some(HumanDiversityChoice {
        origin_id: "nomade".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });
    assert!(has_human_diversity_rank1(&mage));
    let mage_sheet = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert!(mage_sheet.resolved_human_diversity.is_some());

    // 3. Nephilim in Atlas Historical mode (+5 profession / hobby)
    let mut hist = blank_wizard_character_record(&rules);
    hist.use_historical_paths = Some(true);
    hist = apply_racial_defaults(&hist, "nephilim", None, true, &rules);
    hist = select_profile_with_defaults(&hist, "guerrier", &rules);
    hist = toggle_wizard_profile_path(&hist, "voie-du-bouclier", &rules);
    hist.selected_path_ids
        .push(cof2_core::engine::paths::PATH_VOIE_DES_CAMPAGNES.to_string());
    hist.acquired_abilities.push(AcquiredAbility {
        path_id: cof2_core::engine::paths::PATH_VOIE_DES_CAMPAGNES.to_string(),
        rank: 1,
    });
    hist.selected_path_ids
        .push(cof2_core::engine::paths::PATH_VOIE_DE_L_EXPERT.to_string());
    hist.acquired_abilities.push(AcquiredAbility {
        path_id: cof2_core::engine::paths::PATH_VOIE_DE_L_EXPERT.to_string(),
        rank: 1,
    });
    hist.expert_profession = Some("Astronome".to_string());
    hist.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });
    assert!(!validate_wizard_step(4, &hist, &rules).valid);

    hist.human_diversity = Some(HumanDiversityChoice {
        origin_id: "historical".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: Some("Astronomie".to_string()),
    });
    let hist_step4 = validate_wizard_step(4, &hist, &rules);
    assert!(
        hist_step4.valid,
        "Étape 4 Historique Nephilim devrait être valide : {:?}",
        hist_step4.reason
    );
    let hist_sheet = RulesEngine::compute_sheet(&hist, &rules).unwrap();
    assert!(
        hist_sheet.situational_notes.contains(
            &"Photosensible (Historique) : +5 aux tests de Astronomie (remplace le bonus d'origine)"
                .to_string()
        ),
        "Notes Historique inattendues : {:?}",
        hist_sheet.situational_notes
    );

    // 4. Switching from nephilim to nain clears human_diversity
    let switched = apply_racial_defaults(&rec, "nain", None, true, &rules);
    assert!(switched.human_diversity.is_none());
}
