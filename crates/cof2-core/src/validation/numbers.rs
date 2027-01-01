use serde_json::Value;

// Plafonds anti-DoS des collections.
pub(crate) const MAX_LEN_HISTORY: usize = 20;
pub(crate) const MAX_LEN_SMALL_LIST: usize = 100;
pub(crate) const MAX_LEN_LARGE_LIST: usize = 500;
pub(crate) const MAX_LEN_INNER_LIST: usize = 50;

// Bornes métier validées (marge MJ / High-Fantasy).
pub(crate) const LEVEL_MIN: u8 = 1;
pub(crate) const LEVEL_MAX: u8 = 20;
pub(crate) const RANK_MIN: u8 = 1;
pub(crate) const RANK_MAX: u8 = 8;

pub(crate) const BASE_STAT_MIN: i32 = -5;
pub(crate) const BASE_STAT_MAX: i32 = 20;
pub(crate) const MANUAL_STAT_MIN: i32 = -20;
pub(crate) const MANUAL_STAT_MAX: i32 = 20;
pub(crate) const RACIAL_MOD_MIN: i32 = -10;
pub(crate) const RACIAL_MOD_MAX: i32 = 10;

pub(crate) const CURRENT_HP_MIN: i32 = -50;
pub(crate) const CURRENT_HP_MAX: i32 = 1_000;
pub(crate) const MAX_HP_BONUS_MIN: i32 = -500;
pub(crate) const MAX_HP_BONUS_MAX: i32 = 1_000;
pub(crate) const HP_GAIN_MIN: i32 = 1;
pub(crate) const HP_GAIN_MAX: i32 = 50;
pub(crate) const CURRENT_DR_PC_MIN: i32 = 0;
pub(crate) const CURRENT_DR_PC_MAX: i32 = 200;
pub(crate) const CURRENT_PM_MIN: i32 = 0;
pub(crate) const CURRENT_PM_MAX: i32 = 500;

pub(crate) const COMBAT_BONUS_MIN: i32 = -20;
pub(crate) const COMBAT_BONUS_MAX: i32 = 20;
pub(crate) const MAGIC_BONUS_MIN: i32 = -5;
pub(crate) const MAGIC_BONUS_MAX: i32 = 20;
pub(crate) const MAGIC_LEVEL_MIN: i32 = -5;
pub(crate) const MAGIC_LEVEL_MAX: i32 = 50;
pub(crate) const BRULEPESTE_THRESHOLD_MIN: i32 = 0;
pub(crate) const BRULEPESTE_THRESHOLD_MAX: i32 = 100;
pub(crate) const POWER_RESOURCE_MIN: i32 = -50;
pub(crate) const POWER_RESOURCE_MAX: i32 = 200;
pub(crate) const SUBSTANCE_RES_MIN: i32 = 0;
pub(crate) const SUBSTANCE_RES_MAX: i32 = 100;
pub(crate) const INTENSITY_MIN: u8 = 1;
pub(crate) const INTENSITY_MAX: u8 = 10;

pub(crate) const COINS_MIN: i32 = 0;
pub(crate) const COINS_MAX: i32 = 1_000_000;
pub(crate) const QTY_MIN: i32 = 0;
pub(crate) const QTY_MAX: i32 = 10_000;
pub(crate) const WAND_CHARGES_MIN: u16 = 0;
pub(crate) const WAND_CHARGES_MAX: u16 = 999;
pub(crate) const USES_PER_DAY_MIN: u8 = 0;
pub(crate) const USES_PER_DAY_MAX: u8 = 100;

/// Extrait uniquement un entier JSON strict (rejette les flottants comme `1.5`, `1e300` ou `NaN`).
pub(crate) fn as_strict_i64(val: Option<&Value>) -> Option<i64> {
    val.and_then(Value::as_i64)
}

