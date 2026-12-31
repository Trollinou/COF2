use cof2_core::engine::creation::{
    apply_racial_defaults, blank_wizard_character_record, sanitize_wizard_paths,
    select_profile_with_defaults, toggle_wizard_profile_path,
};
use cof2_core::engine::equipment::get_equipment_options;
use cof2_core::engine::grants::resolve_external_grants;
use cof2_core::engine::paths::{
    is_geo_path_forbidden_for_record, is_historical_mode, PATH_VOIE_DES_CAMPAGNES,
    PATH_VOIE_DES_CITES, PATH_VOIE_DES_FORETS, PATH_VOIE_DES_MONTAGNES, PATH_VOIE_DES_PLAINES,
    PATH_VOIE_DE_L_ERUDIT, PATH_VOIE_DE_L_EXPERT, PATH_VOIE_DE_L_HOMME_DU_PEUPLE,
    PATH_VOIE_DE_L_HOMME_D_ARMES, PATH_VOIE_DU_COURTISAN, PATH_VOIE_DU_MISEREUX,
    PATH_VOIE_DU_NANTI, PATH_VOIE_DU_NOMADE,
};
use cof2_core::engine::progression::{
    calculate_capability_points, calculate_level_up_hp_gain, can_character_adopt_hybrid_path,
    check_prestige_path_prerequisites, get_accessible_path_ids_for_level_up,
    get_path_rank_level_requirement, get_path_rank_point_cost,
};
use cof2_core::engine::wizard::validate_wizard_step;
use cof2_core::{
    validate_and_migrate_record, AcquiredAbility, CharacterRecord, HumanDiversityChoice,
    LevelProgressionStep, LiteracyStatus, RulesDatabase, RulesEngine, StartingAgeCategory,
    StatCode,
};
use std::collections::HashMap;

fn build_historical_wizard_base(
    people_id: &str,
    profile_id: &str,
    profile_path_id: &str,
    geo_path_id: &str,
    pro_path_id: &str,
    rules: &RulesDatabase,
) -> CharacterRecord {
    let mut rec = blank_wizard_character_record(rules);
    rec.use_historical_paths = Some(true);
    rec = apply_racial_defaults(&rec, people_id, None, true, rules);
    rec = select_profile_with_defaults(&rec, profile_id, rules);
    rec = toggle_wizard_profile_path(&rec, profile_path_id, rules);
    rec.selected_path_ids.push(geo_path_id.to_string());
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: geo_path_id.to_string(),
        rank: 1,
    });
    rec.selected_path_ids.push(pro_path_id.to_string());
    rec.acquired_abilities.push(AcquiredAbility {
        path_id: pro_path_id.to_string(),
        rank: 1,
    });
    rec
}

fn empty_step(level: u8, hp_gain: i32, abilities: Vec<AcquiredAbility>) -> LevelProgressionStep {
    LevelProgressionStep {
        level,
        hp_gain,
        abilities_learned: abilities,
        selected_path_ids: vec![],
        path_rank_choices: HashMap::new(),
        manual_stat_bonuses: HashMap::new(),
        languages_learned: vec![],
        secondary_talents_learned: vec![],
        divine_ability_replaced_path_id: None,
        external_ability_choices: HashMap::new(),
        previous_half_hp_pending: None,
        timestamp: "2026-12-13T16:00:00Z".to_string(),
    }
}

#[test]
fn test_historical_creation_rules_and_no_lvl1_hybrid() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_MONTAGNES,
        PATH_VOIE_DU_NOMADE,
        &rules,
    );
    assert!(is_historical_mode(&rec, &rules));

    // Hybridation refusée au niveau 1 en mode historique
    rec.is_hybrid = Some(true);
    rec.secondary_profile_id = Some("voleur".to_string());
    let step2_hybrid = validate_wizard_step(2, &rec, &rules);
    assert!(!step2_hybrid.valid);

    let sanitized = sanitize_wizard_paths(&rec, &rules);
    assert_eq!(sanitized.is_hybrid, None);
    assert_eq!(sanitized.secondary_profile_id, None);
    assert!(validate_wizard_step(2, &sanitized, &rules).valid);

    // 4 PC gratuits à la création (Peuple + Géo + Pro + 1 Profil), 0 dépensé en surplus
    assert!(validate_wizard_step(4, &sanitized, &rules).valid);
    let cp = calculate_capability_points(&sanitized, &rules);
    assert_eq!(cp.spent, 0);
    assert_eq!(cp.available, 0);

    // Toggling a 2nd profile path in historical mode replaces the 1st profile path
    let toggled = toggle_wizard_profile_path(&sanitized, "voie-du-combat", &rules);
    assert!(toggled
        .selected_path_ids
        .contains(&"voie-du-combat".to_string()));
    assert!(!toggled
        .selected_path_ids
        .contains(&"voie-du-bouclier".to_string()));
    assert!(toggled
        .selected_path_ids
        .contains(&PATH_VOIE_DES_MONTAGNES.to_string()));
    assert!(toggled
        .selected_path_ids
        .contains(&PATH_VOIE_DU_NOMADE.to_string()));
}

