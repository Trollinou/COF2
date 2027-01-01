use cof2_core::engine::age::{allowed_age_range, parse_character_age};
use cof2_core::engine::creation::{
    apply_racial_defaults, sanitize_wizard_paths, select_profile_with_defaults,
};
use cof2_core::engine::progression::get_rank_level_requirement;
use cof2_core::engine::wizard::validate_wizard_step;
use cof2_core::{
    AcquiredAbility, CharacterRecord, CharacterWeaponInstance, Coins, EnergyType,
    HumanDiversityChoice, LevelProgressionStep, LiteracyStatus, ProfileFamily, RuleError,
    RulesDatabase, RulesEngine, StartingAgeCategory, StatBlock, StatCode, VeryYoungBonus,
    WeaponCategory,
};
use std::collections::HashMap;

fn create_test_record(profile_id: &str, people_id: &str, level: u8) -> CharacterRecord {
    let mut base_stats = StatBlock::default();
    base_stats.set(StatCode::FOR, 3);
    base_stats.set(StatCode::AGI, 2);
    base_stats.set(StatCode::CON, 2);
    base_stats.set(StatCode::PER, 1);
    base_stats.set(StatCode::INT, 0);
    base_stats.set(StatCode::VOL, 0);
    base_stats.set(StatCode::CHA, -1);

    CharacterRecord {
        id: "char-test-1".into(),
        editor: cof2_core::APP_EDITOR.into(),
        version: "0.8.5".into(),
        updated_at: "2026-11-11T12:00:00Z".into(),
        creation_completed: Some(true),
        name: "Valeros".into(),
        player_name: "Joueur".into(),
        portrait: None,
        sex: "Masculin".into(),
        age: "25".into(),
        starting_age_category: None,
        very_young_bonus: None,
        height: "1m80".into(),
        weight: "80kg".into(),
        physical_traits: "Balafré".into(),
        languages: vec![],
        secondary_talents: vec![],
        background: "Soldat".into(),
        ideal: "Bravoure".into(),
        flaw: "Téméraire".into(),
        notes: "".into(),
        deity: None,
        divine_ability_replaced_path_id: None,
        use_historical_paths: None,
        wild_elf_alias: None,
        expert_profession: None,
        expert_special_talent: None,
        people_id: people_id.into(),
        profile_id: profile_id.into(),
        profile_family: None,
        is_hybrid: None,
        secondary_profile_id: None,
        level,
        base_stats,
        stat_array_preset: None,
        racial_stat_choices: vec![],
        racial_stat_modifiers: StatBlock::default(),
        manual_stat_bonuses: StatBlock::default(),
        selected_path_ids: vec!["voie-du-bouclier".into()],
        acquired_abilities: vec![AcquiredAbility {
            path_id: "voie-du-bouclier".into(),
            rank: 1,
        }],
        path_rank_choices: HashMap::new(),
        external_ability_choices: HashMap::new(),
        human_diversity: None,
        progression_history: vec![],
        current_hp: 14,
        max_hp_bonus: 0,
        level_up_hp_gains: vec![12],
        half_hp_pending: None,
        current_dr: 4,
        current_pc: 1,
        current_pm: 0,
        equipped_armor_id: None,
        equipped_shield_id: None,
        equipped_armor_custom: None,
        equipped_shield_custom: None,
        armor_customizations: HashMap::new(),
        weapons: vec![],
        inventory: vec![],
        magic_items: vec![],
        magic_rules: None,
        coins: Coins {
            pa: 10,
            pc: 5,
            po: 2,
            pp: 0,
        },
    }
}

#[test]
fn test_embedded_rules_database_loads_successfully() {
    let rules = RulesDatabase::load_embedded()
        .expect("Les règles JSON embarquées doivent se charger sans erreur");
    assert!(
        !rules.peoples.is_empty(),
        "La table des peuples ne doit pas être vide"
    );
    assert!(
        !rules.profiles.is_empty(),
        "La table des profils ne doit pas être vide"
    );
    assert!(
        !rules.armors.is_empty(),
        "La table des équipements/armures ne doit pas être vide"
    );
}

#[test]
fn test_warrior_level_1_computations() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let record = create_test_record("guerrier", "humain", 1);

    let sheet = RulesEngine::compute_sheet(&record, &rules).expect("Calcul valide");

    // Formules officielles COF2 Guerrier (Combattants, hpPerLevel = 6, CON = 2)
    // PV = 12 (base hp gain) + 1 * 2 (CON) = 14
    assert_eq!(sheet.max_hp, 14);
    // Défense sans armure = 10 + 2 AGI = 12
    assert_eq!(sheet.defense, 12);
    // Initiative = 10 + 1 PER = 11
    assert_eq!(sheet.initiative, 11);
    // Attaque au contact = 1 BAB + 3 FOR = 4
    assert_eq!(sheet.attacks.contact, 4);
    // Attaque à distance = 1 BAB + 2 AGI = 3
    assert_eq!(sheet.attacks.distance, 3);
    // DR = 2 + 2 CON = 4
    assert_eq!(sheet.max_dr, 4);
    // PC = 2 - 1 CHA = 1 (Famille Combattants = 0 bonus PC)
    assert_eq!(sheet.max_pc, 1);
}

#[test]
fn test_level_up_progression_history_and_rollback() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut record = create_test_record("guerrier", "humain", 1);

    assert_eq!(record.level, 1);
    assert_eq!(record.acquired_abilities.len(), 1);

    // 1. Montée au niveau 2 : apprentissage de la capacité rang 2
    let step_lvl2 = LevelProgressionStep {
        level: 2,
        hp_gain: 6,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-du-bouclier".into(),
            rank: 2,
        }],
        selected_path_ids: vec!["voie-du-bouclier".into()],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-11-11T13:00:00Z".into(),
    };

    let sheet_lvl2 = RulesEngine::apply_level_up(&mut record, step_lvl2, &rules)
        .expect("Montée au niveau 2 réussie");

    assert_eq!(record.level, 2);
    assert_eq!(sheet_lvl2.record.level, 2);
    assert_eq!(record.progression_history.len(), 1);
    assert_eq!(record.acquired_abilities.len(), 2);
    // PV Niv 2 = (12 + 6) + (2 * 2 CON) = 22
    assert_eq!(sheet_lvl2.max_hp, 22);
    assert_eq!(record.current_hp, 22);

    // 2. Montée au niveau 3 : apprentissage de la capacité rang 3
    let step_lvl3 = LevelProgressionStep {
        level: 3,
        hp_gain: 7,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-du-bouclier".into(),
            rank: 3,
        }],
        selected_path_ids: vec!["voie-du-bouclier".into()],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-11-11T13:05:00Z".into(),
    };

    let sheet_lvl3 = RulesEngine::apply_level_up(&mut record, step_lvl3, &rules)
        .expect("Montée au niveau 3 réussie");

    assert_eq!(record.level, 3);
    assert_eq!(record.progression_history.len(), 2);
    assert_eq!(record.acquired_abilities.len(), 3);
    // PV Niv 3 = (12 + 6 + 7) + (3 * 2 CON) = 31
    assert_eq!(sheet_lvl3.max_hp, 31);

    // 3. Rollback vers le niveau 2 : annule le niveau 3
    let sheet_rollback = RulesEngine::rollback_to_level(&mut record, 2, &rules)
        .expect("Rollback au niveau 2 réussi");

    assert_eq!(record.level, 2);
    assert_eq!(record.progression_history.len(), 1);
    assert_eq!(record.acquired_abilities.len(), 2);
    assert_eq!(sheet_rollback.max_hp, 22);
    assert!(
        !record.acquired_abilities.iter().any(|a| a.rank == 3),
        "Le rang 3 appris au niveau 3 doit avoir été retiré"
    );

    // 4. Rollback vers le niveau 1 : annule le niveau 2
    let sheet_lvl1_restored = RulesEngine::rollback_to_level(&mut record, 1, &rules)
        .expect("Rollback au niveau 1 réussi");

    assert_eq!(record.level, 1);
    assert_eq!(record.progression_history.len(), 0);
    assert_eq!(record.acquired_abilities.len(), 1);
    assert_eq!(sheet_lvl1_restored.max_hp, 14);
}

#[test]
fn test_unitary_stat_decomposition_and_reconstruction() {
    let rules = RulesDatabase::load_embedded().unwrap();
    // Minotaure: fixed racial stats { FOR: +2, VOL: +1, INT: -2, CHA: -2 }
    let mut record = create_test_record("guerrier", "minotaure", 1);
    // Voie du demi-orc rang 5 ("Colosse"): +1 FOR, +1 CON
    record.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-demi-orc".into(),
        rank: 5,
    });
    // Bonus/malus manuel: +1 AGI, -1 CON
    record.manual_stat_bonuses.set(StatCode::AGI, 1);
    record.manual_stat_bonuses.set(StatCode::CON, -1);

    let sheet = RulesEngine::compute_sheet(&record, &rules).expect("Calcul valide");

    // Base stats
    assert_eq!(sheet.base_stats.get(StatCode::FOR), 3);
    assert_eq!(sheet.base_stats.get(StatCode::AGI), 2);
    assert_eq!(sheet.base_stats.get(StatCode::CON), 2);
    assert_eq!(sheet.base_stats.get(StatCode::INT), 0);

    // Racial bonus stats
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::FOR), 2);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::INT), -2);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::VOL), 1);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::CHA), -2);
    assert_eq!(sheet.racial_bonus_stats.get(StatCode::AGI), 0);

    // Path bonus stats
    assert_eq!(sheet.path_bonus_stats.get(StatCode::FOR), 1);
    assert_eq!(sheet.path_bonus_stats.get(StatCode::CON), 1);
    assert_eq!(sheet.path_bonus_stats.get(StatCode::AGI), 0);

    // Manual bonus stats
    assert_eq!(sheet.manual_bonus_stats.get(StatCode::AGI), 1);
    assert_eq!(sheet.manual_bonus_stats.get(StatCode::CON), -1);
    assert_eq!(sheet.manual_bonus_stats.get(StatCode::FOR), 0);

    // Other bonus stats = path + manual
    assert_eq!(sheet.other_bonus_stats.get(StatCode::FOR), 1);
    assert_eq!(sheet.other_bonus_stats.get(StatCode::AGI), 1);
    assert_eq!(sheet.other_bonus_stats.get(StatCode::CON), 0);

    // Reconstruction invariant for all 7 stats: final = base + racial + other
    for stat in [
        StatCode::FOR,
        StatCode::AGI,
        StatCode::CON,
        StatCode::PER,
        StatCode::INT,
        StatCode::VOL,
        StatCode::CHA,
    ] {
        let base = sheet.base_stats.get(stat);
        let racial = sheet.racial_bonus_stats.get(stat);
        let other = sheet.other_bonus_stats.get(stat);
        let final_val = sheet.final_stats.get(stat);
        assert_eq!(final_val, base + racial + other);
    }

    assert_eq!(sheet.final_stats.get(StatCode::FOR), 6);
    assert_eq!(sheet.final_stats.get(StatCode::AGI), 3);
    assert_eq!(sheet.final_stats.get(StatCode::CON), 2);
    assert_eq!(sheet.final_stats.get(StatCode::INT), -2);
}

