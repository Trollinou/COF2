use cof2_core::books::{detect_required_books, ExtensionBookId};
use cof2_core::engine::creation::default_character_record;
use cof2_core::models::{
    ArmorCustomization, CharacterWeaponInstance, DefenseMagicProperty, EquipmentSlot,
    EquipmentTier, GrimoireSchool, GrimoireSpellEntry, MagicItem, MagicItemEffect,
    MagicResourceTarget, MagicRulesConfig, MagicSetting, StatCode, WeaponAmmoConfig,
    WeaponCategory, WeaponMagicProperty, WeaponQualityTarget, WeaponWieldMode,
};
use cof2_core::{validate_and_migrate_record, RulesDatabase, RulesEngine};

fn base_char() -> (cof2_core::CharacterRecord, &'static RulesDatabase) {
    let rules = RulesDatabase::global().expect("rules database");
    let mut rec = default_character_record(rules);
    rec.level = 6;
    rec.equipped_armor_id = Some("chemise-mailles".to_string()); // DEF +4, AGI max +4, base penalty -4
    rec.equipped_shield_id = None;
    rec.equipped_armor_custom = None;
    rec.equipped_shield_custom = None;
    rec.weapons = Vec::new();
    rec.magic_items = Vec::new();
    rec.magic_rules = None;
    (rec, rules)
}

#[test]
fn quality_weapon_and_armor_reduce_penalty_without_magic_level() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_custom = Some(ArmorCustomization {
        tier: EquipmentTier::Quality,
        ..ArmorCustomization::default()
    });
    rec.weapons.push(CharacterWeaponInstance {
        id: "w_q".to_string(),
        weapon_ref_id: "epee-longue".to_string(),
        name: "Épée longue de qualité".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        category: WeaponCategory::Contact,
        tier: EquipmentTier::Quality,
        quality_target: WeaponQualityTarget::Attack,
        ..CharacterWeaponInstance::default()
    });

    let sheet = RulesEngine::compute_sheet(&rec, rules).expect("compute sheet");
    assert_eq!(sheet.base_armor_penalty, 4);
    assert_eq!(sheet.armor_penalty, 3);
    assert_eq!(sheet.magic_summary.total_magic_level, 0);

    let w_info = &sheet.computed_weapons[0];
    assert_eq!(w_info.magic_level, 0);
    assert_eq!(w_info.atk_bonus, sheet.attacks.contact + 1);
    assert_eq!(w_info.quality_label.as_deref(), Some("Qualité (+1 ATQ)"));
}

#[test]
fn armor_and_shield_non_stacking_keeps_penalty_reduction_and_optional_crit_rd() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_custom = Some(ArmorCustomization {
        tier: EquipmentTier::Magic,
        magic_bonus: 1,
        ..ArmorCustomization::default()
    });
    rec.equipped_shield_id = Some("grand-bouclier".to_string());
    rec.equipped_shield_custom = Some(ArmorCustomization {
        tier: EquipmentTier::Magic,
        magic_bonus: 2,
        ..ArmorCustomization::default()
    });
    rec.magic_rules = Some(MagicRulesConfig {
        setting: MagicSetting::Classic,
        shield_overflow_crit_rd: true,
        brulepeste: false,
        brulepeste_threshold_override: None,
    });

    let sheet = RulesEngine::compute_sheet(&rec, rules).expect("compute sheet");
    assert_eq!(sheet.magic_bonus_defense, 2);
    assert_eq!(sheet.armor_penalty, 3); // -4 base reduced by armor's +1 magic
    assert_eq!(sheet.magic_summary.shield_overflow_crit_rd, 1);
    assert_eq!(sheet.magic_summary.superseded_bonuses.len(), 1);
    assert_eq!(
        sheet.magic_summary.superseded_bonuses[0].superseded_value,
        1
    );
}

#[test]
fn parrying_weapon_stacks_with_armor_magic_defense() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_custom = Some(ArmorCustomization {
        tier: EquipmentTier::Magic,
        magic_bonus: 2,
        ..ArmorCustomization::default()
    });
    rec.weapons.push(CharacterWeaponInstance {
        id: "w_parry".to_string(),
        weapon_ref_id: "epee-longue".to_string(),
        name: "Épée de parade +2".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        category: WeaponCategory::Contact,
        tier: EquipmentTier::Magic,
        magic_bonus: 0,
        magic_properties: vec![WeaponMagicProperty::Parrying { defense_bonus: 2 }],
        ..CharacterWeaponInstance::default()
    });

    let sheet = RulesEngine::compute_sheet(&rec, rules).expect("compute sheet");
    assert_eq!(sheet.magic_bonus_defense, 2);
    assert_eq!(sheet.parrying_bonus_defense, 2);
    assert_eq!(sheet.computed_weapons[0].magic_level, 2);
    assert_eq!(sheet.magic_summary.total_magic_level, 4);
}

