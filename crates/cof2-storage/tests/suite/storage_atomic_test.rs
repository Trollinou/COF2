use cof2_core::{CharacterRecord, Coins, StatBlock, StatCode};
use cof2_core::{ExtensionBookId, UnlockedBooksState};
use cof2_storage::{
    CharacterStorage, StorageError, UnlockedBooksStorage, MAX_CHARACTER_FILE_BYTES,
};
use std::collections::HashMap;
use std::fs;
use std::io::ErrorKind;
use std::sync::Arc;
use std::thread;
use tempfile::tempdir;

fn sample_character(id: &str, name: &str, level: u8) -> CharacterRecord {
    let mut base_stats = StatBlock::default();
    base_stats.set(StatCode::FOR, 2);
    base_stats.set(StatCode::AGI, 3);
    base_stats.set(StatCode::CON, 1);
    base_stats.set(StatCode::PER, 2);
    base_stats.set(StatCode::INT, 0);
    base_stats.set(StatCode::VOL, 1);
    base_stats.set(StatCode::CHA, 0);

    CharacterRecord {
        id: id.into(),
        editor: cof2_core::APP_EDITOR.into(),
        version: "0.8.6".into(),
        updated_at: "2026-11-15T12:00:00Z".into(),
        creation_completed: Some(true),
        name: name.into(),
        player_name: "Joueur 2".into(),
        portrait: None,
        sex: "Féminin".into(),
        age: "22".into(),
        starting_age_category: None,
        very_young_bonus: None,
        height: "1m10".into(),
        weight: "35kg".into(),
        physical_traits: "Agile".into(),
        languages: vec!["Runique".into()],
        secondary_talents: vec![],
        background: "Acrobate".into(),
        ideal: "Liberté".into(),
        flaw: "Gourmande".into(),
        notes: "".into(),
        deity: None,
        divine_ability_replaced_path_id: None,
        use_historical_paths: None,
        wild_elf_alias: None,
        expert_profession: None,
        expert_special_talent: None,
        people_id: "halfelin".into(),
        profile_id: "voleur".into(),
        profile_family: None,
        is_hybrid: None,
        secondary_profile_id: None,
        level,
        base_stats,
        stat_array_preset: None,
        racial_stat_choices: vec![],
        racial_stat_modifiers: StatBlock::default(),
        manual_stat_bonuses: StatBlock::default(),
        selected_path_ids: vec![],
        acquired_abilities: vec![],
        path_rank_choices: HashMap::new(),
        external_ability_choices: HashMap::new(),
        human_diversity: None,
        progression_history: vec![],
        current_hp: 12,
        max_hp_bonus: 0,
        level_up_hp_gains: vec![6, 5],
        half_hp_pending: None,
        current_dr: 3,
        current_pc: 3,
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
            pa: 25,
            pc: 10,
            po: 5,
            pp: 0,
        },
    }
}

#[test]
fn test_atomic_save_and_load() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("heros_test.cof2");
    let original = sample_character("hero-persiste-1", "Lidda", 2);

    CharacterStorage::save_atomic(&file_path, &original).expect("Sauvegarde réussie");
    let loaded = CharacterStorage::load(&file_path).expect("Chargement réussi");

    assert_eq!(loaded.id, original.id);
    assert_eq!(loaded.name, original.name);
    assert_eq!(loaded.level, original.level);
    assert_eq!(loaded.coins.pa, 25);
    assert_eq!(loaded.base_stats.get(StatCode::AGI), 3);
}

#[test]
fn test_overwrite_existing_file_leaves_no_temp_files() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("heros_overwrite.cof2");

    let first = sample_character("hero-1", "Lidda", 1);
    CharacterStorage::save_atomic(&file_path, &first).expect("Première sauvegarde");

    let updated = sample_character("hero-1", "Lidda la Vif", 5);
    CharacterStorage::save_atomic(&file_path, &updated).expect("Écrasement réussi");

    let loaded = CharacterStorage::load(&file_path).expect("Chargement réussi");
    assert_eq!(loaded.name, "Lidda la Vif");
    assert_eq!(loaded.level, 5);

    let entries: Vec<String> = fs::read_dir(dir.path())
        .expect("Lecture dossier")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(entries, vec!["heros_overwrite.cof2".to_string()]);
}