#[test]
fn test_languages_rules_int_paths_and_rollback() {
    use cof2_core::models::LiteracyStatus;

    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Farfadet (Commun, Sylvestre) avec INT -2 : ne parle que Sylvestre, illettré, 0 bonus
    let mut record = create_test_record("guerrier", "farfadet", 1);
    record.base_stats.set(StatCode::INT, -2);
    let sheet = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet.languages_info.automatic_languages, vec!["Sylvestre"]);
    assert_eq!(sheet.languages_info.bonus_language_slots, 0);
    assert_eq!(sheet.languages_info.literacy, LiteracyStatus::Illiterate);
    assert!(sheet.languages_info.int_note.is_some());

    // 2. INT 0 : Commun + Sylvestre, déchiffrement hésitant
    record.base_stats.set(StatCode::INT, 0);
    let sheet = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(
        sheet.languages_info.automatic_languages,
        vec!["Commun", "Sylvestre"]
    );
    assert_eq!(sheet.languages_info.literacy, LiteracyStatus::Hesitant);

    // 3. Guerrier avec Argotien choisi en bonus : coûte 2 emplacements ; INT +2 -> 2/2 utilisés
    record.base_stats.set(StatCode::INT, 2);
    record.languages = vec!["Argotien".into()];
    let sheet = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet.languages_info.argotien_slot_cost, 2);
    assert_eq!(sheet.languages_info.bonus_language_slots, 2);
    assert_eq!(sheet.languages_info.used_bonus_slots, 2);
    assert_eq!(sheet.languages_info.literacy, LiteracyStatus::Literate);

    // 4. Chevalier Voie de la noblesse R1 avec INT -1 : alphabétisé et +1 slot
    let mut knight = create_test_record("chevalier", "humain", 1);
    knight.base_stats.set(StatCode::INT, -1);
    knight.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-noblesse".into(),
        rank: 1,
    }];
    let sheet = RulesEngine::compute_sheet(&knight, &rules).unwrap();
    assert_eq!(sheet.languages_info.literacy, LiteracyStatus::Literate);
    assert_eq!(sheet.languages_info.bonus_language_slots, 1);

    // 5. Voleur Voie de l'assassin R1 : Argotien automatique gratuit
    let mut rogue = create_test_record("voleur", "humain", 1);
    rogue.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-assassin".into(),
        rank: 1,
    }];
    let sheet = RulesEngine::compute_sheet(&rogue, &rules).unwrap();
    assert_eq!(
        sheet.languages_info.automatic_languages,
        vec!["Commun", "Argotien"]
    );
    assert_eq!(sheet.languages_info.argotien_slot_cost, 1);

    // 6. Caravanier Voie du diplomate (Polyglotte R2 & R3) : montée de niveau + rollback
    let mut carav = create_test_record("caravanier", "humain", 1);
    carav.base_stats.set(StatCode::INT, 1);
    let step2 = LevelProgressionStep {
        level: 2,
        hp_gain: 5,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-du-diplomate".into(),
            rank: 2,
        }],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec!["Runique".into()],
        secondary_talents_learned: vec!["Calligraphie".into()],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-11-14T12:00:00Z".into(),
    };
    let sheet2 = RulesEngine::apply_level_up(&mut carav, step2, &rules).unwrap();
    assert_eq!(sheet2.languages_info.bonus_language_slots, 2); // +1 INT + 1 Polyglotte R2
    assert_eq!(sheet2.languages_info.used_bonus_slots, 2); // Runique + Calligraphie
    assert_eq!(carav.languages, vec!["Runique"]);
    assert_eq!(carav.secondary_talents, vec!["Calligraphie"]);

    let sheet1 = RulesEngine::rollback_to_level(&mut carav, 1, &rules).unwrap();
    assert_eq!(sheet1.languages_info.bonus_language_slots, 1);
    assert!(carav.languages.is_empty());
    assert!(carav.secondary_talents.is_empty());
}

#[test]
fn test_human_diversity_situational_notes() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut human = create_test_record("guerrier", "humain", 1);
    human.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".into(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: Some(1),
        replacement_trade: Some("Forgeron".into()),
        historical_trade_bonus: None,
    });

    let sheet = RulesEngine::compute_sheet(&human, &rules).unwrap();
    assert!(sheet.situational_notes.contains(
        &"Diversité (Citadin) : +3 aux tests de Commerce et Forgeron (gagne-pain)".to_string()
    ));
}

#[test]
fn test_hardcoded_compendium_ids_exist() {
    let rules = RulesDatabase::load_embedded().unwrap();

    for profile_id in ["psionique", "voleur", "barde", "chevalier"] {
        assert!(
            rules.profiles.contains_key(profile_id),
            "Profil attendu manquant dans les packs profiles.json : {profile_id}"
        );
    }

    for path_id in [
        "voie-de-l-assassin",
        "voie-de-la-noblesse",
        "voie-du-diplomate",
    ] {
        assert!(
            rules.paths.contains_key(path_id),
            "Voie attendue manquante dans les packs paths/ : {path_id}"
        );
    }
}

#[test]
fn test_armor_max_agi_shield_size_and_unknown_equipment() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Farfadet (+2 DEF taille) avec AGI 4, armure de plaques (DEF +6, maxAgi 2) et petit bouclier
    let mut record = create_test_record("guerrier", "farfadet", 1);
    record.base_stats.set(StatCode::AGI, 4);
    record.equipped_armor_id = Some("plaques".into());
    record.equipped_shield_id = Some("petit-bouclier".into());

    let sheet = RulesEngine::compute_sheet(&record, &rules).unwrap();
    // Farfadet a +1 AGI racial? Vérifions via effective_agi plafonné à 2
    assert_eq!(sheet.effective_agi, 2);
    assert_eq!(sheet.armor_defense, 6);
    assert!(sheet.shield_defense > 0);
    // Defense = 10 + 2 (effective_agi) + 6 (plaques) + shield_defense + 2 (size_defense_bonus)
    assert_eq!(sheet.defense, 10 + 2 + 6 + sheet.shield_defense + 2);
    // Attaque à distance utilise AGI non plafonnée (4 base + 1 Farfadet = 5) + BAB (1) = 6
    let final_agi = sheet.final_stats.get(StatCode::AGI);
    assert_eq!(sheet.attacks.distance, 1 + final_agi);
    assert!(sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("Très petite taille")));

    // Équipement inconnu : non-bloquant avec note d'avertissement
    record.equipped_armor_id = Some("armure-inexistante".into());
    record.equipped_shield_id = Some("bouclier-inexistant".into());
    let sheet_unknown = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet_unknown.armor_defense, 0);
    assert_eq!(sheet_unknown.shield_defense, 0);
    assert!(sheet_unknown
        .situational_notes
        .iter()
        .any(|n| n.contains("armure-inexistante")));
    assert!(sheet_unknown
        .situational_notes
        .iter()
        .any(|n| n.contains("bouclier-inexistant")));
}

#[test]
fn test_profile_families_and_psionic_variants() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Mage : energy_type = PM, pas de bonus DR/PC famille
    let mage = create_test_record("magicien", "humain", 1);
    let mage_sheet = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(mage_sheet.energy_type, EnergyType::PM);
    assert_eq!(mage_sheet.max_dr, 4); // 2 + 2 CON
    assert_eq!(mage_sheet.max_pc, 1); // 2 - 1 CHA

    // Mystique (prêtre) : +1 DR famille
    let priest = create_test_record("pretre", "humain", 1);
    let priest_sheet = RulesEngine::compute_sheet(&priest, &rules).unwrap();
    assert_eq!(priest_sheet.max_dr, 5); // 2 + 2 CON + 1

    // Aventurier (voleur) : +1 PC famille
    let rogue = create_test_record("voleur", "humain", 1);
    let rogue_sheet = RulesEngine::compute_sheet(&rogue, &rules).unwrap();
    assert_eq!(rogue_sheet.max_pc, 2); // 2 - 1 CHA + 1

    // Psionique : PE, 4 PV/niv fixes et adaptation selon ProfileFamily
    let mut psion = create_test_record("psionique", "humain", 1);
    psion.level_up_hp_gains.clear();
    for (family, expected_dice, expected_dr, expected_pc) in [
        (ProfileFamily::Combattants, "d10", 4, 1),
        (ProfileFamily::Aventuriers, "d8", 4, 2),
        (ProfileFamily::Mystiques, "d8", 5, 1),
        (ProfileFamily::Mages, "d6", 4, 1),
    ] {
        psion.profile_family = Some(family);
        let sheet = RulesEngine::compute_sheet(&psion, &rules).unwrap();
        assert_eq!(sheet.energy_type, EnergyType::PE);
        assert_eq!(sheet.max_hp, 10); // 2 * 4 PV (override) + 2 CON
        assert_eq!(sheet.dr_dice, expected_dice);
        assert_eq!(sheet.max_dr, expected_dr);
        assert_eq!(sheet.max_pc, expected_pc);
        assert_eq!(
            cof2_core::engine::paths::has_mage_creation_bonus(&psion, &rules),
            family == ProfileFamily::Mages
        );
        assert!(!cof2_core::engine::paths::can_use_voie_du_mage(
            &psion, &rules
        ));
    }

    // Primaliste : famille Mages (DR d6, bonus création Mage), mais 4 PV/niv et pas d'accès Voie du mage
    let mut primaliste = create_test_record("primaliste", "humain", 1);
    primaliste.level_up_hp_gains.clear();
    let prim_sheet = RulesEngine::compute_sheet(&primaliste, &rules).unwrap();
    assert_eq!(prim_sheet.dr_dice, "d6");
    assert_eq!(prim_sheet.max_hp, 10); // 2 * 4 PV (override) + 2 CON
    assert_eq!(prim_sheet.max_dr, 4); // 2 + 2 CON
    assert!(cof2_core::engine::paths::has_mage_creation_bonus(
        &primaliste,
        &rules
    ));
    assert!(!cof2_core::engine::paths::can_use_voie_du_mage(
        &primaliste,
        &rules
    ));
}

#[test]
fn test_dynamic_racial_and_path_rank_choices() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut record = create_test_record("guerrier", "humain", 1);
    record.racial_stat_choices = vec![StatCode::PER];
    record.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-elfe-haut".into(),
        rank: 5,
    });

    // Sans choix enregistré dans path_rank_choices : aucun bonus silencieux appliqué
    let sheet_no_choice = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet_no_choice.racial_bonus_stats.get(StatCode::PER), 1);
    assert_eq!(sheet_no_choice.path_bonus_stats.get(StatCode::INT), 0);
    assert_eq!(sheet_no_choice.path_bonus_stats.get(StatCode::CHA), 0);

    // Avec choix explicite opt_int -> INT +1
    record
        .path_rank_choices
        .insert("voie-de-l-elfe-haut_5".into(), "opt_int".into());
    let sheet_with_choice = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet_with_choice.path_bonus_stats.get(StatCode::INT), 1);
    assert_eq!(sheet_with_choice.path_bonus_stats.get(StatCode::CHA), 0);
}

