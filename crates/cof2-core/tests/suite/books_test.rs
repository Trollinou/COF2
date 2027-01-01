use cof2_core::{
    detect_required_books, AcquiredAbility, CharacterRecord, ExtensionBookId, LevelProgressionStep,
    RulesDatabase, RulesEngine, StartingAgeCategory,
};

fn base_record() -> CharacterRecord {
    CharacterRecord {
        id: "test-hero".to_string(),
        level: 1,
        people_id: "demi-elfe".to_string(),
        profile_id: "arquebusier".to_string(),
        stat_array_preset: Some("polyvalent".to_string()),
        starting_age_category: None,
        use_historical_paths: Some(false),
        deity: None,
        selected_path_ids: vec!["voie-du-mage".to_string()],
        acquired_abilities: vec![AcquiredAbility {
            path_id: "voie-du-mage".to_string(),
            rank: 1,
        }],
        secondary_profile_id: None,
        ..Default::default()
    }
}

#[test]
fn base_character_including_voie_du_mage_requires_no_extension_books() {
    let rules = RulesDatabase::global().expect("rules should load");
    let record = base_record();
    assert!(detect_required_books(&record, rules).is_empty());

    let sheet = RulesEngine::compute_sheet(&record, rules).expect("sheet should compute");
    assert!(sheet.required_books.is_empty());
}

