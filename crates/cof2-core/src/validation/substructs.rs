use super::numbers::{
    as_strict_u8_in_range, cap_slice, read_i32_or_warn, read_opt_i32_or_warn, read_opt_u8_or_warn,
    read_u16_or_warn, read_u8_or_warn, BRULEPESTE_THRESHOLD_MAX, BRULEPESTE_THRESHOLD_MIN,
    COMBAT_BONUS_MAX, COMBAT_BONUS_MIN, HP_GAIN_MAX, HP_GAIN_MIN, INTENSITY_MAX, INTENSITY_MIN,
    LEVEL_MAX, LEVEL_MIN, MAGIC_BONUS_MAX, MAGIC_BONUS_MIN, MAGIC_LEVEL_MAX, MAGIC_LEVEL_MIN,
    MANUAL_STAT_MAX, MANUAL_STAT_MIN, MAX_LEN_HISTORY, MAX_LEN_INNER_LIST, MAX_LEN_LARGE_LIST,
    MAX_LEN_SMALL_LIST, POWER_RESOURCE_MAX, POWER_RESOURCE_MIN, QTY_MAX, QTY_MIN, RANK_MAX,
    RANK_MIN, SUBSTANCE_RES_MAX, SUBSTANCE_RES_MIN, USES_PER_DAY_MAX, USES_PER_DAY_MIN,
    WAND_CHARGES_MAX, WAND_CHARGES_MIN,
};
use super::{as_str_or, is_safe_key};
use crate::engine::stats::parse_stat;
use crate::models::{
    AcquiredAbility, ArmorCustomization, CharacterWeaponInstance, ConsumableKind,
    DefenseMagicProperty, EquipmentSlot, EquipmentTier, GrimoireSchool, GrimoireSpellEntry,
    LevelProgressionStep, MagicItem, MagicItemEffect, MagicResourceTarget, MagicRulesConfig,
    MagicSetting, StatCode, WeaponAmmoConfig, WeaponCategory, WeaponMagicProperty,
    WeaponQualityTarget, WeaponWieldMode,
};
use serde_json::{Map, Value};
use std::collections::HashMap;

fn parse_weapon_ammo(val: Option<&Value>, warnings: &mut Vec<String>) -> WeaponAmmoConfig {
    let Some(obj) = val.and_then(Value::as_object) else {
        if val.is_some_and(|v| !v.is_null()) {
            warnings.push("Munitions d'arme invalides, réinitialisées à standard.".to_string());
        }
        return WeaponAmmoConfig::Standard;
    };
    match obj.get("kind").and_then(Value::as_str) {
        Some("quality") => WeaponAmmoConfig::Quality,
        Some("magic") => WeaponAmmoConfig::Magic {
            bonus: read_i32_or_warn(
                obj.get("bonus"),
                MAGIC_BONUS_MIN,
                MAGIC_BONUS_MAX,
                0,
                "Bonus magique des munitions",
                warnings,
            ),
        },
        Some("standard") | None => WeaponAmmoConfig::Standard,
        Some(_) => {
            warnings.push("Type de munitions inconnu, réinitialisé à standard.".to_string());
            WeaponAmmoConfig::Standard
        }
    }
}

fn parse_weapon_magic_property(
    val: &Value,
    warnings: &mut Vec<String>,
) -> Option<WeaponMagicProperty> {
    let obj = val.as_object()?;
    match obj.get("kind").and_then(Value::as_str)? {
        "keen" => Some(WeaponMagicProperty::Keen {
            intensity: read_u8_or_warn(
                obj.get("intensity"),
                INTENSITY_MIN,
                INTENSITY_MAX,
                1,
                "Intensité (Aiguisée)",
                warnings,
            ),
        }),
        "elemental" => Some(WeaponMagicProperty::Elemental {
            element: as_str_or(obj.get("element"), ""),
            intensity: read_u8_or_warn(
                obj.get("intensity"),
                INTENSITY_MIN,
                INTENSITY_MAX,
                1,
                "Intensité (Élémentaire)",
                warnings,
            ),
        }),
        "bane" => Some(WeaponMagicProperty::Bane {
            target: as_str_or(obj.get("target"), ""),
            intensity: read_u8_or_warn(
                obj.get("intensity"),
                INTENSITY_MIN,
                INTENSITY_MAX,
                1,
                "Intensité (Fléau)",
                warnings,
            ),
        }),
        "parrying" => Some(WeaponMagicProperty::Parrying {
            defense_bonus: read_i32_or_warn(
                obj.get("defenseBonus"),
                COMBAT_BONUS_MIN,
                COMBAT_BONUS_MAX,
                0,
                "Bonus de défense (Parade)",
                warnings,
            ),
        }),
        "custom" => Some(WeaponMagicProperty::Custom {
            label: as_str_or(obj.get("label"), ""),
            description: as_str_or(obj.get("description"), ""),
            magic_level: read_i32_or_warn(
                obj.get("magicLevel"),
                MAGIC_LEVEL_MIN,
                MAGIC_LEVEL_MAX,
                0,
                "Niveau de magie (propriété d'arme)",
                warnings,
            ),
        }),
        _ => {
            warnings.push("Propriété magique d'arme inconnue, ignorée.".to_string());
            None
        }
    }
}