#[test]
fn test_validation_errors_and_advanced_rollback() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Erreurs compute_sheet
    let bad_people = create_test_record("guerrier", "peuple-inconnu", 1);
    assert!(matches!(
        RulesEngine::compute_sheet(&bad_people, &rules),
        Err(RuleError::PeopleNotFound(_))
    ));

    let bad_profile = create_test_record("profil-inconnu", "humain", 1);
    assert!(matches!(
        RulesEngine::compute_sheet(&bad_profile, &rules),
        Err(RuleError::ProfileNotFound(_))
    ));

    let bad_level_zero = create_test_record("guerrier", "humain", 0);
    assert!(matches!(
        RulesEngine::compute_sheet(&bad_level_zero, &rules),
        Err(RuleError::InvalidLevel(0))
    ));

    let bad_level_high = create_test_record("guerrier", "humain", 21);
    assert!(matches!(
        RulesEngine::compute_sheet(&bad_level_high, &rules),
        Err(RuleError::InvalidLevel(21))
    ));

    // Erreurs apply_level_up (PathNotFound, RankNotFound)
    let mut record = create_test_record("guerrier", "humain", 1);
    let step_bad_path = LevelProgressionStep {
        level: 2,
        hp_gain: 6,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-inexistante".into(),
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
        timestamp: "2026-11-15T12:00:00Z".into(),
    };
    assert!(matches!(
        RulesEngine::apply_level_up(&mut record, step_bad_path, &rules),
        Err(RuleError::PathNotFound(_))
    ));

    let step_bad_rank = LevelProgressionStep {
        level: 2,
        hp_gain: 6,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-du-bouclier".into(),
            rank: 99,
        }],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-11-15T12:00:00Z".into(),
    };
    assert!(matches!(
        RulesEngine::apply_level_up(&mut record, step_bad_rank, &rules),
        Err(RuleError::RankNotFound(_, 99))
    ));

    // Rollback invalide
    assert!(RulesEngine::rollback_to_level(&mut record, 0, &rules).is_err());
    assert!(RulesEngine::rollback_to_level(&mut record, 1, &rules).is_err());

    // Rollback avancé : retrait d'une nouvelle voie dans selected_path_ids + nettoyage manual_stat_bonuses à 0
    let mut bonus_map = HashMap::new();
    bonus_map.insert(StatCode::FOR, 1);
    let step_lvl2 = LevelProgressionStep {
        level: 2,
        hp_gain: 6,
        abilities_learned: vec![AcquiredAbility {
            path_id: "voie-de-la-resistance".into(),
            rank: 1,
        }],
        selected_path_ids: vec!["voie-de-la-resistance".into()],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: bonus_map,
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-11-15T12:05:00Z".into(),
    };

    RulesEngine::apply_level_up(&mut record, step_lvl2, &rules).unwrap();
    assert!(record
        .selected_path_ids
        .contains(&"voie-de-la-resistance".to_string()));
    assert_eq!(record.manual_stat_bonuses.get(StatCode::FOR), 1);

    RulesEngine::rollback_to_level(&mut record, 1, &rules).unwrap();
    assert!(
        !record
            .selected_path_ids
            .contains(&"voie-de-la-resistance".to_string()),
        "La voie ajoutée au niveau 2 doit être retirée lors du rollback au niveau 1"
    );
    assert!(
        record.manual_stat_bonuses.get(StatCode::FOR) == 0,
        "Un bonus manuel retombé à 0 doit être supprimé de la HashMap"
    );
}

#[test]
fn test_external_ability_grants_and_stats() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Mode libre (voie-du-demi-orc R2) empruntant voie-de-la-resistance R1 (ou une voie à bonus)
    let mut orc = create_test_record("guerrier", "demi-orc", 1);
    orc.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-demi-orc".into(),
        rank: 2,
    }];
    // Emprunt de voie-de-l-elfe-haut R5 (avec choix opt_int -> +1 INT) via external_ability_choices
    orc.external_ability_choices.insert(
        "voie-du-demi-orc_2".into(),
        AcquiredAbility {
            path_id: "voie-du-demi-orc".into(),
            rank: 5, // +1 FOR, +1 CON
        },
    );
    let sheet_orc = RulesEngine::compute_sheet(&orc, &rules).unwrap();
    assert_eq!(sheet_orc.path_bonus_stats.get(StatCode::FOR), 1);
    assert_eq!(sheet_orc.path_bonus_stats.get(StatCode::CON), 1);

    // 2. Mode défaut + remplacement (voie-du-farfadet R3 accorde Invisibilité R3 sans gain de PM)
    let mut farfadet = create_test_record("voleur", "farfadet", 1);
    farfadet.base_stats.set(StatCode::VOL, 2);
    farfadet.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-farfadet".into(),
        rank: 3,
    }];
    let sheet_def = RulesEngine::compute_sheet(&farfadet, &rules).unwrap();
    // Invisibilité (voie-de-la-magie-universelle R3) est bien accordée par défaut mais ne rapporte aucun PM.
    assert_eq!(sheet_def.max_pm, 0);
    assert!(sheet_def.external_grants.iter().any(|g| {
        g.source_key == "voie-du-farfadet_3"
            && g.ability
                .as_ref()
                .is_some_and(|a| a.path_id == "voie-de-la-magie-universelle" && a.rank == 3)
    }));
}

#[test]
fn test_scaling_bonuses_conditions_and_non_stacking() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Condition noArmor (voie-du-primitif R2 = +2 DEF sans armure, R4 = +3 DEF)
    let mut barb = create_test_record("barbare", "humain", 1);
    barb.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-du-primitif".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-du-primitif".into(),
            rank: 4,
        },
    ];
    let sheet_no_armor = RulesEngine::compute_sheet(&barb, &rules).unwrap();
    // DEF = 10 + 2 AGI + 3 (atRank 4) = 15
    assert_eq!(sheet_no_armor.defense, 15);

    barb.equipped_armor_id = Some("cuir-simple".into());
    let sheet_with_armor = RulesEngine::compute_sheet(&barb, &rules).unwrap();
    // Avec armure (def 2), le bonus noArmor ne s'applique pas : 10 + 2 AGI + 2 armure = 14
    assert_eq!(sheet_with_armor.defense, 14);

    // 2. nonStackingGroup ("familier_defense" : voie-de-la-magie-universelle R2 + voie-des-animaux R2)
    let mut mage = create_test_record("magicien", "humain", 1);
    mage.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-des-animaux".into(),
            rank: 2,
        },
    ];
    let sheet_non_stack = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    // +2 DEF une seule fois (pas +4) -> 10 + 2 AGI + 2 = 14
    assert_eq!(sheet_non_stack.defense, 14);
}

#[test]
fn test_stat_substitutions_defense_attack_and_weapons() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Substitution de défense : voie-du-pagne R2 (CON remplace AGI si CON > AGI, sinon fallback +1)
    let mut record = create_test_record("barbare", "humain", 1);
    record.base_stats.set(StatCode::AGI, 1);
    record.base_stats.set(StatCode::CON, 4);
    record.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-pagne".into(),
        rank: 2,
    }];
    let sheet_con_def = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet_con_def.defense_stat, StatCode::CON);
    assert_eq!(
        sheet_con_def.defense_stat_source.as_deref(),
        Some("Peau de pierre")
    );
    assert_eq!(sheet_con_def.defense, 14); // 10 + 4 CON

    // Si AGI >= CON, fallbackDefenseBonus (+1) s'applique
    record.base_stats.set(StatCode::AGI, 4);
    record.base_stats.set(StatCode::CON, 2);
    let sheet_fallback = RulesEngine::compute_sheet(&record, &rules).unwrap();
    assert_eq!(sheet_fallback.defense_stat, StatCode::AGI);
    assert_eq!(sheet_fallback.defense, 15); // 10 + 4 AGI + 1 fallback

    // 2. Substitution d'attaque par arme : voie-de-l-escrime R1 (AGI pour lightWeapons)
    let mut escrimeur = create_test_record("voleur", "humain", 1);
    escrimeur.base_stats.set(StatCode::FOR, 0);
    escrimeur.base_stats.set(StatCode::AGI, 4);
    escrimeur.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-escrime".into(),
        rank: 1,
    }];
    escrimeur.weapons = vec![CharacterWeaponInstance {
        id: "w-1".into(),
        weapon_ref_id: "dague".into(),
        name: "Dague".into(),
        damage: "1d4".into(),
        range: "Contact".into(),
        category: WeaponCategory::Contact,
        bonus_attack: 0,
        bonus_damage: 0,
        requires_two_hands: false,
        attack_stat_used: None,
        attack_stat_source: None,
        ..CharacterWeaponInstance::default()
    }];
    let sheet_weapon = RulesEngine::compute_sheet(&escrimeur, &rules).unwrap();
    assert_eq!(
        sheet_weapon.record.weapons[0].attack_stat_used,
        Some(StatCode::AGI)
    );
    assert_eq!(
        sheet_weapon.record.weapons[0].attack_stat_source.as_deref(),
        Some("Précision")
    );
}

#[test]
fn test_mana_with_spells_and_hybrid_level_1() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Guerrier sans sort : max_pm == 0 même avec VOL > 0
    let mut warrior = create_test_record("guerrier", "humain", 1);
    warrior.base_stats.set(StatCode::VOL, 3);
    let sheet_w = RulesEngine::compute_sheet(&warrior, &rules).unwrap();
    assert_eq!(sheet_w.max_pm, 0);

    // 2. Magicien avec 2 sorts appris (voie-du-feu R1 et R2 si sorts)
    let mut mage = create_test_record("magicien", "humain", 1);
    mage.base_stats.set(StatCode::VOL, 3);
    mage.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 3,
        },
        AcquiredAbility {
            path_id: "voie-de-l-air".into(),
            rank: 3,
        },
    ];
    let sheet_m = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(sheet_m.max_pm, 5); // 3 VOL + 2 sorts

    // 3. Hybride niveau 1 (guerrier hp 6 + magicien hp 4, sans level_up_hp_gains)
    let mut hybrid = create_test_record("guerrier", "humain", 1);
    hybrid.level_up_hp_gains = vec![];
    hybrid.is_hybrid = Some(true);
    hybrid.secondary_profile_id = Some("magicien".into());
    let sheet_h = RulesEngine::compute_sheet(&hybrid, &rules).unwrap();
    // guerrier (5) + magicien (3) + 1 * 2 CON = 10
    assert_eq!(sheet_h.max_hp, 10);
    assert!(sheet_h.is_hybrid);
    assert_eq!(sheet_h.secondary_profile_name.as_deref(), Some("Magicien"));
}

#[test]
fn test_phase3_damage_crit_weapon_modifiers_and_out_of_pool_hybrid() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Hybride détecté par voie de profil hors-pool (magicien + voie-du-bouclier)
    let mut hybrid_by_path = create_test_record("magicien", "humain", 1);
    hybrid_by_path.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-bouclier".into(),
        rank: 1,
    }];
    let sheet_hp = RulesEngine::compute_sheet(&hybrid_by_path, &rules).unwrap();
    assert!(sheet_hp.is_hybrid);

    // 2. active_weapon_modifiers (voie-du-nain R2 ou voie-de-l-elfe-sylvain R2)
    let mut dwarf = create_test_record("guerrier", "nain", 1);
    dwarf.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-nain".into(),
        rank: 2,
    });
    let sheet_wm = RulesEngine::compute_sheet(&dwarf, &rules).unwrap();
    assert!(!sheet_wm.active_weapon_modifiers.is_empty());

    // 3. path_bonus_damage / path_crit_range_bonus (voie-du-spadassin R2 ou voie-du-duelliste)
    let mut fighter = create_test_record("guerrier", "humain", 1);
    fighter.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-du-combat-a-deux-armes".into(),
        rank: 1,
    }];
    let sheet_f = RulesEngine::compute_sheet(&fighter, &rules).unwrap();
    assert_eq!(sheet_f.path_bonus_damage.contact, 0);
}