#[test]
fn test_backup_created_and_rotated_on_overwrite() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("heros_backup.cof2");
    let backup_path = dir.path().join("heros_backup.cof2.bak");

    let v1 = sample_character("hero-bak", "Kael v1", 1);
    CharacterStorage::save_atomic_with_backup(&file_path, &v1).expect("Sauvegarde initiale");
    assert!(!backup_path.exists(), "Pas de .bak à la création initiale");

    let v2 = sample_character("hero-bak", "Kael v2", 3);
    CharacterStorage::save_atomic_with_backup(&file_path, &v2).expect("Deuxième sauvegarde");
    assert!(
        backup_path.exists(),
        "Le fichier .bak doit être créé lors d'un écrasement"
    );

    let loaded_main = CharacterStorage::load(&file_path).expect("Chargement principal v2");
    let loaded_bak = CharacterStorage::load(&backup_path).expect("Chargement backup v1");
    assert_eq!(loaded_main.name, "Kael v2");
    assert_eq!(loaded_main.level, 3);
    assert_eq!(loaded_bak.name, "Kael v1");
    assert_eq!(loaded_bak.level, 1);

    let v3 = sample_character("hero-bak", "Kael v3", 5);
    CharacterStorage::save_atomic_with_backup(&file_path, &v3).expect("Troisième sauvegarde");

    let loaded_main = CharacterStorage::load(&file_path).expect("Chargement principal v3");
    let loaded_bak = CharacterStorage::load(&backup_path).expect("Chargement backup v2");
    assert_eq!(loaded_main.name, "Kael v3");
    assert_eq!(loaded_main.level, 5);
    assert_eq!(loaded_bak.name, "Kael v2");
    assert_eq!(loaded_bak.level, 3);

    let mut entries: Vec<String> = fs::read_dir(dir.path())
        .expect("Lecture dossier")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    entries.sort();
    assert_eq!(
        entries,
        vec![
            "heros_backup.cof2".to_string(),
            "heros_backup.cof2.bak".to_string()
        ]
    );
}

#[test]
fn test_save_creates_nested_parent_dirs() {
    let dir = tempdir().expect("Création dossier temporaire");
    let nested_path = dir.path().join("a").join("b").join("c").join("hero.cof2");
    let original = sample_character("hero-nested", "Imbriqué", 4);

    CharacterStorage::save_atomic(&nested_path, &original)
        .expect("Création automatique des dossiers parents");
    let loaded = CharacterStorage::load(&nested_path).expect("Chargement réussi");
    assert_eq!(loaded.id, "hero-nested");
    assert_eq!(loaded.level, 4);
}

#[test]
fn test_load_raw_json() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("raw.json");
    let original = sample_character("hero-raw", "Brut", 2);

    CharacterStorage::save_atomic(&file_path, &original).expect("Sauvegarde réussie");
    let raw = CharacterStorage::load_raw_json(&file_path).expect("Chargement JSON brut");
    assert_eq!(raw["id"].as_str(), Some("hero-raw"));
    assert_eq!(raw["level"].as_u64(), Some(2));
}

#[test]
fn test_load_with_utf8_bom() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("bom.cof2");
    let original = sample_character("hero-bom", "Éléonore", 2);
    let json = serde_json::to_vec_pretty(&original).expect("Sérialisation JSON");

    let mut with_bom = Vec::with_capacity(3 + json.len());
    with_bom.extend_from_slice(b"\xEF\xBB\xBF");
    with_bom.extend_from_slice(&json);
    fs::write(&file_path, &with_bom).expect("Écriture avec BOM UTF-8");

    let loaded = CharacterStorage::load(&file_path).expect("Chargement avec BOM UTF-8");
    assert_eq!(loaded.id, "hero-bom");
    assert_eq!(loaded.name, "Éléonore");

    let raw = CharacterStorage::load_raw_json(&file_path).expect("Chargement brut avec BOM UTF-8");
    assert_eq!(raw["id"].as_str(), Some("hero-bom"));
}

#[test]
fn test_load_invalid_record_empty_or_whitespace_id() {
    let dir = tempdir().expect("Création dossier temporaire");

    for (filename, invalid_id) in [("empty_id.cof2", ""), ("whitespace_id.cof2", "   ")] {
        let path = dir.path().join(filename);
        let invalid_record = sample_character(invalid_id, "SansId", 1);
        CharacterStorage::save_atomic(&path, &invalid_record).expect("Écriture JSON");

        let err = CharacterStorage::load(&path).expect_err("ID vide ou blanc doit être rejeté");
        assert!(matches!(err, StorageError::InvalidRecord(_)));
    }
}

