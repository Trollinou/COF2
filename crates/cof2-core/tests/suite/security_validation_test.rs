use cof2_core::{
    validate_and_migrate_record, CharacterWeaponInstance, EquipmentTier, RulesDatabase,
    RulesEngine, StatCode, WeaponAmmoConfig, WeaponMagicProperty,
};
use serde_json::{json, Value};

fn rules() -> &'static RulesDatabase {
    RulesDatabase::global().expect("embedded rules should load")
}

#[test]
fn fatal_imports_are_rejected_and_distinct_from_legitimate_migrations() {
    let r = rules();
    let fatal_inputs = [
        json!(null),
        json!([]),
        json!("texte"),
        json!(42),
        json!(true),
        json!({}),
        json!({"name": "mon-paquet", "version": "1.0.0", "scripts": {}}),
    ];

    for input in &fatal_inputs {
        let res = validate_and_migrate_record(input, r);
        assert!(res.is_fatal, "expected fatal for input: {input}");
        assert!(!res.is_valid);
        assert!(!res.warnings.is_empty());
    }

    // Legacy / minimal recognizable COF2 object is migrated (non-fatal) with warnings.
    let legacy = json!({
        "peopleId": "humain",
        "profileId": "guerrier",
        "level": 1
    });
    let res = validate_and_migrate_record(&legacy, r);
    assert!(!res.is_fatal);
    assert!(!res.is_valid); // baseStats missing => warning
    assert!(!res.warnings.is_empty());
}

#[test]
fn rejects_floats_and_out_of_range_integers_with_default_and_warning() {
    let r = rules();
    let forged = json!({
        "peopleId": "humain",
        "profileId": "guerrier",
        "level": 1.9,
        "baseStats": {
            "FOR": 1.5,
            "AGI": 1e300,
            "CON": -1e300,
            "PER": 21,
            "INT": -6,
            "VOL": 20,
            "CHA": -5
        },
        "manualStatBonuses": {
            "FOR": 25,
            "AGI": 20,
            "CON": -20,
            "PER": 1.2
        },
        "racialStatModifiers": {
            "FOR": 11,
            "AGI": -10
        },
        "currentHp": 1001,
        "maxHpBonus": -501,
        "currentDr": -1,
        "currentPc": 201,
        "currentPm": 501,
        "coins": {
            "pc": -5,
            "pa": 1_000_001,
            "po": 1_000_000,
            "pp": 1.5
        },
        "inventory": [
            { "id": "i1", "name": "Torche", "quantity": 10_001 },
            { "id": "i2", "name": "Ration", "quantity": 10_000 }
        ]
    });

    let res = validate_and_migrate_record(&forged, r);
    assert!(!res.is_fatal);
    assert!(!res.is_valid);
    let c = &res.character;

    assert_eq!(c.level, 1);
    // In-bounds kept:
    assert_eq!(c.base_stats.VOL, 20);
    assert_eq!(c.base_stats.CHA, -5);
    assert_eq!(c.manual_stat_bonuses.AGI, 20);
    assert_eq!(c.manual_stat_bonuses.CON, -20);
    assert_eq!(c.coins.po, 1_000_000);
    assert_eq!(c.inventory[1].quantity, 10_000);
    // Out-of-bounds / floats reset:
    assert_eq!(c.manual_stat_bonuses.FOR, 0);
    assert_eq!(c.manual_stat_bonuses.PER, 0);
    assert_eq!(c.max_hp_bonus, 0);
    assert_eq!(c.coins.pc, 0);
    assert_eq!(c.coins.pa, 0);
    assert_eq!(c.coins.pp, 0);
    assert_eq!(c.inventory[0].quantity, 1);
    assert!(c.base_stats.FOR >= -5 && c.base_stats.FOR <= 20);
    assert!(c.base_stats.AGI >= -5 && c.base_stats.AGI <= 20);
    assert!(c.base_stats.CON >= -5 && c.base_stats.CON <= 20);
    assert!(c.base_stats.PER >= -5 && c.base_stats.PER <= 20);
    assert!(c.base_stats.INT >= -5 && c.base_stats.INT <= 20);
}