#[test]
fn test_variable_starting_age_modifiers_and_resources() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Baseline Jeune / None
    let base = create_test_record("guerrier", "nain", 1);
    let sheet_base = RulesEngine::compute_sheet(&base, &rules).unwrap();
    assert!(!sheet_base
        .situational_notes
        .iter()
        .any(|n| n.starts_with("Âge (")));

    let mut jeune = create_test_record("guerrier", "nain", 1);
    jeune.starting_age_category = Some(StartingAgeCategory::Jeune);
    let sheet_jeune = RulesEngine::compute_sheet(&jeune, &rules).unwrap();
    assert!(!sheet_jeune
        .situational_notes
        .iter()
        .any(|n| n.starts_with("Âge (")));

    // 1. Très jeune (+1 PC) : -1 INT, +1 PC
    let mut tj_pc = create_test_record("guerrier", "nain", 1);
    tj_pc.starting_age_category = Some(StartingAgeCategory::TresJeune);
    tj_pc.very_young_bonus = Some(VeryYoungBonus::Pc);
    let sheet_tj_pc = RulesEngine::compute_sheet(&tj_pc, &rules).unwrap();
    assert_eq!(sheet_tj_pc.age_bonus_stats.get(StatCode::INT), -1);
    assert_eq!(
        sheet_tj_pc.final_stats.get(StatCode::INT),
        sheet_base.final_stats.get(StatCode::INT) - 1
    );
    assert_eq!(sheet_tj_pc.age_bonus_pc, 1);
    assert_eq!(sheet_tj_pc.max_pc, sheet_base.max_pc + 1);
    assert_eq!(sheet_tj_pc.max_dr, sheet_base.max_dr);
    assert!(sheet_tj_pc
        .situational_notes
        .contains(&"Âge (Très jeune) : -1 INT • +1 PC".to_string()));

    // 2. Très jeune (+1 DR) : -1 INT, +1 DR
    let mut tj_dr = create_test_record("guerrier", "nain", 1);
    tj_dr.starting_age_category = Some(StartingAgeCategory::TresJeune);
    tj_dr.very_young_bonus = Some(VeryYoungBonus::Dr);
    let sheet_tj_dr = RulesEngine::compute_sheet(&tj_dr, &rules).unwrap();
    assert_eq!(sheet_tj_dr.age_bonus_dr, 1);
    assert_eq!(sheet_tj_dr.max_dr, sheet_base.max_dr + 1);
    assert_eq!(sheet_tj_dr.max_pc, sheet_base.max_pc);
    assert!(sheet_tj_dr
        .situational_notes
        .contains(&"Âge (Très jeune) : -1 INT • +1 DR".to_string()));

    // 3. Mûr : -1 AGI
    let mut mur = create_test_record("guerrier", "nain", 1);
    mur.starting_age_category = Some(StartingAgeCategory::Mur);
    let sheet_mur = RulesEngine::compute_sheet(&mur, &rules).unwrap();
    assert_eq!(sheet_mur.age_bonus_stats.get(StatCode::AGI), -1);
    assert_eq!(
        sheet_mur.final_stats.get(StatCode::AGI),
        sheet_base.final_stats.get(StatCode::AGI) - 1
    );
    assert!(sheet_mur
        .situational_notes
        .contains(&"Âge (Mûr) : -1 AGI • +2 pts cap. (rang 2 max)".to_string()));

    // 4. Vénérable : -1 AGI, -1 CON (affects max_hp & max_dr via CON)
    let mut ven = create_test_record("guerrier", "nain", 1);
    ven.starting_age_category = Some(StartingAgeCategory::Venerable);
    let sheet_ven = RulesEngine::compute_sheet(&ven, &rules).unwrap();
    assert_eq!(sheet_ven.age_bonus_stats.get(StatCode::AGI), -1);
    assert_eq!(sheet_ven.age_bonus_stats.get(StatCode::CON), -1);
    assert_eq!(
        sheet_ven.final_stats.get(StatCode::CON),
        sheet_base.final_stats.get(StatCode::CON) - 1
    );
    assert_eq!(sheet_ven.max_hp, sheet_base.max_hp - 1);
    assert_eq!(sheet_ven.max_dr, sheet_base.max_dr - 1);
    assert!(sheet_ven
        .situational_notes
        .contains(&"Âge (Vénérable) : -1 AGI, -1 CON • +4 pts cap. (rang 3 max)".to_string()));

    // Unitary decomposition invariant holds with age modifiers
    for stat in [
        StatCode::FOR,
        StatCode::AGI,
        StatCode::CON,
        StatCode::PER,
        StatCode::INT,
        StatCode::VOL,
        StatCode::CHA,
    ] {
        assert_eq!(
            sheet_ven.final_stats.get(stat),
            sheet_ven.base_stats.get(stat)
                + sheet_ven.racial_bonus_stats.get(stat)
                + sheet_ven.other_bonus_stats.get(stat)
        );
    }
}

#[test]
fn test_variable_starting_age_wizard_validation_and_progression() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Step 1 requires PC/DR choice when Très jeune
    let mut ch = create_test_record("guerrier", "nain", 1);
    ch.racial_stat_choices = vec![StatCode::CON];
    ch.starting_age_category = Some(StartingAgeCategory::TresJeune);
    ch.very_young_bonus = None;
    assert!(!validate_wizard_step(1, &ch, &rules).valid);
    ch.very_young_bonus = Some(VeryYoungBonus::Pc);
    assert!(validate_wizard_step(1, &ch, &rules).valid);

    // Vénérable Warrior: 3 base rank-1 paths + 4 age bonus pts (R2 (1) + R3 (2) + open 3rd profile path R1 (1))
    let mut ven = select_profile_with_defaults(
        &create_test_record("guerrier", "nain", 1),
        "guerrier",
        &rules,
    );
    ven.starting_age_category = Some(StartingAgeCategory::Venerable);
    ven.selected_path_ids = vec![
        "voie-du-bouclier".into(),
        "voie-du-combat".into(),
        "voie-de-la-resistance".into(),
        "voie-du-nain".into(),
    ];
    ven.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-du-bouclier".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-combat".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-nain".into(),
            rank: 1,
        },
    ];
    assert!(!validate_wizard_step(4, &ven, &rules).valid);

    // Spend 4 pts: R2 (+1) + R3 (+2) on voie-du-bouclier, plus R1 (+1) on voie-de-la-resistance
    ven.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-bouclier".into(),
        rank: 2,
    });
    ven.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-bouclier".into(),
        rank: 3,
    });
    ven.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-resistance".into(),
        rank: 1,
    });
    assert!(validate_wizard_step(4, &ven, &rules).valid);

    // Sanitizer preserves rank 2 and rank 3 for Vénérable
    let sanitized_ven = sanitize_wizard_paths(&ven, &rules);
    assert!(sanitized_ven
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == "voie-du-bouclier" && a.rank == 3));

    // Computed capability points at level 1: 0 spent beyond creation budget, 0 available
    let sheet_l1 = RulesEngine::compute_sheet(&ven, &rules).unwrap();
    assert_eq!(sheet_l1.capability_points.spent, 0);
    assert_eq!(sheet_l1.capability_points.available, 0);

    // Level 2 grants +2 normal capability points, and rank 3 remains gated at level 3
    let step2 = LevelProgressionStep {
        level: 2,
        hp_gain: 7,
        abilities_learned: vec![
            AcquiredAbility {
                path_id: "voie-du-combat".into(),
                rank: 2,
            },
            AcquiredAbility {
                path_id: "voie-du-nain".into(),
                rank: 2,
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
        timestamp: "2026-12-11T13:00:00Z".into(),
    };
    RulesEngine::apply_level_up(&mut ven, step2, &rules).unwrap();
    let sheet_l2 = RulesEngine::compute_sheet(&ven, &rules).unwrap();
    assert_eq!(sheet_l2.capability_points.total_earned, 2);
    assert_eq!(sheet_l2.capability_points.spent, 2);
    assert_eq!(sheet_l2.capability_points.available, 0);
    assert_eq!(get_rank_level_requirement(false, 3, None), 3);

    // Stacks with Mage family free rank 2 (Magicien Vénérable: 3 base + 1 Mage R2 + 4 Age = 8 pts)
    let mut ven_mage = select_profile_with_defaults(
        &create_test_record("magicien", "humain", 1),
        "magicien",
        &rules,
    );
    ven_mage.starting_age_category = Some(StartingAgeCategory::Venerable);
    ven_mage.selected_path_ids = vec![
        "voie-de-la-magie-universelle".into(),
        "voie-de-la-magie-elementaire".into(),
        "voie-de-l-humain".into(),
    ];
    ven_mage.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-magie-elementaire".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-l-humain".into(),
            rank: 1,
        },
        // Mage free R2 (1 pt)
        AcquiredAbility {
            path_id: "voie-de-la-magie-elementaire".into(),
            rank: 2,
        },
        // Age 4 pts: R2 (1) + R3 (2) on magie-universelle + R2 (1) on voie-de-l-humain
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 3,
        },
        AcquiredAbility {
            path_id: "voie-de-l-humain".into(),
            rank: 2,
        },
    ];
    ven_mage.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".into(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });
    let res_mage = validate_wizard_step(4, &ven_mage, &rules);
    assert!(res_mage.valid, "reason: {:?}", res_mage.reason);
}