fn parse_weapon_magic_properties(
    val: Option<&Value>,
    warnings: &mut Vec<String>,
) -> Vec<WeaponMagicProperty> {
    let Some(arr) = val.and_then(Value::as_array) else {
        if val.is_some_and(|v| !v.is_null()) {
            warnings.push("Propriétés magiques d'arme invalides, ignorées.".to_string());
        }
        return Vec::new();
    };
    cap_slice(arr, MAX_LEN_INNER_LIST, "magicProperties", warnings)
        .iter()
        .filter_map(|v| {
            let parsed = parse_weapon_magic_property(v, warnings);
            if parsed.is_none() {
                warnings.push("Propriété magique d'arme malformée, ignorée.".to_string());
            }
            parsed
        })
        .collect()
}

fn parse_weapon_enum<T: serde::de::DeserializeOwned + Default>(
    val: Option<&Value>,
    label: &str,
    warnings: &mut Vec<String>,
) -> T {
    let Some(v) = val else {
        return T::default();
    };
    if v.is_null() {
        return T::default();
    }
    serde_json::from_value(v.clone()).unwrap_or_else(|_| {
        warnings.push(format!("{label} invalide, valeur par défaut appliquée."));
        T::default()
    })
}

pub(crate) fn migrate_weapons(
    raw: &Map<String, Value>,
    default_weapons: &[CharacterWeaponInstance],
    warnings: &mut Vec<String>,
) -> Vec<CharacterWeaponInstance> {
    let Some(arr) = raw.get("weapons").and_then(Value::as_array) else {
        if raw.get("weapons").is_some_and(|v| !v.is_null()) {
            warnings.push("Liste d'armes invalide, réinitialisée.".to_string());
        }
        return default_weapons.to_vec();
    };
    cap_slice(arr, MAX_LEN_SMALL_LIST, "weapons", warnings)
        .iter()
        .enumerate()
        .filter_map(|(idx, item)| {
            let Some(w) = item.as_object() else {
                warnings.push("Entrée d'arme malformée, ignorée.".to_string());
                return None;
            };
            let category = if w.get("category").and_then(Value::as_str) == Some("distance") {
                WeaponCategory::Distance
            } else {
                WeaponCategory::Contact
            };
            let attack_stat_used = w
                .get("attackStatUsed")
                .and_then(Value::as_str)
                .and_then(|s| parse_stat(s).ok());
            Some(CharacterWeaponInstance {
                id: as_str_or(w.get("id"), &format!("w_{}", idx + 1)),
                weapon_ref_id: as_str_or(w.get("weaponRefId"), "mains-nues"),
                name: as_str_or(w.get("name"), "Arme inconnue"),
                damage: as_str_or(w.get("damage"), "1d4"),
                range: as_str_or(w.get("range"), "Contact"),
                category,
                bonus_attack: read_i32_or_warn(
                    w.get("bonusAttack"),
                    COMBAT_BONUS_MIN,
                    COMBAT_BONUS_MAX,
                    0,
                    "Bonus d'attaque d'arme",
                    warnings,
                ),
                bonus_damage: read_i32_or_warn(
                    w.get("bonusDamage"),
                    COMBAT_BONUS_MIN,
                    COMBAT_BONUS_MAX,
                    0,
                    "Bonus de dégâts d'arme",
                    warnings,
                ),
                requires_two_hands: w
                    .get("requiresTwoHands")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
                attack_stat_used,
                attack_stat_source: w
                    .get("attackStatSource")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
                is_equipped: w.get("isEquipped").and_then(Value::as_bool).unwrap_or(true),
                wield_mode: parse_weapon_enum::<WeaponWieldMode>(
                    w.get("wieldMode"),
                    "Mode de prise d'arme",
                    warnings,
                ),
                tier: parse_weapon_enum::<EquipmentTier>(w.get("tier"), "Palier d'arme", warnings),
                quality_target: parse_weapon_enum::<WeaponQualityTarget>(
                    w.get("qualityTarget"),
                    "Cible de qualité d'arme",
                    warnings,
                ),
                magic_bonus: read_i32_or_warn(
                    w.get("magicBonus"),
                    MAGIC_BONUS_MIN,
                    MAGIC_BONUS_MAX,
                    0,
                    "Bonus magique d'arme",
                    warnings,
                ),
                magic_properties: parse_weapon_magic_properties(w.get("magicProperties"), warnings),
                ammo: parse_weapon_ammo(w.get("ammo"), warnings),
                identified: w.get("identified").and_then(Value::as_bool).unwrap_or(true),
                notes: w
                    .get("notes")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
            })
        })
        .collect()
}