#[test]
fn indirect_stat_bonus_stacks_with_magic_weapon_and_non_stacking_same_stat() {
    let (mut rec, rules) = base_char();
    rec.magic_items.push(MagicItem {
        id: "belt1".to_string(),
        name: "Ceinture de force +1".to_string(),
        slot: EquipmentSlot::Waist,
        equipped: true,
        identified: true,
        magic_level_override: None,
        notes: None,
        effect: MagicItemEffect::PowerStat {
            stat: StatCode::FOR,
            bonus: 1,
        },
    });
    rec.magic_items.push(MagicItem {
        id: "belt2".to_string(),
        name: "Gantelets de force +2".to_string(),
        slot: EquipmentSlot::Hands,
        equipped: true,
        identified: true,
        magic_level_override: None,
        notes: None,
        effect: MagicItemEffect::PowerStat {
            stat: StatCode::FOR,
            bonus: 2,
        },
    });
    rec.weapons.push(CharacterWeaponInstance {
        id: "w_mag".to_string(),
        weapon_ref_id: "epee-longue".to_string(),
        name: "Épée +2".to_string(),
        damage: "1d8".to_string(),
        range: "Contact".to_string(),
        category: WeaponCategory::Contact,
        tier: EquipmentTier::Magic,
        magic_bonus: 2,
        ..CharacterWeaponInstance::default()
    });

    let base_rec = {
        let mut r = rec.clone();
        r.magic_items.clear();
        r.weapons.clear();
        r
    };
    let base_sheet = RulesEngine::compute_sheet(&base_rec, rules).expect("base");
    let classic = RulesEngine::compute_sheet(&rec, rules).expect("classic");
    assert_eq!(classic.magic_bonus_stats.FOR, 2);
    assert_eq!(
        classic.computed_weapons[0].atk_bonus,
        base_sheet.attacks.contact + 2 + 2
    );
    assert!(classic
        .magic_summary
        .superseded_bonuses
        .iter()
        .any(|s| s.parameter == "FOR" && s.superseded_value == 1));

    rec.magic_rules = Some(MagicRulesConfig {
        setting: MagicSetting::HighFantasy,
        ..MagicRulesConfig::default()
    });
    let high = RulesEngine::compute_sheet(&rec, rules).expect("high");
    assert_eq!(high.magic_bonus_stats.FOR, 3);
}

#[test]
fn ranged_weapon_and_ammo_rules_classic_and_high_fantasy() {
    let (mut rec, rules) = base_char();
    rec.weapons.push(CharacterWeaponInstance {
        id: "bow_q".to_string(),
        weapon_ref_id: "arc-court".to_string(),
        name: "Arc court qualité".to_string(),
        damage: "1d6".to_string(),
        range: "30 m".to_string(),
        category: WeaponCategory::Distance,
        tier: EquipmentTier::Quality,
        quality_target: WeaponQualityTarget::Attack,
        ammo: WeaponAmmoConfig::Quality,
        ..CharacterWeaponInstance::default()
    });
    rec.weapons.push(CharacterWeaponInstance {
        id: "bow_m".to_string(),
        weapon_ref_id: "arc-long".to_string(),
        name: "Arc long +2".to_string(),
        damage: "1d8".to_string(),
        range: "50 m".to_string(),
        category: WeaponCategory::Distance,
        tier: EquipmentTier::Magic,
        magic_bonus: 2,
        ammo: WeaponAmmoConfig::Magic { bonus: 4 },
        ..CharacterWeaponInstance::default()
    });

    let classic = RulesEngine::compute_sheet(&rec, rules).expect("classic");
    let w_q = &classic.computed_weapons[0];
    assert_eq!(w_q.atk_bonus, classic.attacks.distance + 1);
    assert_eq!(w_q.dm_bonus, "+ 1");

    let w_m = &classic.computed_weapons[1];
    assert_eq!(w_m.atk_bonus, classic.attacks.distance + 4);
    assert_eq!(w_m.dm_bonus, "+ 4");
    assert_eq!(w_m.effective_range, "70 m");

    rec.magic_rules = Some(MagicRulesConfig {
        setting: MagicSetting::HighFantasy,
        ..MagicRulesConfig::default()
    });
    let high = RulesEngine::compute_sheet(&rec, rules).expect("high");
    let w_m_high = &high.computed_weapons[1];
    assert_eq!(w_m_high.atk_bonus, high.attacks.distance + 6);
    assert_eq!(w_m_high.dm_bonus, "+ 6");
    assert_eq!(w_m_high.effective_range, "50 m");
}