#[test]
fn test_age_bounds_and_step6_age_validation() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Disjoint age ranges for Demi-elfe (starting 20 ans, lifeExpectancy 150 ans)
    assert_eq!(allowed_age_range("20 ans", "150 ans", None), (20, 150));
    assert_eq!(
        allowed_age_range("20 ans", "150 ans", Some(StartingAgeCategory::TresJeune)),
        (1, 19)
    );
    assert_eq!(
        allowed_age_range("20 ans", "150 ans", Some(StartingAgeCategory::Jeune)),
        (20, 50)
    );
    assert_eq!(
        allowed_age_range("20 ans", "150 ans", Some(StartingAgeCategory::Mur)),
        (51, 100)
    );
    assert_eq!(
        allowed_age_range("20 ans", "150 ans", Some(StartingAgeCategory::Venerable)),
        (101, 150)
    );

    // Character age parser
    assert_eq!(parse_character_age("120"), Some(120));
    assert_eq!(parse_character_age("120 ans"), Some(120));
    assert_eq!(parse_character_age(" 120AN "), Some(120));
    assert_eq!(parse_character_age("vieux"), None);
    assert_eq!(parse_character_age("100 à 150 ans"), None);
    assert_eq!(parse_character_age(""), None);

    // Step 6 validation: Demi-elfe Vénérable (101..=150)
    let mut de = create_test_record("guerrier", "demi-elfe", 1);
    de.starting_age_category = Some(StartingAgeCategory::Venerable);
    de.age = "100 ans".into();
    assert!(!validate_wizard_step(6, &de, &rules).valid);
    de.age = "151 ans".into();
    assert!(!validate_wizard_step(6, &de, &rules).valid);
    de.age = "invalide".into();
    assert!(!validate_wizard_step(6, &de, &rules).valid);
    de.age = "101 ans".into();
    assert!(validate_wizard_step(6, &de, &rules).valid);
    de.age = "125".into();
    assert!(validate_wizard_step(6, &de, &rules).valid);
    de.age = "150 ans".into();
    assert!(validate_wizard_step(6, &de, &rules).valid);

    // Step 6 validation: Standard mode (20..=150)
    de.starting_age_category = None;
    de.age = "19 ans".into();
    assert!(!validate_wizard_step(6, &de, &rules).valid);
    de.age = "151 ans".into();
    assert!(!validate_wizard_step(6, &de, &rules).valid);
    de.age = "20 ans".into();
    assert!(validate_wizard_step(6, &de, &rules).valid);
    de.age = "150 ans".into();
    assert!(validate_wizard_step(6, &de, &rules).valid);

    // apply_racial_defaults preserves valid Vénérable age when picking a Demi-elfe cultural path
    de.starting_age_category = Some(StartingAgeCategory::Venerable);
    de.age = "125 ans".into();
    let updated_de =
        apply_racial_defaults(&de, "demi-elfe", Some("voie-du-demi-elfe"), true, &rules);
    assert_eq!(updated_de.age, "125 ans");
}

#[test]
fn test_enriched_situational_notes_all_sources() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Halfelin (morphological summary) + low INT (literacy kept in languages_info, not situational_notes) + weapon modifier + stat substitution + crit range
    let mut half = create_test_record("voleur", "halfelin", 3);
    half.base_stats.set(StatCode::INT, -2);
    half.base_stats.set(StatCode::AGI, 4);
    half.base_stats.set(StatCode::FOR, 0);
    half.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-precision".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-du-spadassin".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-du-duelliste".into(),
            rank: 3,
        },
    ];
    let sheet_half = RulesEngine::compute_sheet(&half, &rules).unwrap();
    assert!(
        sheet_half
            .situational_notes
            .iter()
            .any(|n| n.contains("Taille Halfelin")),
        "expected Halfelin summary in {:?}",
        sheet_half.situational_notes
    );
    assert!(
        !sheet_half
            .situational_notes
            .iter()
            .any(|n| n.contains("INT -2")
                || n.contains("Illettré")
                || n.contains("Lecture hésitante")),
        "literacy status must not be in situational_notes: {:?}",
        sheet_half.situational_notes
    );
    assert_eq!(
        sheet_half.languages_info.literacy,
        LiteracyStatus::Illiterate
    );
    assert!(sheet_half
        .languages_info
        .int_note
        .as_deref()
        .is_some_and(|n| n.contains("INT -2")));
    if sheet_half.path_crit_range_bonus > 0 {
        assert!(
            sheet_half
                .situational_notes
                .iter()
                .any(|n| n.starts_with("Critique étendu : ")),
            "expected extended crit note in {:?}",
            sheet_half.situational_notes
        );
    }
    if sheet_half.contact_attack_stat != StatCode::FOR {
        assert!(
            sheet_half
                .situational_notes
                .iter()
                .any(|n| n.starts_with("Attaque contact : ")),
            "expected contact substitution note in {:?}",
            sheet_half.situational_notes
        );
    }

    // 2. Fée (summary supersedes sizeNotes without duplicating DEF +2)
    let fee = create_test_record("voleur", "fee", 1);
    let sheet_fee = RulesEngine::compute_sheet(&fee, &rules).unwrap();
    let fee_size_notes_count = sheet_fee
        .situational_notes
        .iter()
        .filter(|n| n.contains("Très petite taille") || n.contains("Taille très petite"))
        .count();
    assert_eq!(fee_size_notes_count, 1);

    // 3. Magicien with spell in armor -> armor spell penalty note
    let mut mage = create_test_record("magicien", "humain", 1);
    mage.equipped_armor_id = Some("chemise-mailles".into());
    mage.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-magie-destructrice".into(),
        rank: 1,
    }];
    let sheet_mage = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert!(
        sheet_mage
            .situational_notes
            .iter()
            .any(|n| n.starts_with("Magie en armure (Chemise de mailles) : +")),
        "expected armor spell penalty note in {:?}",
        sheet_mage.situational_notes
    );

    // 4. Prêtre with Domain path -> Deity info (name, domain, sacred weapon, symbol)
    let mut priest = create_test_record("pretre", "humain", 1);
    priest.deity = Some("Arcanna".into());
    priest
        .selected_path_ids
        .push("voie-du-domaine-arcanna".into());
    priest.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-domaine-arcanna".into(),
        rank: 1,
    });
    let sheet_priest = RulesEngine::compute_sheet(&priest, &rules).unwrap();
    assert!(
        sheet_priest
            .situational_notes
            .iter()
            .any(|n| n == "Divinité : Arcanna (Déesse de la magie blanche) • Arme : bâton • Symbole : une étoile"),
        "expected deity note in {:?}",
        sheet_priest.situational_notes
    );
}

#[test]
fn test_scaling_die_demi_elfe_progression() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Demi-elfe level 5 WITHOUT voie-du-demi-elfe rank 3 -> standard d4
    let mut rec = create_test_record("guerrier", "demi-elfe", 5);
    rec.selected_path_ids.push("voie-du-demi-elfe".into());
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-demi-elfe".into(),
        rank: 1,
    });
    let sheet_l5_base = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_l5_base.scaling_die.label, "d4");
    assert_eq!(sheet_l5_base.scaling_die.dice_count, 1);
    assert_eq!(sheet_l5_base.scaling_die.dice_sides, 4);
    assert_eq!(sheet_l5_base.scaling_die.bonus_steps, 0);
    assert_eq!(sheet_l5_base.scaling_die.effective_step, 0);
    assert_eq!(sheet_l5_base.scaling_die.next_tier_level, Some(6));
    assert_eq!(
        sheet_l5_base.scaling_die.next_tier_label.as_deref(),
        Some("d6")
    );

    // Demi-elfe level 5 WITH voie-du-demi-elfe rank 3 -> d6 (+1 step)
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-demi-elfe".into(),
        rank: 3,
    });
    let sheet_l5_r3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_l5_r3.scaling_die.label, "d6");
    assert_eq!(sheet_l5_r3.scaling_die.base_label, "d4");
    assert_eq!(sheet_l5_r3.scaling_die.tier_range, "1-5");
    assert_eq!(sheet_l5_r3.scaling_die.bonus_steps, 1);
    assert_eq!(sheet_l5_r3.scaling_die.effective_step, 1);
    assert_eq!(sheet_l5_r3.scaling_die.bonus_sources.len(), 1);
    assert_eq!(
        sheet_l5_r3.scaling_die.bonus_sources[0].label,
        "Capacité d'apprentissage"
    );
    assert_eq!(sheet_l5_r3.scaling_die.bonus_sources[0].steps, 1);
    assert_eq!(sheet_l5_r3.scaling_die.next_tier_level, Some(6));
    assert_eq!(
        sheet_l5_r3.scaling_die.next_tier_label.as_deref(),
        Some("d8")
    );

    // Demi-elfe level 6 WITH rank 3 -> d8
    rec.level = 6;
    let sheet_l6_r3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_l6_r3.scaling_die.label, "d8");
    assert_eq!(sheet_l6_r3.scaling_die.tier_range, "6-8");
    assert_eq!(sheet_l6_r3.scaling_die.next_tier_level, Some(9));
    assert_eq!(
        sheet_l6_r3.scaling_die.next_tier_label.as_deref(),
        Some("d10")
    );

    // Demi-elfe level 15 WITH rank 3 -> 2d6 (max tier)
    rec.level = 15;
    let sheet_l15_r3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_l15_r3.scaling_die.label, "2d6");
    assert_eq!(sheet_l15_r3.scaling_die.dice_count, 2);
    assert_eq!(sheet_l15_r3.scaling_die.dice_sides, 6);
    assert_eq!(sheet_l15_r3.scaling_die.tier_range, "15+");
    assert_eq!(sheet_l15_r3.scaling_die.effective_step, 5);
    assert_eq!(sheet_l15_r3.scaling_die.next_tier_level, None);
    assert_eq!(sheet_l15_r3.scaling_die.next_tier_label, None);
}

#[test]
fn creation_and_migration_stamp_app_editor() {
    let rules = RulesDatabase::global().expect("rules should load");

    let created = cof2_core::engine::creation::default_character_record(rules);
    assert_eq!(created.editor, cof2_core::APP_EDITOR);

    let blank = cof2_core::engine::creation::blank_wizard_character_record(rules);
    assert_eq!(blank.editor, cof2_core::APP_EDITOR);

    let mut legacy = serde_json::to_value(&created).expect("serialize");
    legacy.as_object_mut().expect("object").remove("editor");
    let legacy_res = cof2_core::validate_and_migrate_record(&legacy, rules);
    assert_eq!(legacy_res.character.editor, cof2_core::APP_EDITOR);
    assert!(
        legacy_res
            .warnings
            .iter()
            .all(|w| !w.to_lowercase().contains("editor")),
        "unexpected editor warning: {:?}",
        legacy_res.warnings
    );

    let mut third_party = serde_json::to_value(&created).expect("serialize");
    third_party["editor"] = serde_json::json!("Autre Outil");
    let third_party_res = cof2_core::validate_and_migrate_record(&third_party, rules);
    assert_eq!(third_party_res.character.editor, cof2_core::APP_EDITOR);
    assert!(
        third_party_res
            .warnings
            .iter()
            .all(|w| !w.to_lowercase().contains("editor")),
        "unexpected editor warning: {:?}",
        third_party_res.warnings
    );
}

#[test]
fn serialize_character_for_clipboard_is_compact_stamped_and_omits_portrait() {
    let mut rec = create_test_record("guerrier", "humain", 1);
    rec.editor = "Autre Outil".into();
    rec.portrait = Some("data:image/webp;base64,UklGRh4AAABXRUJQ".into());

    let compact =
        cof2_core::serialize_character_for_clipboard(&rec).expect("serialize for clipboard");
    assert!(!compact.contains('\n'));
    assert!(!compact.contains('\r'));

    let parsed: serde_json::Value = serde_json::from_str(&compact).expect("valid JSON");
    assert_eq!(parsed["editor"], cof2_core::APP_EDITOR);
    assert_eq!(parsed["version"], cof2_core::APP_VERSION);
    assert!(parsed.get("portrait").is_none());
}

fn create_shaman_con1() -> CharacterRecord {
    let mut rec = create_test_record("chamane", "humain", 1);
    rec.base_stats.set(StatCode::CON, 1);
    rec.selected_path_ids = vec!["voie-de-l-esprit-animal".into()];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-esprit-animal".into(),
        rank: 1,
    }];
    rec.level_up_hp_gains.clear();
    rec.current_hp = 9;
    rec
}