#[test]
fn book_manifest_matches_embedded_rules_database() {
    let rules = RulesDatabase::global().expect("rules should load");
    let expected: cof2_core::rules::BookManifest =
        serde_json::from_str(include_str!("../../../../src/data/book-manifest.json"))
            .expect("book-manifest.json should parse");
    let actual = rules.build_book_manifest();
    assert_eq!(actual, expected);

    for (id, item) in &rules.peoples {
        assert!(
            matches!(
                item.source.as_deref(),
                Some("base" | "compagnon" | "atlas" | "couronne")
            ),
            "source invalide pour peuple {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.profiles {
        assert!(
            matches!(
                item.source.as_deref(),
                Some("base" | "compagnon" | "atlas" | "couronne")
            ),
            "source invalide pour profil {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.paths {
        assert!(
            matches!(
                item.source.as_deref(),
                Some("base" | "compagnon" | "atlas" | "couronne")
            ),
            "source invalide pour voie {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.deities {
        assert!(
            matches!(
                item.source.as_str(),
                "base" | "atlas" | "compagnon" | "couronne"
            ),
            "source invalide pour divinité {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.armors {
        assert!(
            matches!(
                item.source.as_deref(),
                Some("base" | "compagnon" | "atlas" | "couronne")
            ),
            "source invalide pour armure {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.weapons {
        assert!(
            matches!(
                item.source.as_deref(),
                Some("base" | "compagnon" | "atlas" | "couronne")
            ),
            "source invalide pour arme {id}: {:?}",
            item.source
        );
    }
}

#[test]
fn base_only_db_detects_extension_books_via_manifest_and_merges_idempotently() {
    let base_db = RulesDatabase::load_embedded_base().expect("base rules should load");
    assert_eq!(base_db.loaded_books.len(), 1);
    assert!(base_db.loaded_books.contains("base"));
    assert!(!base_db.deities.contains_key("abalath"));
    assert!(!base_db.peoples.contains_key("ame-forgee"));

    let mut mephistere_base = base_record();
    mephistere_base.deity = Some("Méphistère".to_string());
    assert!(detect_required_books(&mephistere_base, &base_db).is_empty());

    let mut atlas_by_deity_name = base_record();
    atlas_by_deity_name.deity = Some("Maëdra".to_string());
    assert_eq!(
        detect_required_books(&atlas_by_deity_name, &base_db),
        vec![ExtensionBookId::Atlas]
    );

    let mut compagnon_char = base_record();
    compagnon_char.people_id = "ame-forgee".to_string();
    compagnon_char
        .selected_path_ids
        .push("voie-des-arcanes-exhumes".to_string());
    assert_eq!(
        detect_required_books(&compagnon_char, &base_db),
        vec![ExtensionBookId::Atlas, ExtensionBookId::Compagnon]
    );

    // Vérifie la fusion dynamique idempotente et la parité avec load_embedded().
    let full = RulesDatabase::load_embedded().expect("full rules should load");
    let mut merged = RulesDatabase::load_embedded_base().expect("base rules should load");
    let atlas_deities: Vec<_> =
        serde_json::from_str(include_str!("../../../../src/data/atlas/deities.json"))
            .expect("atlas deities parse");
    let atlas_paths: Vec<_> = serde_json::from_str(include_str!(
        "../../../../src/data/atlas/paths/profile.json"
    ))
    .expect("atlas profile paths parse");
    let pack = cof2_core::rules::BookPackPayload {
        deities: atlas_deities,
        paths: atlas_paths,
        ..Default::default()
    };
    merged
        .merge_pack("atlas", pack.clone())
        .expect("first merge succeeds");
    merged
        .merge_pack("atlas", pack)
        .expect("idempotent second merge succeeds");
    assert!(merged.loaded_books.contains("atlas"));
    assert!(merged.deities.contains_key("abalath"));
    assert_eq!(
        merged.path_owner_profile.get("voie-des-arcanes-exhumes"),
        full.path_owner_profile.get("voie-des-arcanes-exhumes")
    );
}

#[test]
fn detects_each_atlas_feature() {
    let rules = RulesDatabase::global().expect("rules should load");

    let mut point_buy = base_record();
    point_buy.stat_array_preset = Some("achat".to_string());
    assert_eq!(
        detect_required_books(&point_buy, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut legacy_point_buy = base_record();
    legacy_point_buy.stat_array_preset = Some("libre".to_string());
    assert_eq!(
        detect_required_books(&legacy_point_buy, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut age = base_record();
    age.starting_age_category = Some(StartingAgeCategory::Mur);
    assert_eq!(
        detect_required_books(&age, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut historical = base_record();
    historical.use_historical_paths = Some(true);
    assert_eq!(
        detect_required_books(&historical, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut deity = base_record();
    deity.deity = Some("abalath".to_string());
    assert_eq!(
        detect_required_books(&deity, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut opt_path = base_record();
    opt_path
        .selected_path_ids
        .push("voie-des-arcanes-exhumes".to_string());
    assert_eq!(
        detect_required_books(&opt_path, rules),
        vec![ExtensionBookId::Atlas]
    );

    let mut hist_geo = base_record();
    hist_geo.progression_history.push(LevelProgressionStep {
        level: 2,
        selected_path_ids: vec!["voie-des-campagnes".to_string()],
        ..Default::default()
    });
    assert_eq!(
        detect_required_books(&hist_geo, rules),
        vec![ExtensionBookId::Atlas]
    );
}

#[test]
fn detects_each_compagnon_feature() {
    let rules = RulesDatabase::global().expect("rules should load");

    let mut people = base_record();
    people.people_id = "ame-forgee".to_string();
    assert_eq!(
        detect_required_books(&people, rules),
        vec![ExtensionBookId::Compagnon]
    );

    let mut profile = base_record();
    profile.profile_id = "caravanier".to_string();
    assert_eq!(
        detect_required_books(&profile, rules),
        vec![ExtensionBookId::Compagnon]
    );

    let mut hybrid = base_record();
    hybrid.secondary_profile_id = Some("caravanier".to_string());
    assert_eq!(
        detect_required_books(&hybrid, rules),
        vec![ExtensionBookId::Compagnon]
    );

    let mut prestige = base_record();
    prestige.acquired_abilities.push(AcquiredAbility {
        path_id: "voie-de-l-entite".to_string(),
        rank: 1,
    });
    assert_eq!(
        detect_required_books(&prestige, rules),
        vec![ExtensionBookId::Compagnon]
    );

    let mut domain = base_record();
    domain.external_ability_choices.insert(
        "slot-1".to_string(),
        AcquiredAbility {
            path_id: "voie-du-domaine-arcanna".to_string(),
            rank: 1,
        },
    );
    assert_eq!(
        detect_required_books(&domain, rules),
        vec![ExtensionBookId::Compagnon]
    );
}

#[test]
fn detects_both_books_in_canonical_order_on_computed_sheet() {
    let rules = RulesDatabase::global().expect("rules should load");
    let mut record = base_record();
    record.people_id = "ame-forgee".to_string();
    record.stat_array_preset = Some("achat".to_string());

    let sheet = RulesEngine::compute_sheet(&record, rules).expect("sheet should compute");
    assert_eq!(
        sheet.required_books,
        vec![ExtensionBookId::Atlas, ExtensionBookId::Compagnon]
    );
}

#[test]
fn detects_couronne_book_and_combined_kobold_sources() {
    let rules = RulesDatabase::global().expect("rules should load");

    let mut automaton = base_record();
    automaton.people_id = "automaton".to_string();
    assert_eq!(
        detect_required_books(&automaton, rules),
        vec![ExtensionBookId::Couronne]
    );

    let mut kobold_crn = base_record();
    kobold_crn.people_id = "kobold-couronne".to_string();
    assert_eq!(
        detect_required_books(&kobold_crn, rules),
        vec![ExtensionBookId::Couronne]
    );

    let mut kobold_with_crn_path = base_record();
    kobold_with_crn_path.people_id = "kobold".to_string();
    kobold_with_crn_path
        .selected_path_ids
        .push("voie-du-kobold-couronne".to_string());
    assert_eq!(
        detect_required_books(&kobold_with_crn_path, rules),
        vec![ExtensionBookId::Compagnon, ExtensionBookId::Couronne]
    );
}

#[test]
fn couronne_book_check_has_ten_questions_and_rejects_invalid_or_cross_book() {
    let questions = cof2_core::books::get_book_challenge_questions(ExtensionBookId::Couronne);
    assert_eq!(questions.len(), 10);
    assert!(questions.iter().all(|q| q.id.starts_with("couronne-")));

    let wrong = cof2_core::books::verify_book_challenge(
        ExtensionBookId::Couronne,
        &[
            cof2_core::books::BookChallengeAnswer {
                question_id: "couronne-01".to_string(),
                answer: "inconnue".to_string(),
            },
            cof2_core::books::BookChallengeAnswer {
                question_id: "couronne-02".to_string(),
                answer: "0000".to_string(),
            },
        ],
    );
    assert!(!wrong.valid);

    let cross_book = cof2_core::books::verify_book_challenge(
        ExtensionBookId::Couronne,
        &[
            cof2_core::books::BookChallengeAnswer {
                question_id: "atlas-01".to_string(),
                answer: "inconnue".to_string(),
            },
            cof2_core::books::BookChallengeAnswer {
                question_id: "couronne-01".to_string(),
                answer: "inconnue".to_string(),
            },
        ],
    );
    assert!(!cross_book.valid);
}