#[test]
fn test_historical_cost_1_pc_and_venerable_rank_5_at_level_1() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_MONTAGNES,
        PATH_VOIE_DU_NOMADE,
        &rules,
    );

    for rank in 1..=5 {
        assert_eq!(
            get_path_rank_point_cost(PATH_VOIE_DU_NOMADE, rank, &rules),
            1
        );
        assert_eq!(
            get_path_rank_level_requirement(PATH_VOIE_DU_NOMADE, rank, &rules),
            1
        );
    }

    // Vénérable (+4 PC à la création) peut monter sa voie pro jusqu'au rang 5 dès le niveau 1
    rec.starting_age_category = Some(StartingAgeCategory::Venerable);
    for r in 2..=5 {
        rec.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DU_NOMADE.to_string(),
            rank: r,
        });
    }
    let sanitized = sanitize_wizard_paths(&rec, &rules);
    assert!(sanitized
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == PATH_VOIE_DU_NOMADE && a.rank == 5));
    let step4 = validate_wizard_step(4, &sanitized, &rules);
    assert!(step4.valid, "reason: {:?}", step4.reason);

    let sheet = RulesEngine::compute_sheet(&sanitized, &rules).unwrap();
    assert_eq!(sheet.capability_points.spent, 0);
    // Nomade R5 (+1 PER) + Vénérable (-1 AGI, -1 CON)
    assert_eq!(sheet.path_bonus_stats.get(StatCode::PER), 1);
}

#[test]
fn test_historical_level_up_hp_4_and_alternating_average() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut mage = build_historical_wizard_base(
        "nain",
        "magicien",
        "voie-de-la-magie-elementaire",
        PATH_VOIE_DES_MONTAGNES,
        PATH_VOIE_DE_L_ERUDIT,
        &rules,
    );
    mage.base_stats.set(StatCode::CON, 1);
    mage.racial_stat_choices = vec![StatCode::CON];
    mage.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_ERUDIT}_1"),
        "occultisme-magie".to_string(),
    );
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-la-magie-elementaire".to_string(),
        rank: 2,
    });
    let sheet_l1 = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    // Magicien niv 1 = 2 * 3 + 2 CON (1 base + 1 Nain) = 8 PV
    assert_eq!(sheet_l1.max_hp, 8);
    mage.level_up_hp_gains = vec![6];

    // Cas 1 : 100% historique au niveau 2 (2 rangs d'Érudit = 2 PC) -> 4 PV + 2 CON = 6
    let hp_pure_hist = calculate_level_up_hp_gain(
        &mage,
        &[
            AcquiredAbility {
                path_id: PATH_VOIE_DE_L_ERUDIT.to_string(),
                rank: 2,
            },
            AcquiredAbility {
                path_id: PATH_VOIE_DE_L_ERUDIT.to_string(),
                rank: 3,
            },
        ],
        false,
        &rules,
    )
    .unwrap();
    assert_eq!(hp_pure_hist.base_hp, 4);
    assert_eq!(hp_pure_hist.hp_gain, 6);
    assert!(!hp_pure_hist.new_half_hp_pending);

    // Cas 2 : Mix Magicien (3) + Historique (4) -> 3,5 PV avec alternance 3 (pending=true) puis 4 (pending=false)
    let hp_mix_1 = calculate_level_up_hp_gain(
        &mage,
        &[
            AcquiredAbility {
                path_id: "voie-de-la-magie-elementaire".to_string(),
                rank: 3,
            },
            AcquiredAbility {
                path_id: PATH_VOIE_DE_L_ERUDIT.to_string(),
                rank: 2,
            },
        ],
        false,
        &rules,
    )
    .unwrap();
    assert_eq!(hp_mix_1.base_hp, 3);
    assert_eq!(hp_mix_1.hp_gain, 5);
    assert!(hp_mix_1.new_half_hp_pending);

    let hp_mix_2 = calculate_level_up_hp_gain(
        &mage,
        &[
            AcquiredAbility {
                path_id: "voie-de-la-magie-elementaire".to_string(),
                rank: 3,
            },
            AcquiredAbility {
                path_id: PATH_VOIE_DE_L_ERUDIT.to_string(),
                rank: 2,
            },
        ],
        true,
        &rules,
    )
    .unwrap();
    assert_eq!(hp_mix_2.base_hp, 4);
    assert_eq!(hp_mix_2.hp_gain, 6);
    assert!(!hp_mix_2.new_half_hp_pending);
}