pub(crate) fn as_strict_i32_in_range(val: Option<&Value>, min: i32, max: i32) -> Option<i32> {
    let n = as_strict_i64(val)?;
    let v = i32::try_from(n).ok()?;
    (min..=max).contains(&v).then_some(v)
}

pub(crate) fn as_strict_u8_in_range(val: Option<&Value>, min: u8, max: u8) -> Option<u8> {
    let n = as_strict_i64(val)?;
    let v = u8::try_from(n).ok()?;
    (min..=max).contains(&v).then_some(v)
}

pub(crate) fn as_strict_u16_in_range(val: Option<&Value>, min: u16, max: u16) -> Option<u16> {
    let n = as_strict_i64(val)?;
    let v = u16::try_from(n).ok()?;
    (min..=max).contains(&v).then_some(v)
}

pub(crate) fn read_i32_or_warn(
    val: Option<&Value>,
    min: i32,
    max: i32,
    default: i32,
    label: &str,
    warnings: &mut Vec<String>,
) -> i32 {
    let Some(v) = val else {
        return default;
    };
    if v.is_null() {
        return default;
    }
    if let Some(parsed) = as_strict_i32_in_range(Some(v), min, max) {
        parsed
    } else {
        warnings.push(format!(
            "{label} invalide ou hors borne ({min}..={max}), réinitialisé à {default}."
        ));
        default
    }
}

pub(crate) fn read_u8_or_warn(
    val: Option<&Value>,
    min: u8,
    max: u8,
    default: u8,
    label: &str,
    warnings: &mut Vec<String>,
) -> u8 {
    let Some(v) = val else {
        return default;
    };
    if v.is_null() {
        return default;
    }
    if let Some(parsed) = as_strict_u8_in_range(Some(v), min, max) {
        parsed
    } else {
        warnings.push(format!(
            "{label} invalide ou hors borne ({min}..={max}), réinitialisé à {default}."
        ));
        default
    }
}

pub(crate) fn read_u16_or_warn(
    val: Option<&Value>,
    min: u16,
    max: u16,
    default: u16,
    label: &str,
    warnings: &mut Vec<String>,
) -> u16 {
    let Some(v) = val else {
        return default;
    };
    if v.is_null() {
        return default;
    }
    if let Some(parsed) = as_strict_u16_in_range(Some(v), min, max) {
        parsed
    } else {
        warnings.push(format!(
            "{label} invalide ou hors borne ({min}..={max}), réinitialisé à {default}."
        ));
        default
    }
}

pub(crate) fn read_opt_i32_or_warn(
    val: Option<&Value>,
    min: i32,
    max: i32,
    label: &str,
    warnings: &mut Vec<String>,
) -> Option<i32> {
    let v = val?;
    if v.is_null() {
        return None;
    }
    match as_strict_i32_in_range(Some(v), min, max) {
        Some(parsed) => Some(parsed),
        None => {
            warnings.push(format!(
                "{label} invalide ou hors borne ({min}..={max}), ignoré."
            ));
            None
        }
    }
}

pub(crate) fn read_opt_u8_or_warn(
    val: Option<&Value>,
    min: u8,
    max: u8,
    label: &str,
    warnings: &mut Vec<String>,
) -> Option<u8> {
    let v = val?;
    if v.is_null() {
        return None;
    }
    match as_strict_u8_in_range(Some(v), min, max) {
        Some(parsed) => Some(parsed),
        None => {
            warnings.push(format!(
                "{label} invalide ou hors borne ({min}..={max}), ignoré."
            ));
            None
        }
    }
}

pub(crate) fn cap_slice<'a, T>(
    items: &'a [T],
    max_len: usize,
    label: &str,
    warnings: &mut Vec<String>,
) -> &'a [T] {
    if items.len() > max_len {
        warnings.push(format!(
            "Collection {label} trop grande ({} éléments), tronquée à {max_len}.",
            items.len()
        ));
        &items[..max_len]
    } else {
        items
    }
}