#[test]
fn test_load_directory_rejected() {
    let dir = tempdir().expect("Création dossier temporaire");
    let err = CharacterStorage::load(dir.path()).expect_err("Un dossier doit être rejeté");
    assert!(matches!(
        err,
        StorageError::Io(ref io_err) if io_err.kind() == ErrorKind::InvalidInput
    ));
}

#[test]
fn test_load_not_found() {
    let dir = tempdir().expect("Création dossier temporaire");
    let missing = dir.path().join("inexistant.cof2");

    let err = CharacterStorage::load(&missing).expect_err("Doit échouer");
    assert!(matches!(err, StorageError::NotFound(_)));
}

#[test]
fn test_load_invalid_json() {
    let dir = tempdir().expect("Création dossier temporaire");
    let corrupted = dir.path().join("corrompu.cof2");
    fs::write(&corrupted, "{ invalid json").expect("Écriture fichier corrompu");

    let err = CharacterStorage::load(&corrupted).expect_err("Doit échouer");
    assert!(matches!(err, StorageError::Serialization(_)));
}

#[test]
fn test_load_invalid_record_level_zero() {
    let dir = tempdir().expect("Création dossier temporaire");
    let invalid_path = dir.path().join("niveau_zero.cof2");
    let invalid_record = sample_character("hero-zero", "Zero", 0);

    CharacterStorage::save_atomic(&invalid_path, &invalid_record).expect("Écriture JSON");
    let err = CharacterStorage::load(&invalid_path).expect_err("Niveau 0 doit être rejeté");
    assert!(matches!(err, StorageError::InvalidRecord(_)));
}

#[test]
fn test_load_file_too_large() {
    let dir = tempdir().expect("Création dossier temporaire");
    let oversized = dir.path().join("geant.cof2");
    let file = fs::File::create(&oversized).expect("Création fichier");
    file.set_len(MAX_CHARACTER_FILE_BYTES + 1)
        .expect("Dimensionnement sparse file");

    let err = CharacterStorage::load(&oversized).expect_err("Fichier trop volumineux doit échouer");
    assert!(matches!(
        err,
        StorageError::FileTooLarge { size, max }
        if size == MAX_CHARACTER_FILE_BYTES + 1 && max == MAX_CHARACTER_FILE_BYTES
    ));
}

#[test]
fn test_concurrent_atomic_saves() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = Arc::new(dir.path().join("concurrent.cof2"));

    let mut handles = Vec::new();
    for idx in 1..=8u8 {
        let path = Arc::clone(&file_path);
        handles.push(thread::spawn(move || {
            let record = sample_character("hero-concurrent", &format!("Héros {idx}"), idx);
            CharacterStorage::save_atomic(&*path, &record).expect("Sauvegarde concurrente réussie");
        }));
    }

    for handle in handles {
        handle.join().expect("Thread terminé sans panique");
    }

    let loaded = CharacterStorage::load(&*file_path).expect("JSON final valide");
    assert_eq!(loaded.id, "hero-concurrent");
    assert!((1..=8).contains(&loaded.level));

    let temp_files: Vec<String> = fs::read_dir(dir.path())
        .expect("Lecture dossier")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|name| name != "concurrent.cof2")
        .collect();
    assert!(
        temp_files.is_empty(),
        "Aucun fichier temporaire résiduel : {temp_files:?}"
    );
}