#[test]
fn test_historical_6_paths_cap_and_no_new_historical_on_level_up() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut rec = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_MONTAGNES,
        PATH_VOIE_DU_NOMADE,
        &rules,
    );

    // Impossible d'ouvrir une nouvelle voie d'historique en montée de niveau
    let err_new_hist = RulesEngine::apply_level_up(
        &mut rec.clone(),
        empty_step(
            2,
            5,
            vec![AcquiredAbility {
                path_id: PATH_VOIE_DES_PLAINES.to_string(),
                rank: 1,
            }],
        ),
        &rules,
    );
    assert!(err_new_hist.is_err());

    // Ajouter 3 autres voies de profil -> total 6 voies hors peuple (1 géo + 1 pro + 4 profil)
    for (lvl, pid) in [
        (2, "voie-du-combat"),
        (3, "voie-du-maitre-d-armes"),
        (4, "voie-de-la-resistance"),
    ] {
        let mut s = empty_step(
            lvl,
            6,
            vec![AcquiredAbility {
                path_id: pid.to_string(),
                rank: 1,
            }],
        );
        s.selected_path_ids = vec![pid.to_string()];
        RulesEngine::apply_level_up(&mut rec, s, &rules).unwrap();
    }

    // Plafond atteint : la 5e voie du Guerrier (voie-du-soldat), l'hybridation et le prestige sont bloqués
    let accessible = get_accessible_path_ids_for_level_up(&rec, &rules);
    assert!(!accessible.contains(&"voie-du-soldat".to_string()));
    assert!(!can_character_adopt_hybrid_path(&rec, Some("voie-de-l-archer"), &rules).eligible);
    assert!(
        !check_prestige_path_prerequisites(
            &rec,
            "voie-des-mutations",
            5,
            &rec.acquired_abilities,
            &rules
        )
        .eligible
    );

    // Et apply_level_up rejette une 7e voie non-raciale
    let err_seventh = RulesEngine::apply_level_up(
        &mut rec,
        empty_step(
            5,
            6,
            vec![AcquiredAbility {
                path_id: "voie-du-soldat".to_string(),
                rank: 1,
            }],
        ),
        &rules,
    );
    assert!(err_seventh.is_err());
}