#[test]
fn validates_nested_magic_items_weapons_armor_and_rules_substructs() {
    let r = rules();
    let payload = json!({
        "peopleId": "humain",
        "profileId": "guerrier",
        "level": 1,
        "baseStats": { "FOR": 2, "AGI": 1, "CON": 1, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0 },
        "weapons": [{
            "id": "w1",
            "weaponRefId": "epee-longue",
            "name": "Épée",
            "damage": "1d8",
            "range": "Contact",
            "category": "contact",
            "bonusAttack": 25,
            "bonusDamage": -21,
            "magicBonus": 99,
            "tier": "magic",
            "ammo": { "kind": "magic", "bonus": -6 },
            "magicProperties": [
                { "kind": "keen", "intensity": 11 },
                { "kind": "parrying", "defenseBonus": 25 },
                { "kind": "custom", "label": "X", "description": "", "magicLevel": 51 }
            ]
        }],
        "equippedArmorCustom": {
            "tier": "magic",
            "magicBonus": 21,
            "properties": [
                { "kind": "substance_resistance", "substance": "Feu", "amount": 101 },
                { "kind": "custom", "label": "Y", "description": "", "magicLevel": -6 }
            ]
        },
        "magicItems": [
            {
                "id": "m1",
                "name": "Baguette",
                "slot": "held",
                "magicLevelOverride": 99,
                "effect": {
                    "category": "wand",
                    "spellName": "Éclair",
                    "spellRank": 9,
                    "maxCharges": 1000,
                    "currentCharges": 999
                }
            },
            {
                "id": "m2",
                "name": "Potion",
                "slot": "none",
                "effect": {
                    "category": "consumable",
                    "kind": "potion",
                    "spellRank": 0,
                    "quantity": 10_001
                }
            },
            {
                "id": "m3",
                "name": "Anneau",
                "slot": "ring",
                "effect": {
                    "category": "power_resource",
                    "resource": "hp",
                    "bonus": 201
                }
            }
        ],
        "magicRules": {
            "setting": "classic",
            "brulepeste": true,
            "brulepesteThresholdOverride": 101
        }
    });

    let res = validate_and_migrate_record(&payload, r);
    assert!(!res.is_fatal);
    assert!(!res.warnings.is_empty());

    let w = &res.character.weapons[0];
    assert_eq!(w.bonus_attack, 0);
    assert_eq!(w.bonus_damage, 0);
    assert_eq!(w.magic_bonus, 0);
    assert_eq!(w.ammo, WeaponAmmoConfig::Magic { bonus: 0 });
    assert_eq!(
        w.magic_properties[0],
        WeaponMagicProperty::Keen { intensity: 1 }
    );
    assert_eq!(
        w.magic_properties[1],
        WeaponMagicProperty::Parrying { defense_bonus: 0 }
    );

    let armor_custom = res
        .character
        .equipped_armor_custom
        .as_ref()
        .expect("armor custom");
    assert_eq!(armor_custom.magic_bonus, 0);

    assert_eq!(res.character.magic_items[0].magic_level_override, None);
    assert_eq!(
        res.character
            .magic_rules
            .as_ref()
            .and_then(|mr| mr.brulepeste_threshold_override),
        None
    );
}

#[test]
fn truncates_oversized_collections_with_warnings() {
    let r = rules();
    let weapons: Vec<Value> = (0..120)
        .map(|i| json!({ "id": format!("w{i}"), "name": "Dague" }))
        .collect();
    let history: Vec<Value> = (0..25)
        .map(|i| json!({ "level": (i % 20) + 1, "hpGain": 5 }))
        .collect();
    let abilities: Vec<Value> = (0..520)
        .map(|_| json!({ "pathId": "voie-du-combat", "rank": 1 }))
        .collect();

    let payload = json!({
        "peopleId": "humain",
        "profileId": "guerrier",
        "level": 20,
        "baseStats": { "FOR": 0, "AGI": 0, "CON": 0, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0 },
        "weapons": weapons,
        "progressionHistory": history,
        "acquiredAbilities": abilities
    });

    let res = validate_and_migrate_record(&payload, r);
    assert!(!res.is_fatal);
    assert_eq!(res.character.weapons.len(), 100);
    assert_eq!(res.character.progression_history.len(), 20);
    assert_eq!(res.character.acquired_abilities.len(), 500);
    assert!(res.warnings.iter().any(|w| w.contains("weapons")));
    assert!(res
        .warnings
        .iter()
        .any(|w| w.contains("progressionHistory")));
    assert!(res.warnings.iter().any(|w| w.contains("acquiredAbilities")));
}

#[test]
fn compute_sheet_saturates_without_panic_on_extreme_i32_values() {
    let r = rules();
    let mut record = cof2_core::engine::creation::default_character_record(r);
    record.level = 20;
    record.base_stats.set(StatCode::FOR, i32::MAX);
    record.base_stats.set(StatCode::AGI, i32::MIN);
    record.base_stats.set(StatCode::CON, i32::MAX);
    record.base_stats.set(StatCode::PER, i32::MAX);
    record.base_stats.set(StatCode::VOL, i32::MAX);
    record.manual_stat_bonuses.set(StatCode::FOR, i32::MAX);
    record.manual_stat_bonuses.set(StatCode::AGI, i32::MIN);
    record.max_hp_bonus = i32::MAX;
    record.level_up_hp_gains = vec![i32::MAX; 20];
    record.weapons.push(CharacterWeaponInstance {
        id: "extreme".to_string(),
        weapon_ref_id: "epee-longue".to_string(),
        name: "Extrême".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        tier: EquipmentTier::Magic,
        magic_bonus: i32::MAX,
        magic_properties: vec![WeaponMagicProperty::Custom {
            label: "X".to_string(),
            description: String::new(),
            magic_level: i32::MAX,
        }],
        ammo: WeaponAmmoConfig::Magic { bonus: i32::MAX },
        is_equipped: true,
        ..CharacterWeaponInstance::default()
    });

    let sheet =
        RulesEngine::compute_sheet(&record, r).expect("should saturate instead of panicking");
    assert_eq!(sheet.max_hp, i32::MAX);
    assert_eq!(sheet.final_stats.FOR, i32::MAX);
}