fn simple_step(level: u8, hp_gain: i32) -> LevelProgressionStep {
    LevelProgressionStep {
        level,
        hp_gain,
        abilities_learned: vec![],
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-12-29T21:00:00Z".into(),
    }
}

#[test]
fn test_shaman_con1_hp_level_up_and_rollback_cycles() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_shaman_con1();

    // Niveau 1 : 2 × 4 (Mystique) + 1 (CON) = 9 PV
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s1.max_hp, 9);

    let hp_res =
        cof2_core::engine::progression::calculate_level_up_hp_gain(&rec, &[], false, &rules)
            .unwrap();
    assert_eq!(hp_res.base_hp, 4);
    assert_eq!(hp_res.con_bonus, 1);
    assert_eq!(hp_res.hp_gain, 5);

    // 1 -> 2 avec base_hp (4) : level_up_hp_gains = [8, 4], PV = 12 + 2×1 = 14
    let s2 = RulesEngine::apply_level_up(&mut rec, simple_step(2, hp_res.base_hp), &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, vec![8, 4]);
    assert_eq!(s2.max_hp, 14);

    // 2 -> 1 : level_up_hp_gains = [8], PV = 8 + 1×1 = 9
    let rb1 = RulesEngine::rollback_to_level(&mut rec, 1, &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, vec![8]);
    assert_eq!(rb1.max_hp, 9);

    // 1 -> 2 à nouveau : level_up_hp_gains = [8, 4], PV = 14
    let s2_again =
        RulesEngine::apply_level_up(&mut rec, simple_step(2, hp_res.base_hp), &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, vec![8, 4]);
    assert_eq!(s2_again.max_hp, 14);

    // 2 -> 3 : level_up_hp_gains = [8, 4, 4], PV = 16 + 3×1 = 19
    let s3 = RulesEngine::apply_level_up(&mut rec, simple_step(3, hp_res.base_hp), &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, vec![8, 4, 4]);
    assert_eq!(s3.max_hp, 19);

    // 3 -> 1 : level_up_hp_gains = [8], PV = 9
    let rb1_final = RulesEngine::rollback_to_level(&mut rec, 1, &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, vec![8]);
    assert_eq!(rb1_final.max_hp, 9);
}

#[test]
fn test_hybrid_lvl1_hp_level_up_and_rollback() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut hybrid = create_test_record("guerrier", "humain", 1);
    hybrid.base_stats.set(StatCode::CON, 1);
    hybrid.is_hybrid = Some(true);
    hybrid.secondary_profile_id = Some("magicien".into());
    hybrid.level_up_hp_gains.clear();

    // Niveau 1 : (5 + 3) + 1 (CON) = 9 PV
    let s1 = RulesEngine::compute_sheet(&hybrid, &rules).unwrap();
    assert_eq!(s1.max_hp, 9);

    // Niveau 2 (base 4, moyenne 5/3) : [8, 4] + 2×1 = 14 PV
    let s2 = RulesEngine::apply_level_up(&mut hybrid, simple_step(2, 4), &rules).unwrap();
    assert_eq!(hybrid.level_up_hp_gains, vec![8, 4]);
    assert_eq!(s2.max_hp, 14);

    // Rollback au niveau 1 : [8] + 1×1 = 9 PV
    let rb1 = RulesEngine::rollback_to_level(&mut hybrid, 1, &rules).unwrap();
    assert_eq!(hybrid.level_up_hp_gains, vec![8]);
    assert_eq!(rb1.max_hp, 9);
}

#[test]
fn test_rollback_on_legacy_corrupted_lvl2_record_restores_lvl1_hp() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_shaman_con1();
    rec.level = 2;
    rec.level_up_hp_gains = vec![5];
    rec.progression_history = vec![simple_step(2, 5)];

    let rb1 = RulesEngine::rollback_to_level(&mut rec, 1, &rules).unwrap();
    assert_eq!(rec.level_up_hp_gains, Vec::<i32>::new());
    assert_eq!(rb1.max_hp, 9);
}

#[test]
fn test_validate_and_migrate_repairs_corrupted_shaman_hp_gains() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // Cas 1 : niveau 1 corrompu avec levelUpHpGains = [5]
    let mut lvl1 = create_shaman_con1();
    lvl1.level_up_hp_gains = vec![5];
    let val1 = serde_json::to_value(&lvl1).unwrap();
    let res1 = cof2_core::validate_and_migrate_record(&val1, &rules);
    assert_eq!(res1.character.level_up_hp_gains, Vec::<i32>::new());
    assert_eq!(
        RulesEngine::compute_sheet(&res1.character, &rules)
            .unwrap()
            .max_hp,
        9
    );

    // Cas 2 : niveau 2 corrompu avec levelUpHpGains = [5]
    let mut lvl2_short = create_shaman_con1();
    lvl2_short.level = 2;
    lvl2_short.level_up_hp_gains = vec![5];
    lvl2_short.progression_history = vec![simple_step(2, 5)];
    let val2 = serde_json::to_value(&lvl2_short).unwrap();
    let res2 = cof2_core::validate_and_migrate_record(&val2, &rules);
    assert_eq!(res2.character.level_up_hp_gains, vec![8, 4]);
    assert_eq!(res2.character.progression_history[0].hp_gain, 4);
    assert_eq!(
        RulesEngine::compute_sheet(&res2.character, &rules)
            .unwrap()
            .max_hp,
        14
    );

    // Cas 3 : niveau 2 corrompu avec levelUpHpGains = [5, 5]
    let mut lvl2_dup = create_shaman_con1();
    lvl2_dup.level = 2;
    lvl2_dup.level_up_hp_gains = vec![5, 5];
    lvl2_dup.progression_history = vec![simple_step(2, 5)];
    let val3 = serde_json::to_value(&lvl2_dup).unwrap();
    let res3 = cof2_core::validate_and_migrate_record(&val3, &rules);
    assert_eq!(res3.character.level_up_hp_gains, vec![8, 4]);
    assert_eq!(res3.character.progression_history[0].hp_gain, 4);
    assert_eq!(
        RulesEngine::compute_sheet(&res3.character, &rules)
            .unwrap()
            .max_hp,
        14
    );
}

#[test]
fn test_rollback_preserves_prior_path_rank_choices() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Un choix de niveau 1 renvoyé dans step.path_rank_choices au niveau 2 est préservé au rollback,
    // tandis qu'un choix acquis au niveau 2 est bien retiré.
    let mut rec = create_shaman_con1();
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-erudit".into(),
        rank: 1,
    });
    rec.path_rank_choices
        .insert("voie-de-l-erudit_1".into(), "histoire-geographie".into());

    let mut step2 = simple_step(2, 4);
    step2.abilities_learned = vec![AcquiredAbility {
        path_id: "voie-de-l-erudit".into(),
        rank: 3,
    }];
    step2
        .path_rank_choices
        .insert("voie-de-l-erudit_1".into(), "histoire-geographie".into());
    step2
        .path_rank_choices
        .insert("voie-de-l-erudit_3".into(), "occultisme-magie".into());

    RulesEngine::apply_level_up(&mut rec, step2, &rules).unwrap();
    assert!(!rec.progression_history[0]
        .path_rank_choices
        .contains_key("voie-de-l-erudit_1"));
    assert_eq!(
        rec.progression_history[0]
            .path_rank_choices
            .get("voie-de-l-erudit_3")
            .map(String::as_str),
        Some("occultisme-magie")
    );

    RulesEngine::rollback_to_level(&mut rec, 1, &rules).unwrap();
    assert_eq!(
        rec.path_rank_choices
            .get("voie-de-l-erudit_1")
            .map(String::as_str),
        Some("histoire-geographie")
    );
    assert!(!rec.path_rank_choices.contains_key("voie-de-l-erudit_3"));

    // 2. Ancienne sauvegarde dont step.path_rank_choices contient déjà une clé de niveau 1
    let mut legacy = create_shaman_con1();
    legacy.level = 2;
    legacy.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-erudit".into(),
        rank: 1,
    });
    legacy
        .path_rank_choices
        .insert("voie-de-l-erudit_1".into(), "histoire-geographie".into());
    let mut legacy_step2 = simple_step(2, 4);
    legacy_step2
        .path_rank_choices
        .insert("voie-de-l-erudit_1".into(), "histoire-geographie".into());
    legacy.progression_history = vec![legacy_step2];

    RulesEngine::rollback_to_level(&mut legacy, 1, &rules).unwrap();
    assert_eq!(
        legacy
            .path_rank_choices
            .get("voie-de-l-erudit_1")
            .map(String::as_str),
        Some("histoire-geographie")
    );
}

#[test]
fn test_shaman_esprit_protecteur_scales_with_shaman_rank5_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_shaman_con1();
    rec.level = 7;
    rec.equipped_armor_id = None;
    rec.equipped_shield_id = None;
    rec.base_stats.set(StatCode::AGI, 2);
    rec.selected_path_ids = vec![
        "voie-de-l-esprit-vital".into(),
        "voie-de-l-esprit-animal".into(),
    ];
    rec.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-l-esprit-vital".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-l-esprit-vital".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-de-l-esprit-vital".into(),
            rank: 3,
        },
    ];

    // 0 voie de chamane au rang 5 : 10 + 2 AGI + 1 (Esprit protecteur) = 13
    let sheet_r3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_r3.defense, 13);

    // 1re voie de chamane au rang 5 (voie-de-l-esprit-vital) : 10 + 2 + 1 + 1 = 14
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-esprit-vital".into(),
        rank: 4,
    });
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-esprit-vital".into(),
        rank: 5,
    });
    let sheet_one_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_one_r5.defense, 14);

    // 2e voie de chamane jusqu'au rang 4 uniquement : toujours 1 voie au rang 5 -> 14
    for rank in 1..=4 {
        rec.acquired_abilities.push(AcquiredAbility {
            path_id: "voie-de-l-esprit-animal".into(),
            rank,
        });
    }
    let sheet_animal_r4 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_animal_r4.defense, 14);

    // Montée de niveau avec 2e voie de chamane au rang 5 -> 10 + 2 + 1 + 2 = 15
    let mut step8 = simple_step(8, 4);
    step8.abilities_learned = vec![AcquiredAbility {
        path_id: "voie-de-l-esprit-animal".into(),
        rank: 5,
    }];
    let sheet_two_r5 = RulesEngine::apply_level_up(&mut rec, step8, &rules).unwrap();
    assert_eq!(sheet_two_r5.defense, 15);

    // Une voie hors profil chamane au rang 5 ne compte pas -> toujours 15
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 5,
    });
    let sheet_with_non_shaman_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(sheet_with_non_shaman_r5.defense, 15);

    // Rollback du rang 5 de voie-de-l-esprit-animal -> retour à 14
    rec.acquired_abilities
        .retain(|a| !(a.path_id == "voie-du-mage" && a.rank == 5));
    let sheet_rb = RulesEngine::rollback_to_level(&mut rec, 7, &rules).unwrap();
    assert_eq!(sheet_rb.defense, 14);
}