#[test]
fn test_historical_human_and_wood_elf_and_half_elf_adaptations() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Humain +5 profession/hobby (et rejet d'origine classique en mode historique)
    let mut human = build_historical_wizard_base(
        "humain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DE_L_EXPERT,
        &rules,
    );
    human.expert_profession = Some("Forgeron".to_string());
    human.human_diversity = Some(HumanDiversityChoice {
        origin_id: "citadin".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: None,
    });
    assert!(!validate_wizard_step(4, &human, &rules).valid);

    human.human_diversity = Some(HumanDiversityChoice {
        origin_id: "historical".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: Some("Forgeron".to_string()),
    });
    assert!(validate_wizard_step(4, &human, &rules).valid);
    let human_sheet = RulesEngine::compute_sheet(&human, &rules).unwrap();
    assert!(human_sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("+5 aux tests de Forgeron")));
    assert!(human_sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("Bonus communautaire")));

    // 2. Elfe sylvain -> Elfe sauvage (+5 survie milieu géo) & interdiction Cités/Campagnes
    let mut elf = build_historical_wizard_base(
        "elfe-sylvain",
        "rodeur",
        "voie-de-l-archer",
        PATH_VOIE_DES_CITES,
        PATH_VOIE_DU_NOMADE,
        &rules,
    );
    assert!(is_geo_path_forbidden_for_record(&elf, PATH_VOIE_DES_CITES));
    assert!(is_geo_path_forbidden_for_record(
        &elf,
        PATH_VOIE_DES_CAMPAGNES
    ));
    assert!(!validate_wizard_step(4, &elf, &rules).valid);

    elf = sanitize_wizard_paths(&elf, &rules);
    assert!(!elf
        .selected_path_ids
        .contains(&PATH_VOIE_DES_CITES.to_string()));

    elf.selected_path_ids.push(PATH_VOIE_DES_FORETS.to_string());
    elf.acquired_abilities.push(AcquiredAbility {
        path_id: PATH_VOIE_DES_FORETS.to_string(),
        rank: 1,
    });
    elf.wild_elf_alias = Some(true);
    assert!(validate_wizard_step(4, &elf, &rules).valid);
    let elf_sheet = RulesEngine::compute_sheet(&elf, &rules).unwrap();
    assert!(elf_sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("Elfe sauvage") && n.contains("+5 aux tests de survie en forêt")));

    // 3. Demi-elfe héritant de voie-de-l-elfe-sylvain subit aussi la restriction
    let mut half_elf = build_historical_wizard_base(
        "demi-elfe",
        "rodeur",
        "voie-de-l-archer",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DU_NOMADE,
        &rules,
    );
    half_elf
        .selected_path_ids
        .push("voie-de-l-elfe-sylvain".to_string());
    half_elf.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-elfe-sylvain".to_string(),
        rank: 1,
    });
    assert!(is_geo_path_forbidden_for_record(
        &half_elf,
        PATH_VOIE_DES_CAMPAGNES
    ));
    assert!(!validate_wizard_step(4, &half_elf, &rules).valid);
}

#[test]
fn test_historical_equipment_armor_penalty_and_martial_training() {
    let rules = RulesDatabase::load_embedded().unwrap();
    let mut mage = build_historical_wizard_base(
        "humain",
        "magicien",
        "voie-de-la-magie-elementaire",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DE_L_HOMME_D_ARMES,
        &rules,
    );
    mage.human_diversity = Some(HumanDiversityChoice {
        origin_id: "historical".to_string(),
        custom_origin_name: None,
        custom_domain_1: None,
        custom_domain_2: None,
        replaced_domain_index: None,
        replacement_trade: None,
        historical_trade_bonus: Some("Escrime".to_string()),
    });
    // Homme d'armes R1 (all-weapons) + R2 (Seconde peau: chemise-mailles) + Campagnes R3 + R4
    mage.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_HOMME_D_ARMES}_1"),
        "all-weapons".to_string(),
    );
    mage.acquired_abilities.push(AcquiredAbility {
        path_id: PATH_VOIE_DE_L_HOMME_D_ARMES.to_string(),
        rank: 2,
    });
    mage.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_HOMME_D_ARMES}_2"),
        "chemise-mailles".to_string(),
    );
    for r in 2..=4 {
        mage.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DES_CAMPAGNES.to_string(),
            rank: r,
        });
    }
    mage.equipped_armor_id = Some("chemise-mailles".to_string());
    mage.weapons.push(cof2_core::CharacterWeaponInstance {
        id: "w_hache".to_string(),
        weapon_ref_id: "hache-armes".to_string(),
        name: "Hache d'armes".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        category: cof2_core::WeaponCategory::Contact,
        bonus_attack: 0,
        bonus_damage: 0,
        requires_two_hands: false,
        attack_stat_used: None,
        attack_stat_source: None,
        ..cof2_core::CharacterWeaponInstance::default()
    });
    mage.weapons.push(cof2_core::CharacterWeaponInstance {
        id: "w_marteau".to_string(),
        weapon_ref_id: "marteau-guerre".to_string(),
        name: "Marteau de guerre".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        category: cof2_core::WeaponCategory::Contact,
        bonus_attack: 0,
        bonus_damage: 0,
        requires_two_hands: false,
        attack_stat_used: None,
        attack_stat_source: None,
        ..cof2_core::CharacterWeaponInstance::default()
    });

    let opts = get_equipment_options(&mage, &rules);
    assert!(opts
        .allowed_armor_ids
        .contains(&"chemise-mailles".to_string()));
    assert!(opts
        .allowed_weapons
        .iter()
        .any(|w| w.weapon_id == "epee-longue"));
    assert!(opts
        .allowed_weapons
        .iter()
        .any(|w| w.weapon_id == "hache-armes"));

    // Pénalité d'armure Chemise de mailles (4) : -1 Seconde peau = 3 -> ÷ 2 Campagnes R4 = 1
    let sheet = RulesEngine::compute_sheet(&mage, &rules).unwrap();
    assert_eq!(sheet.base_armor_penalty, 4);
    assert_eq!(sheet.armor_penalty, 1);
    assert!(sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("-1 aux tests d'AGI/CON (réduit depuis -4)")));
    // Campagnes R3 (+1 atk avec arme-outil : marteau-guerre)
    let marteau_info = sheet
        .computed_weapons
        .iter()
        .find(|w| w.weapon_id == "w_marteau")
        .unwrap();
    assert_eq!(marteau_info.atk_bonus, sheet.attacks.contact + 1);

    // Plaque complète refusée pour Seconde peau
    mage.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_HOMME_D_ARMES}_2"),
        "plaque-complete".to_string(),
    );
    assert!(!validate_wizard_step(4, &mage, &rules).valid);

    // Petit peuple (Halfelin) avec Formation martiale : reste soumis aux contraintes morphologiques de taille
    let mut halfelin = build_historical_wizard_base(
        "halfelin",
        "magicien",
        "voie-de-la-magie-elementaire",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DE_L_HOMME_D_ARMES,
        &rules,
    );
    halfelin.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_HOMME_D_ARMES}_1"),
        "all-weapons".to_string(),
    );
    let halfelin_opts = get_equipment_options(&halfelin, &rules);
    assert!(halfelin_opts
        .allowed_weapons
        .iter()
        .any(|w| w.weapon_id == "epee-courte"));
    assert!(!halfelin_opts
        .allowed_weapons
        .iter()
        .any(|w| w.weapon_id == "epee-deux-mains"));
}