#[test]
fn versatile_doubled_properties_and_mobile_armor() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_custom = Some(ArmorCustomization {
        tier: EquipmentTier::Magic,
        magic_bonus: 1,
        properties: vec![
            DefenseMagicProperty::Mobile,
            DefenseMagicProperty::SuperiorDefenseRd,
            DefenseMagicProperty::DefenseRd,
        ],
        ..ArmorCustomization::default()
    });
    rec.weapons.push(CharacterWeaponInstance {
        id: "bastard".to_string(),
        weapon_ref_id: "epee-batarde".to_string(),
        name: "Épée bâtarde +2 de feu intense".to_string(),
        damage: "1d8 / 1d12".to_string(),
        range: "Contact".to_string(),
        category: WeaponCategory::Contact,
        wield_mode: WeaponWieldMode::TwoHands,
        tier: EquipmentTier::Magic,
        magic_bonus: 2,
        magic_properties: vec![
            WeaponMagicProperty::Elemental {
                element: "Feu".to_string(),
                intensity: 2,
            },
            WeaponMagicProperty::Keen { intensity: 2 },
        ],
        ..CharacterWeaponInstance::default()
    });

    let sheet = RulesEngine::compute_sheet(&rec, rules).expect("compute");
    assert_eq!(sheet.armor_penalty, 0); // -4 -1 -4 clamped at 0
    assert_eq!(sheet.magic_summary.armor_magic_level, 4); // +1 + 1 (Mobile) + 2 (SuperiorRd only)
    assert!(!sheet.magic_summary.property_warnings.is_empty());

    let w = &sheet.computed_weapons[0];
    assert_eq!(w.effective_damage, "1d12");
    assert_eq!(w.magic_level, 8); // +2 + 4 (Feu x2) + 2 (Keen x2)
    assert_eq!(w.crit_min, 18);
}

#[test]
fn magic_level_formulas_slots_brulepeste_and_books_detection() {
    let (mut rec, rules) = base_char();
    rec.level = 4; // Classic limit = 4
    rec.magic_items = vec![
        MagicItem {
            id: "wand_small".to_string(),
            name: "Baguette courte".to_string(),
            slot: EquipmentSlot::Held,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Wand {
                spell_name: "Boule de feu".to_string(),
                spell_rank: 3,
                max_charges: 20,
                current_charges: 20,
                command_word: None,
            },
        },
        MagicItem {
            id: "wand_big".to_string(),
            name: "Baguette longue".to_string(),
            slot: EquipmentSlot::Held,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Wand {
                spell_name: "Boule de feu".to_string(),
                spell_rank: 3,
                max_charges: 35,
                current_charges: 35,
                command_word: None,
            },
        },
        MagicItem {
            id: "grimoire".to_string(),
            name: "Grimoire des illusions".to_string(),
            slot: EquipmentSlot::None,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Grimoire {
                school: GrimoireSchool::Profane,
                spells: (1..=5)
                    .map(|rank| GrimoireSpellEntry {
                        name: format!("Sort {rank}"),
                        rank,
                        uses_per_day: 1,
                        remaining_uses: 1,
                    })
                    .collect(),
            },
        },
        MagicItem {
            id: "ring1".to_string(),
            name: "Anneau 1".to_string(),
            slot: EquipmentSlot::Ring,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::PowerResource {
                resource: MagicResourceTarget::Hp,
                bonus: 6,
            },
        },
        MagicItem {
            id: "ring2".to_string(),
            name: "Anneau 2".to_string(),
            slot: EquipmentSlot::Ring,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Skill {
                skill_label: "Discrétion".to_string(),
                skill_bonus: 5,
            },
        },
        MagicItem {
            id: "ring3".to_string(),
            name: "Anneau 3".to_string(),
            slot: EquipmentSlot::Ring,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Skill {
                skill_label: "Détection".to_string(),
                skill_bonus: 5,
            },
        },
        MagicItem {
            id: "gloves".to_string(),
            name: "Gantelets".to_string(),
            slot: EquipmentSlot::Hands,
            equipped: true,
            identified: true,
            magic_level_override: None,
            notes: None,
            effect: MagicItemEffect::Skill {
                skill_label: "Escalade".to_string(),
                skill_bonus: 5,
            },
        },
    ];
    rec.magic_rules = Some(MagicRulesConfig {
        setting: MagicSetting::Classic,
        shield_overflow_crit_rd: false,
        brulepeste: true,
        brulepeste_threshold_override: None,
    });

    let base_rec = {
        let mut r = rec.clone();
        r.magic_items.clear();
        r
    };
    let base_sheet = RulesEngine::compute_sheet(&base_rec, rules).expect("base");
    let sheet = RulesEngine::compute_sheet(&rec, rules).expect("sheet");

    assert_eq!(
        sheet.magic_summary.item_magic_levels.get("wand_small"),
        Some(&1)
    );
    assert_eq!(
        sheet.magic_summary.item_magic_levels.get("wand_big"),
        Some(&3)
    );
    assert_eq!(
        sheet.magic_summary.item_magic_levels.get("grimoire"),
        Some(&5)
    );
    assert_eq!(sheet.magic_summary.item_magic_levels.get("ring1"), Some(&2)); // ceil(6/5)
    assert_eq!(sheet.magic_summary.slot_warnings.len(), 2); // >2 rings + ring & hands
    assert_eq!(sheet.magic_summary.total_magic_level, 14); // 1+3+5+2+1+1+1
    assert_eq!(sheet.magic_summary.brulepeste_penalty, 10); // 14 - 4
                                                            // Brûlepeste MUST NOT modify attacks!
    assert_eq!(sheet.attacks.contact, base_sheet.attacks.contact);
    assert_eq!(sheet.attacks.distance, base_sheet.attacks.distance);
    assert!(sheet
        .situational_notes
        .iter()
        .any(|n| n.contains("Brûlepeste")));

    assert!(detect_required_books(&rec, rules).is_empty());
    rec.magic_rules = Some(MagicRulesConfig {
        setting: MagicSetting::HighFantasy,
        ..MagicRulesConfig::default()
    });
    assert_eq!(
        detect_required_books(&rec, rules),
        vec![ExtensionBookId::Atlas]
    );
}