#[test]
fn test_sorcerer_divination_scales_with_sorcerer_rank5_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("ensorceleur", "humain", 7);
    rec.base_stats.set(StatCode::AGI, 2);
    rec.base_stats.set(StatCode::PER, 1);
    rec.selected_path_ids = vec!["voie-de-la-divination".into(), "voie-de-l-envouteur".into()];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-divination".into(),
        rank: 1,
    }];

    // R1 (0 voie au R5) : +1 DEF (10 + 2 + 1 = 13), +1 Init (10 + 1 + 1 = 12)
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s1.defense, 13);
    assert_eq!(s1.initiative, 12);

    // R3 (0 voie au R5) : +2 DEF (14), +2 Init (13)
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-divination".into(),
        rank: 3,
    });
    let s3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s3.defense, 14);
    assert_eq!(s3.initiative, 13);

    // 1re voie d'ensorceleur au R5 : +3 DEF (15), +3 Init (14)
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-divination".into(),
        rank: 5,
    });
    let s_one_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_one_r5.defense, 15);
    assert_eq!(s_one_r5.initiative, 14);

    // 2e voie d'ensorceleur au R5 : +4 DEF (16), +4 Init (15)
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-envouteur".into(),
        rank: 5,
    });
    let s_two_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_two_r5.defense, 16);
    assert_eq!(s_two_r5.initiative, 15);

    // Une voie hors profil ensorceleur au R5 ne compte pas
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 5,
    });
    let s_non_sorc_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_non_sorc_r5.defense, 16);
    assert_eq!(s_non_sorc_r5.initiative, 15);
}

#[test]
fn test_ranger_pack_tactics_scales_ranger_and_wolf_defense() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("rodeur", "humain", 7);
    rec.base_stats.set(StatCode::AGI, 2);
    rec.selected_path_ids = vec![
        "voie-du-compagnon-animal".into(),
        "voie-de-la-survie".into(),
    ];
    rec.acquired_abilities = (1..=4)
        .map(|rank| AcquiredAbility {
            path_id: "voie-du-compagnon-animal".into(),
            rank,
        })
        .collect();

    // R4 : Rôdeur DEF = 10 + 2 AGI = 12, Loup DEF = 12 + 4 rang = 16
    let s_r4 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_r4.defense, 12);
    let wolf_r4 = s_r4.companions.iter().find(|c| c.name == "Loup").unwrap();
    assert_eq!(wolf_r4.defense.as_deref(), Some("16"));

    // R5 (1 voie de rôdeur au R5) : Rôdeur DEF = 13, Loup DEF = 12 + 5 + 1 = 18
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-compagnon-animal".into(),
        rank: 5,
    });
    let s_one_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_one_r5.defense, 13);
    let wolf_one_r5 = s_one_r5
        .companions
        .iter()
        .find(|c| c.name == "Loup")
        .unwrap();
    assert_eq!(wolf_one_r5.defense.as_deref(), Some("18"));

    // 2e voie de rôdeur au R5 : Rôdeur DEF = 14, Loup DEF = 12 + 5 + 2 = 19
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-survie".into(),
        rank: 5,
    });
    let s_two_r5 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_two_r5.defense, 14);
    let wolf_two_r5 = s_two_r5
        .companions
        .iter()
        .find(|c| c.name == "Loup")
        .unwrap();
    assert_eq!(wolf_two_r5.defense.as_deref(), Some("19"));
}

#[test]
fn test_knight_custom_armor_penalty_and_heavy_armor_rank5_bonus() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("chevalier", "humain", 7);
    rec.base_stats.set(StatCode::AGI, 2);
    rec.selected_path_ids = vec!["voie-de-la-guerre".into(), "voie-du-meneur-d-hommes".into()];
    rec.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-guerre".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-guerre".into(),
            rank: 5,
        },
        AcquiredAbility {
            path_id: "voie-du-meneur-d-hommes".into(),
            rank: 5,
        },
    ];

    // Cotte de mailles (DEF 5, pas armure lourde) : +0 bonus DEF, malus 5 / 2 = 2
    rec.equipped_armor_id = Some("cotte-mailles".into());
    let s_mail = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_mail.defense, 10 + 2 + 5);
    assert_eq!(s_mail.armor_penalty, 2);

    // Armure de plaques (DEF 6, lourde) : +2 bonus DEF (2 voies au R5), malus 6 / 2 = 3
    rec.equipped_armor_id = Some("plaques".into());
    let s_plate = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_plate.defense, 10 + 2 + 6 + 2);
    assert_eq!(s_plate.armor_penalty, 3);

    // Plaque complète (DEF 7, maxAgi 1, lourde) : +2 bonus DEF, malus 7 / 2 = 3
    rec.equipped_armor_id = Some("plaque-complete".into());
    let s_full = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_full.defense, 10 + 1 + 7 + 2);
    assert_eq!(s_full.armor_penalty, 3);
}

#[test]
fn test_arquebusier_poudre_puissante_scales_with_rank5_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("arquebusier", "humain", 7);
    rec.selected_path_ids = vec!["voie-des-explosifs".into(), "voie-de-la-precision".into()];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-des-explosifs".into(),
        rank: 3,
    }];
    rec.weapons = vec![
        CharacterWeaponInstance {
            id: "w-mousquet".into(),
            weapon_ref_id: "mousquet".into(),
            name: "Mousquet".into(),
            damage: "2d6".into(),
            range: "40 m".into(),
            category: WeaponCategory::Distance,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: true,
            ..CharacterWeaponInstance::default()
        },
        CharacterWeaponInstance {
            id: "w-dague".into(),
            weapon_ref_id: "dague".into(),
            name: "Dague".into(),
            damage: "1d4".into(),
            range: "Contact".into(),
            category: WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            ..CharacterWeaponInstance::default()
        },
    ];

    let dm_bonus_for = |sheet: &cof2_core::ComputedCharacterSheet, id: &str| {
        sheet
            .computed_weapons
            .iter()
            .find(|w| w.weapon_id == id)
            .unwrap()
            .dm_bonus
            .clone()
    };

    // 0 voie d'arquebusier au R5 : mousquet +1 DM, dague inchangée (+3 FOR)
    let s0 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    let dague_base = dm_bonus_for(&s0, "w-dague");
    let powder_dm = |sheet: &cof2_core::ComputedCharacterSheet| {
        sheet
            .active_weapon_modifiers
            .iter()
            .find(|m| m.source_name.as_deref() == Some("Poudre puissante"))
            .unwrap()
            .damage_bonus
    };
    assert_eq!(powder_dm(&s0), Some(1));
    assert_eq!(dm_bonus_for(&s0, "w-mousquet"), "+ 1");

    // 1 voie au R5 : mousquet +2 DM
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-des-explosifs".into(),
        rank: 5,
    });
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(powder_dm(&s1), Some(2));
    assert_eq!(dm_bonus_for(&s1, "w-mousquet"), "+ 2");
    assert_eq!(dm_bonus_for(&s1, "w-dague"), dague_base);

    // 2 voies au R5 : mousquet +3 DM
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-precision".into(),
        rank: 5,
    });
    let s2 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(powder_dm(&s2), Some(3));
    assert_eq!(dm_bonus_for(&s2, "w-mousquet"), "+ 3");
    assert_eq!(dm_bonus_for(&s2, "w-dague"), dague_base);
}

#[test]
fn test_sorcerer_armure_d_os_scales_with_rank4_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("sorcier", "humain", 7);
    rec.base_stats.set(StatCode::AGI, 2);
    rec.equipped_armor_id = None;
    rec.equipped_shield_id = None;
    rec.selected_path_ids = vec!["voie-de-l-outre-tombe".into(), "voie-de-la-mort".into()];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-outre-tombe".into(),
        rank: 2,
    }];

    // 0 voie de sorcier au R4 : 10 + 2 AGI + 3 (Armure d'os) = 15
    assert_eq!(
        RulesEngine::compute_sheet(&rec, &rules).unwrap().defense,
        15
    );

    // 1re voie de sorcier au R4 : 10 + 2 + 3 + 1 = 16
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-outre-tombe".into(),
        rank: 4,
    });
    assert_eq!(
        RulesEngine::compute_sheet(&rec, &rules).unwrap().defense,
        16
    );

    // 2e voie de sorcier au R4 : 10 + 2 + 3 + 2 = 17
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-mort".into(),
        rank: 4,
    });
    assert_eq!(
        RulesEngine::compute_sheet(&rec, &rules).unwrap().defense,
        17
    );

    // Une voie hors profil sorcier au R4 ne compte pas
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 4,
    });
    assert_eq!(
        RulesEngine::compute_sheet(&rec, &rules).unwrap().defense,
        17
    );

    // Avec armure équipée (cuir-simple, def 2), Armure d'os ne s'applique plus -> 10 + 2 + 2 = 14
    rec.equipped_armor_id = Some("cuir-simple".into());
    assert_eq!(
        RulesEngine::compute_sheet(&rec, &rules).unwrap().defense,
        14
    );
}

#[test]
fn test_psionique_perception_heroique_scales_pe_with_rank4_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("psionique", "humain", 7);
    rec.base_stats.set(StatCode::VOL, 2);
    rec.selected_path_ids = vec!["voie-de-l-empathie".into(), "voie-de-la-telepathie".into()];
    rec.acquired_abilities = (1..=4)
        .map(|rank| AcquiredAbility {
            path_id: "voie-de-l-empathie".into(),
            rank,
        })
        .collect();

    // R3 est le seul sort -> spell_count = 1 ; 1 voie psionique au R4 -> +1 PE
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s1.energy_type, EnergyType::PE);
    assert_eq!(s1.path_bonus_pm, 1);
    assert_eq!(s1.max_pm, 2 + 1 + 1);

    // 2e voie psionique au R4 (Imposture mentale est un sort) -> spell_count = 2 ; +2 PE
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-telepathie".into(),
        rank: 4,
    });
    let s2 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s2.path_bonus_pm, 2);
    assert_eq!(s2.max_pm, 2 + 2 + 2);

    // Une voie hors profil psionique au R4 n'augmente pas path_bonus_pm
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 4,
    });
    let s_other = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_other.path_bonus_pm, 2);
}

