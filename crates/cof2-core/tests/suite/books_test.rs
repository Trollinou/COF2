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
            matches!(item.source.as_deref(), Some("base" | "compagnon" | "atlas")),
            "source invalide pour peuple {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.profiles {
        assert!(
            matches!(item.source.as_deref(), Some("base" | "compagnon" | "atlas")),
            "source invalide pour profil {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.paths {
        assert!(
            matches!(item.source.as_deref(), Some("base" | "compagnon" | "atlas")),
            "source invalide pour voie {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.deities {
        assert!(
            matches!(item.source.as_str(), "base" | "atlas" | "compagnon"),
            "source invalide pour divinité {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.armors {
        assert!(
            matches!(item.source.as_deref(), Some("base" | "compagnon" | "atlas")),
            "source invalide pour armure {id}: {:?}",
            item.source
        );
    }
    for (id, item) in &rules.weapons {
        assert!(
            matches!(item.source.as_deref(), Some("base" | "compagnon" | "atlas")),
            "source invalide pour arme {id}: {:?}",
            item.source
        );
    }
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