fn parse_defense_magic_property(
    val: &Value,
    warnings: &mut Vec<String>,
) -> Option<DefenseMagicProperty> {
    let obj = val.as_object()?;
    match obj.get("kind").and_then(Value::as_str)? {
        "free_action" => Some(DefenseMagicProperty::FreeAction),
        "defense_rd" => Some(DefenseMagicProperty::DefenseRd),
        "superior_defense_rd" => Some(DefenseMagicProperty::SuperiorDefenseRd),
        "mobile" => Some(DefenseMagicProperty::Mobile),
        "swimming" => Some(DefenseMagicProperty::Swimming),
        "shadow" => Some(DefenseMagicProperty::Shadow),
        "protection" => Some(DefenseMagicProperty::Protection),
        "magic_resistance" => Some(DefenseMagicProperty::MagicResistance),
        "substance_resistance" => Some(DefenseMagicProperty::SubstanceResistance {
            substance: as_str_or(obj.get("substance"), ""),
            amount: read_i32_or_warn(
                obj.get("amount"),
                SUBSTANCE_RES_MIN,
                SUBSTANCE_RES_MAX,
                0,
                "Résistance à la substance",
                warnings,
            ),
        }),
        "custom" => Some(DefenseMagicProperty::Custom {
            label: as_str_or(obj.get("label"), ""),
            description: as_str_or(obj.get("description"), ""),
            magic_level: read_i32_or_warn(
                obj.get("magicLevel"),
                MAGIC_LEVEL_MIN,
                MAGIC_LEVEL_MAX,
                0,
                "Niveau de magie (propriété de défense)",
                warnings,
            ),
        }),
        _ => None,
    }
}

fn parse_defense_properties(
    val: Option<&Value>,
    warnings: &mut Vec<String>,
) -> Vec<DefenseMagicProperty> {
    let Some(arr) = val.and_then(Value::as_array) else {
        if val.is_some_and(|v| !v.is_null()) {
            warnings.push("Propriétés de défense invalides, ignorées.".to_string());
        }
        return Vec::new();
    };
    cap_slice(arr, MAX_LEN_INNER_LIST, "properties", warnings)
        .iter()
        .filter_map(|v| {
            let parsed = parse_defense_magic_property(v, warnings);
            if parsed.is_none() {
                warnings.push("Propriété de défense malformée, ignorée.".to_string());
            }
            parsed
        })
        .collect()
}

pub(crate) fn parse_armor_custom_value(
    val: Option<&Value>,
    label: &str,
    warnings: &mut Vec<String>,
) -> Option<ArmorCustomization> {
    let v = val?;
    if v.is_null() {
        return None;
    }
    let Some(obj) = v.as_object() else {
        warnings.push(format!("{label} invalide, ignoré."));
        return None;
    };
    Some(ArmorCustomization {
        custom_name: obj
            .get("customName")
            .and_then(Value::as_str)
            .map(ToString::to_string),
        tier: parse_weapon_enum::<EquipmentTier>(obj.get("tier"), label, warnings),
        magic_bonus: read_i32_or_warn(
            obj.get("magicBonus"),
            MAGIC_BONUS_MIN,
            MAGIC_BONUS_MAX,
            0,
            &format!("Bonus magique ({label})"),
            warnings,
        ),
        properties: parse_defense_properties(obj.get("properties"), warnings),
        identified: obj
            .get("identified")
            .and_then(Value::as_bool)
            .unwrap_or(true),
        notes: obj
            .get("notes")
            .and_then(Value::as_str)
            .map(ToString::to_string),
    })
}