#[test]
fn test_parangon_technique_mortelle_scales_sabre_crit_with_rank4_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("parangon", "humain", 7);
    rec.selected_path_ids = vec![
        "voie-de-la-maitrise-interieure".into(),
        "voie-de-l-honneur".into(),
        "voie-de-l-arc-et-du-cheval".into(),
    ];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-maitrise-interieure".into(),
        rank: 4,
    }];
    rec.weapons = vec![
        CharacterWeaponInstance {
            id: "w-sabre".into(),
            weapon_ref_id: "sabre-droit".into(),
            name: "Sabre droit".into(),
            damage: "1d8".into(),
            range: "Contact".into(),
            category: WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            ..CharacterWeaponInstance::default()
        },
        CharacterWeaponInstance {
            id: "w-dague".into(),
            weapon_ref_id: "dague".into(),
            name: "Dague".into(),
            damage: "1d4".into(),
            range: "Contact".into(),
            category: WeaponCategory::Contact,
            bonus_attack: 0,
            bonus_damage: 0,
            requires_two_hands: false,
            ..CharacterWeaponInstance::default()
        },
    ];

    let crit_for = |sheet: &cof2_core::ComputedCharacterSheet, id: &str| {
        let w = sheet
            .computed_weapons
            .iter()
            .find(|w| w.weapon_id == id)
            .unwrap();
        (w.crit_min, w.crit_range.clone())
    };

    // sabre-droit a critMin=19 de base
    // 1 voie de parangon au R4 : sabre 18-20, dague 20
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(crit_for(&s1, "w-sabre"), (18, "18-20".into()));
    assert_eq!(crit_for(&s1, "w-dague"), (20, "20".into()));

    // 2 voies au R4 : sabre 17-20
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-honneur".into(),
        rank: 4,
    });
    let s2 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(crit_for(&s2, "w-sabre"), (17, "17-20".into()));
    assert_eq!(crit_for(&s2, "w-dague"), (20, "20".into()));

    // 3 voies au R4 : sabre 16-20
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-arc-et-du-cheval".into(),
        rank: 4,
    });
    let s3 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(crit_for(&s3, "w-sabre"), (16, "16-20".into()));

    // Une voie hors profil parangon au R4 ne compte pas
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 4,
    });
    let s_other = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(crit_for(&s_other, "w-sabre"), (16, "16-20".into()));
}

#[test]
fn test_parangon_esprit_vide_scales_with_rank3_paths() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = create_test_record("parangon", "humain", 7);
    rec.base_stats.set(StatCode::PER, 1);
    rec.selected_path_ids = vec![
        "voie-de-la-maitrise-interieure".into(),
        "voie-de-l-honneur".into(),
    ];
    rec.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-la-maitrise-interieure".into(),
        rank: 1,
    }];

    // 0 voie au R3 : Init = 10 + 1 PER + 2 = 13
    let s0 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s0.initiative, 13);
    assert_eq!(
        s0.resolved_rank_effects
            .get("voie-de-la-maitrise-interieure_1")
            .map(Vec::as_slice),
        Some(&["Actuel : +2 Init".to_string()][..])
    );

    // 1re voie de parangon au R3 : Init = 10 + 1 + 3 = 14
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-maitrise-interieure".into(),
        rank: 3,
    });
    let s1 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s1.initiative, 14);

    // 2e voie de parangon au R3 : Init = 10 + 1 + 4 = 15
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-honneur".into(),
        rank: 3,
    });
    let s2 = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s2.initiative, 15);
    assert_eq!(
        s2.resolved_rank_effects
            .get("voie-de-la-maitrise-interieure_1")
            .map(Vec::as_slice),
        Some(&["Actuel : +4 Init".to_string()][..])
    );

    // Une voie hors profil parangon au R3 ne compte pas
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 3,
    });
    let s_other = RulesEngine::compute_sheet(&rec, &rules).unwrap();
    assert_eq!(s_other.initiative, 15);
}

#[test]
fn test_resolved_rank_effects_for_rank3_rank4_and_rank5_abilities() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Voleur — Attaque sournoise (0 -> 2 -> plafond 7d4°)
    let mut rogue = create_test_record("voleur", "humain", 10);
    rogue.acquired_abilities = vec![AcquiredAbility {
        path_id: "voie-de-l-assassin".into(),
        rank: 2,
    }];
    let r0 = RulesEngine::compute_sheet(&rogue, &rules).unwrap();
    assert_eq!(
        r0.resolved_rank_effects
            .get("voie-de-l-assassin_2")
            .map(Vec::as_slice),
        Some(&["Sournoise : +2d4° DM".to_string()][..])
    );
    for pid in ["voie-de-l-assassin", "voie-du-roublard"] {
        rogue.acquired_abilities.push(AcquiredAbility {
            path_id: pid.into(),
            rank: 4,
        });
    }
    let r2 = RulesEngine::compute_sheet(&rogue, &rules).unwrap();
    assert_eq!(
        r2.resolved_rank_effects
            .get("voie-de-l-assassin_2")
            .map(Vec::as_slice),
        Some(&["Sournoise : +4d4° DM".to_string()][..])
    );

    // 2. Magicien — Armure de mana (atRank 3 + voie-du-mage R5 + durée INT) & Projectile de mana (maxStat INT)
    let mut mage = create_test_record("magicien", "humain", 10);
    mage.base_stats.set(StatCode::INT, 2);
    mage.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-magie-protectrice".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-magie-des-arcanes".into(),
            rank: 1,
        },
    ];
    let m0 = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(
        m0.resolved_rank_effects
            .get("voie-de-la-magie-protectrice_1")
            .map(Vec::as_slice),
        Some(&["Armure de mana : +3 DEF (2 min)".to_string()][..])
    );
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-protectrice".into(),
        rank: 3,
    });
    let m3 = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(
        m3.resolved_rank_effects
            .get("voie-de-la-magie-protectrice_1")
            .map(Vec::as_slice),
        Some(&["Armure de mana : +4 DEF (2 min)".to_string()][..])
    );
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-protectrice".into(),
        rank: 5,
    });
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-du-mage".into(),
        rank: 5,
    });
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-des-arcanes".into(),
        rank: 4,
    });
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-destructrice".into(),
        rank: 4,
    });
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-elementaire".into(),
        rank: 4,
    });
    let m5 = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(
        m5.resolved_rank_effects
            .get("voie-de-la-magie-protectrice_1")
            .map(Vec::as_slice),
        Some(&["Armure de mana : +6 DEF (2 min)".to_string()][..])
    );
    // 3 voies au R4 mais plafonné à INT = 2
    assert_eq!(
        m5.resolved_rank_effects
            .get("voie-de-la-magie-des-arcanes_1")
            .map(Vec::as_slice),
        Some(&["Projectile : 1d4° + 2 DM".to_string()][..])
    );

    // 3. Prêtre — Récupération mineure (excludeSelfPath) & Récupération majeure (+CHA)
    let mut priest = create_test_record("pretre", "humain", 10);
    priest.base_stats.set(StatCode::CHA, 2);
    priest.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-des-soins".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-des-soins".into(),
            rank: 3,
        },
        AcquiredAbility {
            path_id: "voie-de-la-foi".into(),
            rank: 3,
        },
    ];
    let p1 = RulesEngine::compute_sheet(&priest, &rules).unwrap();
    assert_eq!(
        p1.resolved_rank_effects
            .get("voie-des-soins_1")
            .map(Vec::as_slice),
        Some(
            &[
                "Soin : 1d4° + 2 PV".to_string(),
                "Utilisations : 4/jour".to_string()
            ][..]
        )
    );
    priest.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-des-soins".into(),
        rank: 5,
    });
    priest.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-foi".into(),
        rank: 5,
    });
    let p5 = RulesEngine::compute_sheet(&priest, &rules).unwrap();
    assert_eq!(
        p5.resolved_rank_effects
            .get("voie-des-soins_3")
            .map(Vec::as_slice),
        Some(&["Soin : 5d4° + 2 PV".to_string()][..])
    );

    // 4. Arquebusier — Arme à répétition (2 + INT + R3)
    let mut arq = create_test_record("arquebusier", "humain", 7);
    arq.base_stats.set(StatCode::INT, 2);
    arq.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-l-artilleur".into(),
            rank: 2,
        },
        AcquiredAbility {
            path_id: "voie-de-l-artilleur".into(),
            rank: 3,
        },
        AcquiredAbility {
            path_id: "voie-des-explosifs".into(),
            rank: 3,
        },
    ];
    let a1 = RulesEngine::compute_sheet(&arq, &rules).unwrap();
    assert_eq!(
        a1.resolved_rank_effects
            .get("voie-de-l-artilleur_2")
            .map(Vec::as_slice),
        Some(&["Chargeur : 6 projectiles".to_string()][..])
    );

    // 5. Chamane — Esprit protecteur (badge permanent Actuel : +3 DEF avec 2xR5)
    let mut sham = create_shaman_con1();
    sham.level = 7;
    sham.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-l-esprit-vital".into(),
            rank: 3,
        },
        AcquiredAbility {
            path_id: "voie-de-l-esprit-vital".into(),
            rank: 5,
        },
        AcquiredAbility {
            path_id: "voie-de-l-esprit-animal".into(),
            rank: 5,
        },
    ];
    let sh = RulesEngine::compute_sheet(&sham, &rules).unwrap();
    assert_eq!(
        sh.resolved_rank_effects
            .get("voie-de-l-esprit-vital_3")
            .map(Vec::as_slice),
        Some(&["Actuel : +3 DEF".to_string()][..])
    );
}

#[test]
fn test_voie_du_mage_not_treated_as_priest_domain_path() {
    use cof2_core::engine::paths::{is_domain_path, is_racial_replacement_path};
    use cof2_core::rules::PathType;

    let rules = RulesDatabase::load_embedded().unwrap();
    assert_eq!(
        rules.paths.get("voie-du-mage").and_then(|p| p.path_type),
        Some(PathType::Mage)
    );
    assert!(!is_domain_path("voie-du-mage", &rules));
    assert!(is_racial_replacement_path("voie-du-mage", &rules));
    assert!(is_domain_path("voie-du-domaine-arcanna", &rules));
    assert!(rules
        .paths
        .values()
        .filter(|p| p.path_type == Some(PathType::Domain))
        .all(|p| p.deity.as_deref().is_some_and(|d| !d.trim().is_empty())));

    // Hybrid Elfe Haut Forgesort/Magicien with Voie du Mage (no deity)
    let mut hybrid = create_test_record("forgesort", "elfe-haut", 1);
    hybrid.profile_family = Some(ProfileFamily::Mages);
    hybrid.is_hybrid = Some(true);
    hybrid.secondary_profile_id = Some("magicien".into());
    hybrid.deity = None;
    hybrid.selected_path_ids = vec![
        "voie-des-runes".into(),
        "voie-de-la-magie-universelle".into(),
        "voie-du-mage".into(),
    ];
    hybrid.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-des-runes".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-mage".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-magie-universelle".into(),
            rank: 2,
        },
    ];

    let sanitized = sanitize_wizard_paths(&hybrid, &rules);
    assert!(sanitized
        .selected_path_ids
        .contains(&"voie-du-mage".to_string()));

    let res = validate_wizard_step(4, &hybrid, &rules);
    assert!(res.valid, "unexpected step 4 error: {:?}", res.reason);

    // Priest with a real domain path and no deity must still be rejected
    let mut priest = create_test_record("pretre", "humain", 1);
    priest.profile_family = Some(ProfileFamily::Mystiques);
    priest.deity = None;
    priest.selected_path_ids = vec![
        "voie-de-la-foi".into(),
        "voie-de-la-priere".into(),
        "voie-du-domaine-arcanna".into(),
    ];
    priest.acquired_abilities = vec![
        AcquiredAbility {
            path_id: "voie-de-la-foi".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-de-la-priere".into(),
            rank: 1,
        },
        AcquiredAbility {
            path_id: "voie-du-domaine-arcanna".into(),
            rank: 1,
        },
    ];
    let priest_res = validate_wizard_step(4, &priest, &rules);
    assert!(!priest_res.valid);
    assert_eq!(
        priest_res.reason.as_deref(),
        Some("Veuillez choisir votre divinité pour la voie de Domaine.")
    );
}