#[test]
fn braces_of_defense_replace_armor_only_when_better() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_id = None;
    rec.magic_items.push(MagicItem {
        id: "bracelets".to_string(),
        name: "Bracelets de défense +3".to_string(),
        slot: EquipmentSlot::Hands,
        equipped: true,
        identified: true,
        magic_level_override: None,
        notes: None,
        effect: MagicItemEffect::Defense {
            defense_bonus: 3,
            replaces_armor_def: true,
            properties: Vec::new(),
        },
    });
    let no_armor = RulesEngine::compute_sheet(&rec, rules).expect("no armor");
    assert_eq!(no_armor.armor_defense, 0);
    assert_eq!(no_armor.magic_bonus_defense, 3);

    rec.equipped_armor_id = Some("chemise-mailles".to_string()); // DEF +4 > +3
    let with_armor = RulesEngine::compute_sheet(&rec, rules).expect("with armor");
    assert_eq!(with_armor.armor_defense, 4);
    assert_eq!(with_armor.magic_bonus_defense, 0);
    assert_eq!(with_armor.magic_summary.superseded_bonuses.len(), 1);
}

#[test]
fn leather_armor_magic_plus_two_json_round_trip_and_map_restore() {
    let (mut rec, rules) = base_char();
    rec.equipped_armor_id = Some("cuir-simple".to_string());
    let base_sheet = RulesEngine::compute_sheet(&rec, rules).expect("base");

    let custom: ArmorCustomization = serde_json::from_str(
        r#"{"customName":null,"tier":"magic","magicBonus":2,"properties":[],"identified":true,"notes":null}"#,
    )
    .expect("deserialize panel json");
    rec.equipped_armor_custom = Some(custom.clone());

    let magic_sheet = RulesEngine::compute_sheet(&rec, rules).expect("magic");
    assert_eq!(magic_sheet.magic_bonus_defense, 2);
    assert_eq!(magic_sheet.defense, base_sheet.defense + 2);
    assert_eq!(magic_sheet.armor_penalty, 0); // cuir-simple base -2 reduced by +2

    // Restoration from armor_customizations when equipped_armor_custom is cleared
    rec.armor_customizations
        .insert("cuir-simple".to_string(), custom);
    rec.equipped_armor_custom = None;
    let restored_sheet = RulesEngine::compute_sheet(&rec, rules).expect("restored");
    assert_eq!(restored_sheet.magic_bonus_defense, 2);
    assert_eq!(restored_sheet.defense, base_sheet.defense + 2);
}

#[test]
fn legacy_cof2_json_without_magic_fields_migrates_cleanly() {
    let rules = RulesDatabase::global().expect("rules");
    let legacy_json = serde_json::json!({
        "id": "legacy_1",
        "name": "Ancien Héros",
        "peopleId": "humain",
        "profileId": "guerrier",
        "level": 1,
        "coins": { "po": 5, "pa": 10, "pc": 2 },
        "weapons": [{
            "id": "w1",
            "weaponRefId": "epee-longue",
            "name": "Épée longue",
            "damage": "1d8",
            "range": "Contact",
            "category": "contact"
        }]
    });
    let res = validate_and_migrate_record(&legacy_json, rules);
    assert_eq!(res.character.coins.pp, 0);
    assert!(res.character.magic_items.is_empty());
    assert!(res.character.weapons[0].is_equipped);
}