pub(crate) fn migrate_armor_customizations_map(
    raw: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> HashMap<String, ArmorCustomization> {
    let mut out = HashMap::new();
    let Some(obj) = raw.get("armorCustomizations").and_then(Value::as_object) else {
        if raw.get("armorCustomizations").is_some_and(|v| !v.is_null()) {
            warnings.push("Dictionnaire armorCustomizations invalide, ignoré.".to_string());
        }
        return out;
    };
    if obj.len() > MAX_LEN_LARGE_LIST {
        warnings.push(format!(
            "Collection armorCustomizations trop grande ({} entrées), tronquée à {MAX_LEN_LARGE_LIST}.",
            obj.len()
        ));
    }
    for (key, val) in obj.iter().take(MAX_LEN_LARGE_LIST) {
        if !is_safe_key(key) {
            warnings.push("Clé armorCustomizations invalide, ignorée.".to_string());
            continue;
        }
        if let Some(custom) = parse_armor_custom_value(Some(val), "armorCustomizations", warnings) {
            out.insert(key.clone(), custom);
        }
    }
    out
}

fn parse_defense_item_effect(
    obj: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> MagicItemEffect {
    MagicItemEffect::Defense {
        defense_bonus: read_i32_or_warn(
            obj.get("defenseBonus"),
            COMBAT_BONUS_MIN,
            COMBAT_BONUS_MAX,
            0,
            "Bonus de défense (objet magique)",
            warnings,
        ),
        replaces_armor_def: obj
            .get("replacesArmorDef")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        properties: parse_defense_properties(obj.get("properties"), warnings),
    }
}

fn parse_power_ability_effect(
    obj: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> MagicItemEffect {
    MagicItemEffect::PowerAbility {
        ability_label: as_str_or(obj.get("abilityLabel"), ""),
        description: as_str_or(obj.get("description"), ""),
        ability_rank: read_u8_or_warn(
            obj.get("abilityRank"),
            RANK_MIN,
            RANK_MAX,
            1,
            "Rang de capacité (objet magique)",
            warnings,
        ),
        permanent: obj
            .get("permanent")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        uses_per_day: read_opt_u8_or_warn(
            obj.get("usesPerDay"),
            USES_PER_DAY_MIN,
            USES_PER_DAY_MAX,
            "Usages par jour (objet magique)",
            warnings,
        ),
        remaining_uses: read_opt_u8_or_warn(
            obj.get("remainingUses"),
            USES_PER_DAY_MIN,
            USES_PER_DAY_MAX,
            "Usages restants (objet magique)",
            warnings,
        ),
    }
}

fn parse_wand_effect(obj: &Map<String, Value>, warnings: &mut Vec<String>) -> MagicItemEffect {
    MagicItemEffect::Wand {
        spell_name: as_str_or(obj.get("spellName"), ""),
        spell_rank: read_u8_or_warn(
            obj.get("spellRank"),
            RANK_MIN,
            RANK_MAX,
            1,
            "Rang de sort (baguette)",
            warnings,
        ),
        max_charges: read_u16_or_warn(
            obj.get("maxCharges"),
            WAND_CHARGES_MIN,
            WAND_CHARGES_MAX,
            0,
            "Charges max (baguette)",
            warnings,
        ),
        current_charges: read_u16_or_warn(
            obj.get("currentCharges"),
            WAND_CHARGES_MIN,
            WAND_CHARGES_MAX,
            0,
            "Charges actuelles (baguette)",
            warnings,
        ),
        command_word: obj
            .get("commandWord")
            .and_then(Value::as_str)
            .map(ToString::to_string),
    }
}

fn parse_magic_item_effect(val: &Value, warnings: &mut Vec<String>) -> Option<MagicItemEffect> {
    let obj = val.as_object()?;
    match obj.get("category").and_then(Value::as_str)? {
        "defense" => Some(parse_defense_item_effect(obj, warnings)),
        "power_stat" => {
            let stat: StatCode = serde_json::from_value(obj.get("stat")?.clone()).ok()?;
            Some(MagicItemEffect::PowerStat {
                stat,
                bonus: read_i32_or_warn(
                    obj.get("bonus"),
                    COMBAT_BONUS_MIN,
                    COMBAT_BONUS_MAX,
                    0,
                    "Bonus de caractéristique (objet magique)",
                    warnings,
                ),
            })
        }
        "power_resource" => {
            let resource: MagicResourceTarget =
                serde_json::from_value(obj.get("resource")?.clone()).ok()?;
            Some(MagicItemEffect::PowerResource {
                resource,
                bonus: read_i32_or_warn(
                    obj.get("bonus"),
                    POWER_RESOURCE_MIN,
                    POWER_RESOURCE_MAX,
                    0,
                    "Bonus de ressource (objet magique)",
                    warnings,
                ),
            })
        }
        "scepter" => Some(MagicItemEffect::Scepter {
            magic_attack_bonus: read_i32_or_warn(
                obj.get("magicAttackBonus"),
                COMBAT_BONUS_MIN,
                COMBAT_BONUS_MAX,
                0,
                "Bonus d'attaque magique (sceptre)",
                warnings,
            ),
            magic_damage_bonus: read_i32_or_warn(
                obj.get("magicDamageBonus"),
                COMBAT_BONUS_MIN,
                COMBAT_BONUS_MAX,
                0,
                "Bonus de dégâts magiques (sceptre)",
                warnings,
            ),
            element_restriction: obj
                .get("elementRestriction")
                .and_then(Value::as_str)
                .map(ToString::to_string),
        }),
        "skill" => Some(MagicItemEffect::Skill {
            skill_label: as_str_or(obj.get("skillLabel"), ""),
            skill_bonus: read_i32_or_warn(
                obj.get("skillBonus"),
                COMBAT_BONUS_MIN,
                COMBAT_BONUS_MAX,
                5,
                "Bonus de compétence (objet magique)",
                warnings,
            ),
        }),
        "power_ability" => Some(parse_power_ability_effect(obj, warnings)),
        "wand" => Some(parse_wand_effect(obj, warnings)),
        "grimoire" => parse_grimoire_effect(obj, warnings),
        "consumable" => parse_consumable_effect(obj, warnings),
        _ => None,
    }
}

fn parse_grimoire_effect(
    obj: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> Option<MagicItemEffect> {
    let school: GrimoireSchool = serde_json::from_value(obj.get("school")?.clone()).ok()?;
    let spells = obj
        .get("spells")
        .and_then(Value::as_array)
        .map(|arr| {
            cap_slice(arr, MAX_LEN_INNER_LIST, "spells", warnings)
                .iter()
                .filter_map(|sp| {
                    let s = sp.as_object()?;
                    Some(GrimoireSpellEntry {
                        name: as_str_or(s.get("name"), ""),
                        rank: read_u8_or_warn(
                            s.get("rank"),
                            RANK_MIN,
                            RANK_MAX,
                            1,
                            "Rang de sort (grimoire)",
                            warnings,
                        ),
                        uses_per_day: read_u8_or_warn(
                            s.get("usesPerDay"),
                            USES_PER_DAY_MIN,
                            USES_PER_DAY_MAX,
                            0,
                            "Usages par jour (grimoire)",
                            warnings,
                        ),
                        remaining_uses: read_u8_or_warn(
                            s.get("remainingUses"),
                            USES_PER_DAY_MIN,
                            USES_PER_DAY_MAX,
                            0,
                            "Usages restants (grimoire)",
                            warnings,
                        ),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Some(MagicItemEffect::Grimoire { school, spells })
}

fn parse_consumable_effect(
    obj: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> Option<MagicItemEffect> {
    let kind: ConsumableKind = serde_json::from_value(obj.get("kind")?.clone()).ok()?;
    Some(MagicItemEffect::Consumable {
        kind,
        spell_rank: read_opt_u8_or_warn(
            obj.get("spellRank"),
            RANK_MIN,
            RANK_MAX,
            "Rang de sort (consommable)",
            warnings,
        ),
        quantity: read_i32_or_warn(
            obj.get("quantity"),
            QTY_MIN,
            QTY_MAX,
            1,
            "Quantité (consommable)",
            warnings,
        ),
        description: as_str_or(obj.get("description"), ""),
    })
}

pub(crate) fn migrate_magic_items(
    raw: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> Vec<MagicItem> {
    let Some(arr) = raw.get("magicItems").and_then(Value::as_array) else {
        if raw.get("magicItems").is_some_and(|v| !v.is_null()) {
            warnings.push("Liste magicItems invalide, ignorée.".to_string());
        }
        return Vec::new();
    };
    cap_slice(arr, MAX_LEN_SMALL_LIST, "magicItems", warnings)
        .iter()
        .enumerate()
        .filter_map(|(idx, val)| {
            let Some(obj) = val.as_object() else {
                warnings.push("Entrée d'objet magique malformée, ignorée.".to_string());
                return None;
            };
            let Some(effect_val) = obj.get("effect") else {
                warnings.push("Objet magique sans effet valide, ignoré.".to_string());
                return None;
            };
            let Some(effect) = parse_magic_item_effect(effect_val, warnings) else {
                warnings.push("Effet d'objet magique invalide, objet ignoré.".to_string());
                return None;
            };
            let slot = parse_weapon_enum::<EquipmentSlot>(
                obj.get("slot"),
                "Emplacement d'objet magique",
                warnings,
            );
            Some(MagicItem {
                id: as_str_or(obj.get("id"), &format!("mi_{}", idx + 1)),
                name: as_str_or(obj.get("name"), "Objet magique"),
                slot,
                equipped: obj.get("equipped").and_then(Value::as_bool).unwrap_or(true),
                identified: obj
                    .get("identified")
                    .and_then(Value::as_bool)
                    .unwrap_or(true),
                magic_level_override: read_opt_i32_or_warn(
                    obj.get("magicLevelOverride"),
                    MAGIC_LEVEL_MIN,
                    MAGIC_LEVEL_MAX,
                    "Niveau de magie forcé (objet magique)",
                    warnings,
                ),
                notes: obj
                    .get("notes")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
                effect,
            })
        })
        .collect()
}

pub(crate) fn migrate_magic_rules(
    raw: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> Option<MagicRulesConfig> {
    let val = raw.get("magicRules")?;
    if val.is_null() {
        return None;
    }
    let Some(obj) = val.as_object() else {
        warnings.push("Configuration magicRules invalide, ignorée.".to_string());
        return None;
    };
    Some(MagicRulesConfig {
        setting: parse_weapon_enum::<MagicSetting>(obj.get("setting"), "Cadre magique", warnings),
        shield_overflow_crit_rd: obj
            .get("shieldOverflowCritRd")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        brulepeste: obj
            .get("brulepeste")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        brulepeste_threshold_override: read_opt_i32_or_warn(
            obj.get("brulepesteThresholdOverride"),
            BRULEPESTE_THRESHOLD_MIN,
            BRULEPESTE_THRESHOLD_MAX,
            "Seuil Brûlepeste",
            warnings,
        ),
    })
}

fn parse_acquired_abilities_list(
    val: Option<&Value>,
    max_len: usize,
    label: &str,
    warnings: &mut Vec<String>,
) -> Vec<AcquiredAbility> {
    let Some(arr) = val.and_then(Value::as_array) else {
        return Vec::new();
    };
    cap_slice(arr, max_len, label, warnings)
        .iter()
        .filter_map(|item| {
            let obj = item.as_object()?;
            let path_id = obj.get("pathId")?.as_str()?.to_string();
            let Some(rank) = as_strict_u8_in_range(obj.get("rank"), RANK_MIN, RANK_MAX) else {
                warnings.push(format!(
                    "Rang de capacité invalide pour {path_id} ({RANK_MIN}..={RANK_MAX}), entrée ignorée."
                ));
                return None;
            };
            Some(AcquiredAbility { path_id, rank })
        })
        .collect()
}

fn parse_step_stat_bonuses(
    obj: &Map<String, Value>,
    level: u8,
    warnings: &mut Vec<String>,
) -> HashMap<StatCode, i32> {
    let mut manual_stat_bonuses = HashMap::new();
    if let Some(mb) = obj.get("manualStatBonuses").and_then(Value::as_object) {
        for (k, v) in mb {
            if let Ok(code) = parse_stat(k) {
                if let Some(bonus) = super::numbers::as_strict_i32_in_range(
                    Some(v),
                    MANUAL_STAT_MIN,
                    MANUAL_STAT_MAX,
                ) {
                    manual_stat_bonuses.insert(code, bonus);
                } else {
                    warnings.push(format!(
                        "Bonus de caractéristique {k} (niveau {level}) invalide ou hors borne ({MANUAL_STAT_MIN}..={MANUAL_STAT_MAX}), ignoré."
                    ));
                }
            }
        }
    }
    manual_stat_bonuses
}

fn parse_step_choices(
    obj: &Map<String, Value>,
) -> (HashMap<String, String>, HashMap<String, AcquiredAbility>) {
    let mut path_rank_choices = HashMap::new();
    if let Some(prc) = obj.get("pathRankChoices").and_then(Value::as_object) {
        for (k, v) in prc.iter().take(MAX_LEN_LARGE_LIST) {
            if is_safe_key(k) {
                if let Some(s) = v.as_str() {
                    path_rank_choices.insert(k.clone(), s.to_string());
                }
            }
        }
    }
    let mut external_ability_choices = HashMap::new();
    if let Some(eac) = obj.get("externalAbilityChoices").and_then(Value::as_object) {
        for (k, v) in eac.iter().take(MAX_LEN_LARGE_LIST) {
            if is_safe_key(k) {
                if let Some(inner) = v.as_object() {
                    if let (Some(pid), Some(rank)) = (
                        inner.get("pathId").and_then(Value::as_str),
                        as_strict_u8_in_range(inner.get("rank"), RANK_MIN, RANK_MAX),
                    ) {
                        external_ability_choices.insert(
                            k.clone(),
                            AcquiredAbility {
                                path_id: pid.to_string(),
                                rank,
                            },
                        );
                    }
                }
            }
        }
    }
    (path_rank_choices, external_ability_choices)
}

fn parse_progression_step(
    item: &Value,
    warnings: &mut Vec<String>,
) -> Option<LevelProgressionStep> {
    let Some(obj) = item.as_object() else {
        warnings.push("Étape de progression malformée, ignorée.".to_string());
        return None;
    };
    let Some(level) = as_strict_u8_in_range(obj.get("level"), LEVEL_MIN, LEVEL_MAX) else {
        warnings.push(format!(
            "Niveau d'étape de progression invalide ({LEVEL_MIN}..={LEVEL_MAX}), étape ignorée."
        ));
        return None;
    };
    let hp_gain = read_i32_or_warn(
        obj.get("hpGain"),
        HP_GAIN_MIN,
        HP_GAIN_MAX,
        0,
        &format!("Gain de PV (niveau {level})"),
        warnings,
    );
    let manual_stat_bonuses = parse_step_stat_bonuses(obj, level, warnings);
    let (path_rank_choices, external_ability_choices) = parse_step_choices(obj);
    let string_list = |key: &str| -> Vec<String> {
        obj.get(key)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .take(MAX_LEN_SMALL_LIST)
                    .filter_map(|v| v.as_str().map(ToString::to_string))
                    .collect()
            })
            .unwrap_or_default()
    };
    Some(LevelProgressionStep {
        level,
        hp_gain,
        abilities_learned: parse_acquired_abilities_list(
            obj.get("abilitiesLearned"),
            MAX_LEN_SMALL_LIST,
            "abilitiesLearned",
            warnings,
        ),
        selected_path_ids: string_list("selectedPathIds"),
        path_rank_choices,
        manual_stat_bonuses,
        languages_learned: string_list("languagesLearned"),
        secondary_talents_learned: string_list("secondaryTalentsLearned"),
        divine_ability_replaced_path_id: obj
            .get("divineAbilityReplacedPathId")
            .and_then(Value::as_str)
            .map(ToString::to_string),
        external_ability_choices,
        previous_half_hp_pending: obj.get("previousHalfHpPending").and_then(Value::as_bool),
        timestamp: as_str_or(obj.get("timestamp"), ""),
    })
}

pub(crate) fn migrate_progression_history(
    raw: &Map<String, Value>,
    warnings: &mut Vec<String>,
) -> Vec<LevelProgressionStep> {
    let Some(arr) = raw.get("progressionHistory").and_then(Value::as_array) else {
        if raw.get("progressionHistory").is_some_and(|v| !v.is_null()) {
            warnings.push("Historique progressionHistory invalide, ignoré.".to_string());
        }
        return Vec::new();
    };
    cap_slice(arr, MAX_LEN_HISTORY, "progressionHistory", warnings)
        .iter()
        .filter_map(|item| parse_progression_step(item, warnings))
        .collect()
}