#[test]
fn test_historical_erudit_nanti_courtisan_and_misereux_mechanics() {
    let rules = RulesDatabase::load_embedded().unwrap();

    // 1. Érudit : langues, alphabétisation, domaine secondaire distinct, Novice
    let mut erudit = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_MONTAGNES,
        PATH_VOIE_DE_L_ERUDIT,
        &rules,
    );
    erudit.base_stats.set(StatCode::INT, -1); // Normalement analphabète, mais Érudit R1 => Lettré !
    erudit.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_ERUDIT}_1"),
        "histoire-geographie".to_string(),
    );
    for r in 2..=4 {
        erudit.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DE_L_ERUDIT.to_string(),
            rank: r,
        });
    }
    erudit.path_rank_choices.insert(
        format!("{PATH_VOIE_DE_L_ERUDIT}_3"),
        "occultisme-magie".to_string(),
    );
    let erudit_sheet = RulesEngine::compute_sheet(&erudit, &rules).unwrap();
    assert_eq!(
        erudit_sheet.languages_info.literacy,
        LiteracyStatus::Literate
    );
    assert_eq!(erudit_sheet.languages_info.bonus_language_slots, 4); // 0 INT + 4 rangs Érudit
    assert_eq!(erudit_sheet.companions.len(), 1);
    assert_eq!(erudit_sheet.companions[0].name, "Novice");
    assert_eq!(erudit_sheet.companions[0].hp.as_deref(), Some("11")); // 10 + niv 1

    // Validation & persistence round-trip
    let raw_val = serde_json::to_value(&erudit).unwrap();
    let migrated = validate_and_migrate_record(&raw_val, &rules);
    assert_eq!(migrated.character.use_historical_paths, Some(true));

    // 2. Courtisan R5 : grantExternalAbility Aventuriers rang 1..=3 + rollback propre
    let mut courtisan = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CITES,
        PATH_VOIE_DU_COURTISAN,
        &rules,
    );
    for r in 2..=4 {
        courtisan.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DU_COURTISAN.to_string(),
            rank: r,
        });
    }
    let grants_preview_check = {
        let mut sim = courtisan.clone();
        sim.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DU_COURTISAN.to_string(),
            rank: 5,
        });
        resolve_external_grants(&sim, &rules)
    };
    let grant = grants_preview_check
        .iter()
        .find(|g| g.source_key == format!("{PATH_VOIE_DU_COURTISAN}_5"))
        .unwrap();
    // Inclut des capacités Aventuriers jusqu'au rang 3, exclut Guerrier/Magicien
    assert!(grant
        .available_options
        .iter()
        .any(|o| o.path_id == "voie-de-l-assassin" && o.rank == 3));
    assert!(!grant
        .available_options
        .iter()
        .any(|o| o.path_id == "voie-du-bouclier"));

    let mut step_courtisan_r5 = empty_step(
        2,
        4,
        vec![AcquiredAbility {
            path_id: PATH_VOIE_DU_COURTISAN.to_string(),
            rank: 5,
        }],
    );
    step_courtisan_r5.external_ability_choices.insert(
        format!("{PATH_VOIE_DU_COURTISAN}_5"),
        AcquiredAbility {
            path_id: "voie-du-roublard".to_string(),
            rank: 2,
        },
    );
    let sheet_r5 = RulesEngine::apply_level_up(&mut courtisan, step_courtisan_r5, &rules).unwrap();
    assert!(sheet_r5.external_grants.iter().any(|g| g
        .ability
        .as_ref()
        .is_some_and(|a| a.path_id == "voie-du-roublard" && a.rank == 2)));

    let rolled_back = RulesEngine::rollback_to_level(&mut courtisan, 1, &rules).unwrap();
    assert!(rolled_back.record.external_ability_choices.is_empty());

    // 3. Nanti R4 (Garde du corps), Homme du peuple R1 (+1 DR au R4), Miséreux R2/R4 (+3 Init, +3 PV)
    let mut nanti = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CITES,
        PATH_VOIE_DU_NANTI,
        &rules,
    );
    nanti.base_stats.set(StatCode::PER, 2);
    for r in 2..=4 {
        nanti.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DU_NANTI.to_string(),
            rank: r,
        });
    }
    let nanti_sheet = RulesEngine::compute_sheet(&nanti, &rules).unwrap();
    assert_eq!(nanti_sheet.companions[0].name, "Garde du corps");
    assert_eq!(nanti_sheet.companions[0].initiative.as_deref(), Some("12")); // 10 + 2 PER
    assert_eq!(nanti_sheet.companions[0].hp.as_deref(), Some("4")); // 1 * 4

    let mut misereux = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CITES,
        PATH_VOIE_DU_MISEREUX,
        &rules,
    );
    for r in 2..=4 {
        misereux.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DU_MISEREUX.to_string(),
            rank: r,
        });
    }
    let mis_sheet = RulesEngine::compute_sheet(&misereux, &rules).unwrap();
    assert_eq!(mis_sheet.path_bonus_initiative, 3);
    assert_eq!(mis_sheet.path_bonus_hp, 3);

    let mut peuple = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DE_L_HOMME_DU_PEUPLE,
        &rules,
    );
    for r in 2..=4 {
        peuple.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DE_L_HOMME_DU_PEUPLE.to_string(),
            rank: r,
        });
    }
    let peu_sheet = RulesEngine::compute_sheet(&peuple, &rules).unwrap();
    assert_eq!(peu_sheet.path_bonus_dr, 1);

    // 4. Expert R5 (+1 carac choisie)
    let mut expert = build_historical_wizard_base(
        "nain",
        "guerrier",
        "voie-du-bouclier",
        PATH_VOIE_DES_CAMPAGNES,
        PATH_VOIE_DE_L_EXPERT,
        &rules,
    );
    expert.expert_profession = Some("Forgeron".to_string());
    expert.expert_special_talent = Some("Affûtage (+1 critique)".to_string());
    for r in 2..=5 {
        expert.acquired_abilities.push(AcquiredAbility {
            path_id: PATH_VOIE_DE_L_EXPERT.to_string(),
            rank: r,
        });
    }
    expert
        .path_rank_choices
        .insert(format!("{PATH_VOIE_DE_L_EXPERT}_5"), "opt_for".to_string());
    let exp_sheet = RulesEngine::compute_sheet(&expert, &rules).unwrap();
    assert_eq!(exp_sheet.path_bonus_stats.get(StatCode::FOR), 1);
}