#[test]
fn test_concurrent_saves_with_backup() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = Arc::new(dir.path().join("concurrent_bak.cof2"));
    let backup_path = dir.path().join("concurrent_bak.cof2.bak");

    let initial = sample_character("hero-concurrent-bak", "Héros 0", 1);
    CharacterStorage::save_atomic_with_backup(&*file_path, &initial)
        .expect("Sauvegarde initiale réussie");

    let mut handles = Vec::new();
    for idx in 1..=8u8 {
        let path = Arc::clone(&file_path);
        handles.push(thread::spawn(move || {
            let record = sample_character("hero-concurrent-bak", &format!("Héros {idx}"), idx);
            CharacterStorage::save_atomic_with_backup(&*path, &record)
                .expect("Sauvegarde concurrente avec backup réussie");
        }));
    }

    for handle in handles {
        handle.join().expect("Thread terminé sans panique");
    }

    let loaded_main = CharacterStorage::load(&*file_path).expect("JSON principal valide");
    assert_eq!(loaded_main.id, "hero-concurrent-bak");
    assert!((1..=8).contains(&loaded_main.level));

    let loaded_bak = CharacterStorage::load(&backup_path).expect("JSON backup valide");
    assert_eq!(loaded_bak.id, "hero-concurrent-bak");
    assert!((1..=8).contains(&loaded_bak.level));

    let temp_files: Vec<String> = fs::read_dir(dir.path())
        .expect("Lecture dossier")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|name| name != "concurrent_bak.cof2" && name != "concurrent_bak.cof2.bak")
        .collect();
    assert!(
        temp_files.is_empty(),
        "Aucun fichier temporaire résiduel : {temp_files:?}"
    );
}

#[test]
fn test_validate_character_extension() {
    assert!(CharacterStorage::validate_character_extension("heros.cof2").is_ok());
    assert!(CharacterStorage::validate_character_extension("HEROS.COF2").is_ok());
    assert!(CharacterStorage::validate_character_extension("/tmp/heros.json").is_ok());

    assert!(matches!(
        CharacterStorage::validate_character_extension("malware.exe"),
        Err(StorageError::InvalidExtension(_))
    ));
    assert!(matches!(
        CharacterStorage::validate_character_extension("sans_extension"),
        Err(StorageError::InvalidExtension(_))
    ));
}

#[test]
fn test_unlocked_books_storage_round_trip_and_monotone_merge() {
    let dir = tempdir().expect("Création dossier temporaire");
    let file_path = dir.path().join("config").join("unlocked-books.json");

    let initial = UnlockedBooksStorage::load(&file_path).expect("Chargement absent -> défaut");
    assert_eq!(initial, UnlockedBooksState::default());

    let no_write = UnlockedBooksStorage::merge_and_save(&file_path, UnlockedBooksState::default())
        .expect("Merge vide");
    assert_eq!(no_write, UnlockedBooksState::default());
    assert!(!file_path.exists());

    let saved = UnlockedBooksStorage::unlock_and_save(&file_path, ExtensionBookId::Atlas)
        .expect("Déverrouillage Atlas");
    assert_eq!(
        saved,
        UnlockedBooksState {
            atlas: true,
            compagnon: false,
            couronne: false,
        }
    );

    let loaded = UnlockedBooksStorage::load(&file_path).expect("Rechargement disque");
    assert_eq!(loaded, saved);

    let downgraded_attempt =
        UnlockedBooksStorage::merge_and_save(&file_path, UnlockedBooksState::default())
            .expect("Merge ne doit jamais rétrograder");
    assert_eq!(downgraded_attempt, saved);

    let merged = UnlockedBooksStorage::merge_and_save(
        &file_path,
        UnlockedBooksState {
            atlas: false,
            compagnon: true,
            couronne: true,
        },
    )
    .expect("Merge Compagnon et Couronne");
    assert_eq!(
        merged,
        UnlockedBooksState {
            atlas: true,
            compagnon: true,
            couronne: true,
        }
    );
    assert_eq!(
        UnlockedBooksStorage::load(&file_path).expect("Rechargement final"),
        merged
    );
}

#[test]
fn save_atomic_always_stamps_export_metadata() {
    let dir = tempdir().expect("tempdir");
    for incoming_editor in ["", "Roll20"] {
        let file_path = dir.path().join(format!(
            "hero_{}.cof2",
            if incoming_editor.is_empty() {
                "empty"
            } else {
                incoming_editor
            }
        ));
        let mut record = sample_character("hero-editor", "Aldric", 2);
        record.editor = incoming_editor.into();
        record.version = "0.9.16".into();

        CharacterStorage::save_atomic(&file_path, &record).expect("save_atomic");
        let raw = fs::read_to_string(&file_path).expect("read saved file");
        let parsed: serde_json::Value = serde_json::from_str(&raw).expect("parse saved JSON");
        assert_eq!(parsed["editor"], cof2_core::APP_EDITOR);
        assert_eq!(parsed["version"], cof2_core::APP_VERSION);
    }
}
