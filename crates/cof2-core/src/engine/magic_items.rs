use crate::engine::stats::ALL_STAT_CODES;
use crate::models::{
    ArmorCustomization, CharacterRecord, CharacterWeaponInstance, DefenseMagicProperty,
    EquipmentSlot, EquipmentTier, MagicEquipmentSummary, MagicItem, MagicItemEffect,
    MagicResourceTarget, MagicRulesConfig, MagicSetting, StatBlock, StatCode, SupersededBonusInfo,
    WeaponAmmoConfig, WeaponMagicProperty, WeaponQualityTarget,
};
use crate::rules::ArmorStatic;
use std::collections::HashMap;

const MAJOR_ITEM_CAP_CLASSIC: [i32; 20] =
    [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6];
const MAJOR_ITEM_CAP_HIGH: [i32; 20] =
    [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10];
const MAJOR_ITEM_CAP_LOW: [i32; 20] = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3];

#[derive(Debug, Default)]
pub(crate) struct MagicEquipmentEvaluation {
    pub magic_bonus_stats: StatBlock,
    pub magic_bonus_defense: i32,
    pub parrying_bonus_defense: i32,
    pub replace_armor_base_with_zero: bool,
    pub magic_bonus_hp: i32,
    pub magic_bonus_dr: i32,
    pub magic_bonus_pc: i32,
    pub magic_bonus_pm: i32,
    pub magic_bonus_attack_magic: i32,
    pub magic_bonus_damage_magic: i32,
    pub armor_penalty_reduction: i32,
    pub situational_notes: Vec<String>,
    pub summary: MagicEquipmentSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct WeaponAmmoResolution {
    pub bonus_attack: i32,
    pub bonus_damage: i32,
    pub range_bonus_meters: i32,
    pub quality_label: Option<String>,
}

pub(crate) fn recommended_major_item_cap(level: u8, setting: MagicSetting) -> i32 {
    let idx = usize::from(level.clamp(1, 20)) - 1;
    match setting {
        MagicSetting::Classic => MAJOR_ITEM_CAP_CLASSIC[idx],
        MagicSetting::HighFantasy => MAJOR_ITEM_CAP_HIGH[idx],
        MagicSetting::LowFantasy => MAJOR_ITEM_CAP_LOW[idx],
    }
}

pub(crate) fn recommended_total_limit(level: u8, setting: MagicSetting) -> i32 {
    let lvl = i32::from(level);
    match setting {
        MagicSetting::Classic => lvl,
        MagicSetting::HighFantasy => lvl * 2,
        MagicSetting::LowFantasy => lvl / 4,
    }
}

pub(crate) fn format_magic_item_price(magic_level: i32) -> String {
    if magic_level <= 0 {
        return String::new();
    }
    let po = magic_level.saturating_mul(magic_level).saturating_mul(200);
    format!("{po} po")
}

/// Parse un prix simple en pièces d'argent (`"6 pa"`, `"2 po"`, `"5 pc"`) pour calculer le prix de qualité.
pub(crate) fn parse_price_in_pa(price: &str) -> Option<i32> {
    let trimmed = price.trim().to_lowercase();
    let num_str: String = trimmed.chars().take_while(|c| c.is_ascii_digit()).collect();
    if num_str.is_empty() {
        return None;
    }
    let val = num_str.parse::<i32>().ok()?;
    if trimmed.contains("pp") {
        Some(val * 100)
    } else if trimmed.contains("po") {
        Some(val * 10)
    } else if trimmed.contains("pa") {
        Some(val)
    } else {
        None
    }
}

pub(crate) fn format_quality_price(base_price: &str) -> String {
    match parse_price_in_pa(base_price) {
        Some(pa) => format!("{} pa", (pa * 2) + 100),
        None => "100 pa".to_string(),
    }
}

pub(crate) fn compute_weapon_magic_level(w: &CharacterWeaponInstance) -> i32 {
    if w.tier != EquipmentTier::Magic {
        return 0;
    }
    let mut total = w.magic_bonus.max(0);
    for prop in &w.magic_properties {
        let add = match prop {
            WeaponMagicProperty::Keen { intensity } => i32::from((*intensity).clamp(1, 2)),
            WeaponMagicProperty::Elemental { intensity, .. } => {
                2 * i32::from((*intensity).clamp(1, 2))
            }
            WeaponMagicProperty::Bane { intensity, .. } => i32::from((*intensity).clamp(1, 2)),
            WeaponMagicProperty::Parrying { defense_bonus } => (*defense_bonus).max(0),
            WeaponMagicProperty::Custom { magic_level, .. } => (*magic_level).max(0),
        };
        total = total.saturating_add(add);
    }
    total
}

fn defense_properties_magic_level(props: &[DefenseMagicProperty]) -> i32 {
    let has_superior_rd = props
        .iter()
        .any(|p| matches!(p, DefenseMagicProperty::SuperiorDefenseRd));
    let mut total = 0i32;
    for prop in props {
        let add = match prop {
            DefenseMagicProperty::DefenseRd if has_superior_rd => 0,
            DefenseMagicProperty::DefenseRd => 1,
            DefenseMagicProperty::SuperiorDefenseRd => 2,
            DefenseMagicProperty::FreeAction
            | DefenseMagicProperty::Mobile
            | DefenseMagicProperty::Swimming
            | DefenseMagicProperty::Shadow
            | DefenseMagicProperty::Protection
            | DefenseMagicProperty::MagicResistance
            | DefenseMagicProperty::SubstanceResistance { .. } => 1,
            DefenseMagicProperty::Custom { magic_level, .. } => (*magic_level).max(0),
        };
        total = total.saturating_add(add);
    }
    total
}

pub(crate) fn compute_armor_magic_level(custom: Option<&ArmorCustomization>) -> i32 {
    let Some(c) = custom else {
        return 0;
    };
    if c.tier != EquipmentTier::Magic {
        return 0;
    }
    c.magic_bonus
        .max(0)
        .saturating_add(defense_properties_magic_level(&c.properties))
}

pub(crate) fn compute_magic_item_level(item: &MagicItem) -> i32 {
    if let Some(ov) = item.magic_level_override {
        return ov.max(0);
    }
    match &item.effect {
        MagicItemEffect::Defense {
            defense_bonus,
            properties,
            ..
        } => (*defense_bonus)
            .max(0)
            .saturating_add(defense_properties_magic_level(properties)),
        MagicItemEffect::PowerStat { bonus, .. } => (*bonus).max(0).saturating_mul(3),
        MagicItemEffect::PowerResource { resource, bonus } => {
            let b = (*bonus).max(0);
            match resource {
                MagicResourceTarget::Dr | MagicResourceTarget::Pc => b,
                MagicResourceTarget::Pm => b.saturating_add(2) / 3,
                MagicResourceTarget::Hp => b.saturating_add(4) / 5,
            }
        }
        MagicItemEffect::Scepter {
            magic_attack_bonus,
            magic_damage_bonus,
            ..
        } => (*magic_attack_bonus).max(*magic_damage_bonus).max(0),
        MagicItemEffect::Skill { .. } => 1,
        MagicItemEffect::PowerAbility { ability_rank, .. } => i32::from(*ability_rank),
        MagicItemEffect::Wand {
            spell_rank,
            max_charges,
            ..
        } => {
            let r = i32::from(*spell_rank);
            if *max_charges < 30 {
                r / 2
            } else {
                r
            }
        }
        MagicItemEffect::Grimoire { spells, .. } => {
            let sum: i32 = spells.iter().map(|s| i32::from(s.rank)).sum();
            (sum * 2 + 3) / 6
        }
        MagicItemEffect::Consumable { .. } => 0,
    }
}

pub(crate) fn compute_magic_item_estimated_price(item: &MagicItem, magic_level: i32) -> String {
    match &item.effect {
        MagicItemEffect::Wand {
            spell_rank,
            max_charges,
            ..
        } => {
            let r = i32::from(*spell_rank);
            let pa = r * r * 50 * i32::from(*max_charges);
            if pa > 0 && pa % 10 == 0 {
                format!("{} po", pa / 10)
            } else if pa > 0 {
                format!("{pa} pa")
            } else {
                String::new()
            }
        }
        MagicItemEffect::Consumable {
            spell_rank: Some(rank),
            ..
        } if *rank > 0 => {
            let r = i32::from(*rank);
            format!("{} pa", r * r * 50)
        }
        MagicItemEffect::Consumable { .. } => String::new(),
        _ => format_magic_item_price(magic_level),
    }
}

fn format_defense_property_note(
    prop: &DefenseMagicProperty,
    source_name: &str,
    has_superior_rd: bool,
) -> Option<String> {
    match prop {
        DefenseMagicProperty::FreeAction => Some(format!(
            "{source_name} (Action libre) : immunisé ralenti/immobilisé/paralysé par magie (+5 résistance physique)"
        )),
        DefenseMagicProperty::DefenseRd if has_superior_rd => None,
        DefenseMagicProperty::DefenseRd => Some(format!("{source_name} : RD 2 (tous DM)")),
        DefenseMagicProperty::SuperiorDefenseRd => {
            Some(format!("{source_name} : RD 4 (tous DM)"))
        }
        DefenseMagicProperty::Mobile => None,
        DefenseMagicProperty::Swimming => {
            Some(format!("{source_name} (Natation) : +5 tests de natation, flotte"))
        }
        DefenseMagicProperty::Shadow => {
            Some(format!("{source_name} (Ombre) : +5 tests de discrétion (AGI)"))
        }
        DefenseMagicProperty::Protection => Some(format!(
            "{source_name} (Protection) : DM critiques et attaques sournoises / 2"
        )),
        DefenseMagicProperty::MagicResistance => Some(format!(
            "{source_name} (Résistance à la magie) : +5 DEF ou tests pour résister à la magie"
        )),
        DefenseMagicProperty::SubstanceResistance { substance, amount } => Some(format!(
            "{source_name} : Résistance {substance} {amount}"
        )),
        DefenseMagicProperty::Custom {
            label, description, ..
        } => {
            let d = description.trim();
            if d.is_empty() {
                Some(format!("{source_name} : {label}"))
            } else {
                Some(format!("{source_name} ({label}) : {d}"))
            }
        }
    }
}

fn collect_defense_property_notes(
    props: &[DefenseMagicProperty],
    source_name: &str,
    is_armor: bool,
    notes: &mut Vec<String>,
    property_warnings: &mut Vec<String>,
) {
    let has_rd = props
        .iter()
        .any(|p| matches!(p, DefenseMagicProperty::DefenseRd));
    let has_superior_rd = props
        .iter()
        .any(|p| matches!(p, DefenseMagicProperty::SuperiorDefenseRd));

    if has_rd && has_superior_rd {
        property_warnings.push(format!(
            "{source_name} : Défense (RD 2) et Défense supérieure (RD 4) sont exclusives — seule RD 4 est appliquée."
        ));
    }

    for prop in props {
        if matches!(prop, DefenseMagicProperty::Mobile) && !is_armor {
            property_warnings.push(format!(
                "{source_name} : la propriété Mobile ne s'applique qu'aux armures (sans effet ici)."
            ));
        }
        if let Some(note) = format_defense_property_note(prop, source_name, has_superior_rd) {
            if !notes.contains(&note) {
                notes.push(note);
            }
        }
    }
}

#[derive(Clone)]
struct BonusCandidate {
    source: String,
    value: i32,
    tag: Option<String>,
}

fn resolve_top_k(
    parameter: &str,
    mut candidates: Vec<BonusCandidate>,
    max_stack: usize,
    superseded: &mut Vec<SupersededBonusInfo>,
) -> (i32, Vec<BonusCandidate>) {
    candidates.retain(|c| c.value > 0);
    candidates.sort_by_key(|c| std::cmp::Reverse(c.value));

    let split_idx = max_stack.min(candidates.len());
    let kept = candidates[..split_idx].to_vec();
    let kept_value: i32 = kept.iter().map(|c| c.value).fold(0i32, i32::saturating_add);
    let kept_sources: Vec<String> = kept.iter().map(|c| c.source.clone()).collect();

    for dropped in &candidates[split_idx..] {
        superseded.push(SupersededBonusInfo {
            parameter: parameter.to_string(),
            superseded_source: dropped.source.clone(),
            superseded_value: dropped.value,
            kept_sources: kept_sources.clone(),
            kept_value,
            note: None,
        });
    }

    (kept_value, kept)
}

fn slot_label(slot: EquipmentSlot) -> &'static str {
    match slot {
        EquipmentSlot::None => "Aucun",
        EquipmentSlot::Head => "Tête",
        EquipmentSlot::Neck => "Cou",
        EquipmentSlot::Back => "Dos",
        EquipmentSlot::Body => "Corps / Robe",
        EquipmentSlot::Hands => "Mains / Gantelets",
        EquipmentSlot::Ring => "Anneaux",
        EquipmentSlot::Waist => "Taille",
        EquipmentSlot::Feet => "Pieds",
        EquipmentSlot::Held => "En main",
    }
}

fn check_slot_warnings(items: &[MagicItem]) -> Vec<String> {
    let mut by_slot: HashMap<EquipmentSlot, Vec<&str>> = HashMap::new();
    for item in items.iter().filter(|i| i.equipped) {
        if matches!(item.slot, EquipmentSlot::None | EquipmentSlot::Held) {
            continue;
        }
        by_slot.entry(item.slot).or_default().push(&item.name);
    }

    let mut warnings = Vec::new();
    const ORDERED_SLOTS: [EquipmentSlot; 8] = [
        EquipmentSlot::Head,
        EquipmentSlot::Neck,
        EquipmentSlot::Back,
        EquipmentSlot::Body,
        EquipmentSlot::Hands,
        EquipmentSlot::Ring,
        EquipmentSlot::Waist,
        EquipmentSlot::Feet,
    ];

    for slot in ORDERED_SLOTS {
        if let Some(names) = by_slot.get(&slot) {
            let max_allowed = if slot == EquipmentSlot::Ring { 2 } else { 1 };
            if names.len() > max_allowed {
                warnings.push(format!(
                    "Emplacement {} ({}/{}) : doublon détecté ({}).",
                    slot_label(slot),
                    names.len(),
                    max_allowed,
                    names.join(", ")
                ));
            }
        }
    }

    let ring_count = by_slot.get(&EquipmentSlot::Ring).map_or(0, Vec::len);
    let hands_count = by_slot.get(&EquipmentSlot::Hands).map_or(0, Vec::len);
    if ring_count > 0 && hands_count > 0 {
        warnings.push(
            "Interaction magique : un ou plusieurs anneaux sont portés avec un objet sur les mains (gantelets)."
                .to_string(),
        );
    }

    warnings
}

struct StatResourceCollectors {
    stats: HashMap<StatCode, Vec<BonusCandidate>>,
    resources: HashMap<MagicResourceTarget, Vec<BonusCandidate>>,
    scepter_atk: Vec<BonusCandidate>,
    scepter_dm: Vec<BonusCandidate>,
}

fn push_item_effect_candidate(
    item: &MagicItem,
    collectors: &mut StatResourceCollectors,
    notes: &mut Vec<String>,
) {
    match &item.effect {
        MagicItemEffect::PowerStat { stat, bonus } if *bonus > 0 => {
            collectors
                .stats
                .entry(*stat)
                .or_default()
                .push(BonusCandidate {
                    source: item.name.clone(),
                    value: *bonus,
                    tag: None,
                });
        }
        MagicItemEffect::PowerResource { resource, bonus } if *bonus > 0 => {
            collectors
                .resources
                .entry(*resource)
                .or_default()
                .push(BonusCandidate {
                    source: item.name.clone(),
                    value: *bonus,
                    tag: None,
                });
        }
        MagicItemEffect::Scepter {
            magic_attack_bonus,
            magic_damage_bonus,
            element_restriction,
        } => {
            if let Some(elem) = element_restriction
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                notes.push(format!(
                    "Sceptre ({}) : +{magic_attack_bonus} ATQ magique / +{magic_damage_bonus} DM ({elem})",
                    item.name
                ));
            } else {
                if *magic_attack_bonus > 0 {
                    collectors.scepter_atk.push(BonusCandidate {
                        source: item.name.clone(),
                        value: *magic_attack_bonus,
                        tag: None,
                    });
                }
                if *magic_damage_bonus > 0 {
                    collectors.scepter_dm.push(BonusCandidate {
                        source: item.name.clone(),
                        value: *magic_damage_bonus,
                        tag: None,
                    });
                }
            }
        }
        MagicItemEffect::Skill {
            skill_label,
            skill_bonus,
        } => notes.push(format!(
            "{} : +{skill_bonus} aux tests de {skill_label}",
            item.name
        )),
        MagicItemEffect::PowerAbility {
            ability_label,
            permanent,
            uses_per_day,
            ..
        } => {
            let freq = if *permanent {
                "permanent".to_string()
            } else if let Some(u) = uses_per_day {
                format!("{u}/jour")
            } else {
                "usage limité".to_string()
            };
            notes.push(format!("{} : {ability_label} ({freq})", item.name));
        }
        _ => {}
    }
}

fn evaluate_stat_and_resource_pools(
    record: &CharacterRecord,
    max_stack: usize,
    eval: &mut MagicEquipmentEvaluation,
) {
    let mut collectors = StatResourceCollectors {
        stats: HashMap::new(),
        resources: HashMap::new(),
        scepter_atk: Vec::new(),
        scepter_dm: Vec::new(),
    };

    for item in record.magic_items.iter().filter(|i| i.equipped) {
        push_item_effect_candidate(item, &mut collectors, &mut eval.situational_notes);
    }

    for stat in ALL_STAT_CODES {
        if let Some(cands) = collectors.stats.remove(&stat) {
            let param = format!("{stat:?}");
            let (val, _) = resolve_top_k(
                &param,
                cands,
                max_stack,
                &mut eval.summary.superseded_bonuses,
            );
            eval.magic_bonus_stats.set(stat, val);
        }
    }

    for (res, label) in [
        (MagicResourceTarget::Hp, "PV"),
        (MagicResourceTarget::Dr, "DR"),
        (MagicResourceTarget::Pc, "PC"),
        (MagicResourceTarget::Pm, "PM"),
    ] {
        if let Some(cands) = collectors.resources.remove(&res) {
            let (val, _) = resolve_top_k(
                label,
                cands,
                max_stack,
                &mut eval.summary.superseded_bonuses,
            );
            match res {
                MagicResourceTarget::Hp => eval.magic_bonus_hp = val,
                MagicResourceTarget::Dr => eval.magic_bonus_dr = val,
                MagicResourceTarget::Pc => eval.magic_bonus_pc = val,
                MagicResourceTarget::Pm => eval.magic_bonus_pm = val,
            }
        }
    }

    let (atk_m, _) = resolve_top_k(
        "ATQ magique",
        collectors.scepter_atk,
        max_stack,
        &mut eval.summary.superseded_bonuses,
    );
    let (dm_m, _) = resolve_top_k(
        "DM magiques",
        collectors.scepter_dm,
        max_stack,
        &mut eval.summary.superseded_bonuses,
    );
    eval.magic_bonus_attack_magic = atk_m;
    eval.magic_bonus_damage_magic = dm_m;
}

fn evaluate_armor_custom_piece(
    piece: &ArmorStatic,
    custom: &ArmorCustomization,
    is_armor: bool,
    normal_def_cands: &mut Vec<BonusCandidate>,
    eval: &mut MagicEquipmentEvaluation,
) -> (i32, Option<String>, Option<i32>) {
    let display_name = custom
        .custom_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&piece.name);

    if custom.tier == EquipmentTier::Quality && is_armor {
        eval.armor_penalty_reduction += 1;
        return (0, Some(format_quality_price(&piece.price)), None);
    }
    if custom.tier != EquipmentTier::Magic {
        return (0, None, None);
    }

    let nm = compute_armor_magic_level(Some(custom));
    let mut magic_bonus_opt = None;
    if custom.magic_bonus > 0 {
        if is_armor {
            eval.armor_penalty_reduction += custom.magic_bonus;
        }
        magic_bonus_opt = Some(custom.magic_bonus);
        normal_def_cands.push(BonusCandidate {
            source: display_name.to_string(),
            value: custom.magic_bonus,
            tag: Some(if is_armor { "armor" } else { "shield" }.to_string()),
        });
    }
    if is_armor
        && custom
            .properties
            .iter()
            .any(|p| matches!(p, DefenseMagicProperty::Mobile))
    {
        eval.armor_penalty_reduction += 4;
    }
    if is_armor
        && custom
            .properties
            .iter()
            .any(|p| matches!(p, DefenseMagicProperty::Shadow))
        && matches!(
            piece.id.as_str(),
            "cotte-mailles" | "plaques" | "plaque-complete"
        )
    {
        eval.summary.property_warnings.push(format!(
            "{display_name} : la propriété Ombre est normalement réservée aux armures jusqu'à la chemise de mailles."
        ));
    }
    collect_defense_property_notes(
        &custom.properties,
        display_name,
        is_armor,
        &mut eval.situational_notes,
        &mut eval.summary.property_warnings,
    );
    (nm, Some(format_magic_item_price(nm)), magic_bonus_opt)
}

fn effective_armor_custom(record: &CharacterRecord) -> Option<&ArmorCustomization> {
    record.equipped_armor_custom.as_ref().or_else(|| {
        record
            .equipped_armor_id
            .as_deref()
            .and_then(|id| record.armor_customizations.get(id))
    })
}

fn effective_shield_custom(record: &CharacterRecord) -> Option<&ArmorCustomization> {
    record.equipped_shield_custom.as_ref().or_else(|| {
        record
            .equipped_shield_id
            .as_deref()
            .and_then(|id| record.armor_customizations.get(id))
    })
}

fn evaluate_armor_and_shield_penalty_and_notes(
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
    eval: &mut MagicEquipmentEvaluation,
) -> (
    Vec<BonusCandidate>,
    Vec<BonusCandidate>,
    Option<i32>,
    Option<i32>,
) {
    let mut normal_def_cands = Vec::new();
    let mut replacing_armor_cands = Vec::new();
    let mut armor_magic_opt = None;
    let mut shield_magic_opt = None;

    if let (Some(arm), Some(custom)) = (armor, effective_armor_custom(record)) {
        let (nm, price, bonus_opt) =
            evaluate_armor_custom_piece(arm, custom, true, &mut normal_def_cands, eval);
        eval.summary.armor_magic_level = nm;
        eval.summary.armor_estimated_price = price;
        armor_magic_opt = bonus_opt;
    }

    if let (Some(sh), Some(custom)) = (shield, effective_shield_custom(record)) {
        let (nm, price, bonus_opt) =
            evaluate_armor_custom_piece(sh, custom, false, &mut normal_def_cands, eval);
        eval.summary.shield_magic_level = nm;
        eval.summary.shield_estimated_price = price;
        shield_magic_opt = bonus_opt;
    }

    for item in record.magic_items.iter().filter(|i| i.equipped) {
        if let MagicItemEffect::Defense {
            defense_bonus,
            replaces_armor_def,
            properties,
        } = &item.effect
        {
            if *defense_bonus > 0 {
                let cand = BonusCandidate {
                    source: item.name.clone(),
                    value: *defense_bonus,
                    tag: Some("item".to_string()),
                };
                if *replaces_armor_def {
                    replacing_armor_cands.push(cand);
                } else {
                    normal_def_cands.push(cand);
                }
            }
            collect_defense_property_notes(
                properties,
                &item.name,
                false,
                &mut eval.situational_notes,
                &mut eval.summary.property_warnings,
            );
        }
    }

    (
        normal_def_cands,
        replacing_armor_cands,
        armor_magic_opt,
        shield_magic_opt,
    )
}

fn evaluate_defense_and_parrying(
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
    rules_cfg: &MagicRulesConfig,
    max_stack: usize,
    eval: &mut MagicEquipmentEvaluation,
) {
    let (normal_def_cands, replacing_armor_cands, armor_magic_opt, shield_magic_opt) =
        evaluate_armor_and_shield_penalty_and_notes(record, armor, shield, eval);

    let (normal_magic_def, kept_normal) = resolve_top_k(
        "DEF magique",
        normal_def_cands,
        max_stack,
        &mut eval.summary.superseded_bonuses,
    );

    if rules_cfg.shield_overflow_crit_rd && max_stack == 1 {
        if let (Some(arm_b), Some(sh_b)) = (armor_magic_opt, shield_magic_opt) {
            let kept_tag = kept_normal.first().and_then(|c| c.tag.as_deref());
            if matches!(kept_tag, Some("armor" | "shield")) {
                let overflow_rd = arm_b.min(sh_b);
                if overflow_rd > 0 {
                    eval.summary.shield_overflow_crit_rd = overflow_rd;
                    eval.situational_notes.push(format!(
                        "RD +{overflow_rd} contre les coups critiques (bonus bouclier/armure non cumulé)"
                    ));
                }
            }
        }
    }

    let armor_base = armor.map_or(0, |a| a.def);
    let mut best_replacing: Option<BonusCandidate> = None;
    for cand in replacing_armor_cands {
        if best_replacing.as_ref().is_none_or(|b| cand.value > b.value) {
            best_replacing = Some(cand);
        }
    }

    if let Some(rep) = best_replacing {
        let normal_total = armor_base + normal_magic_def;
        if rep.value > normal_total {
            eval.replace_armor_base_with_zero = true;
            eval.magic_bonus_defense = rep.value;
            if armor_base > 0 || normal_magic_def > 0 {
                eval.summary.superseded_bonuses.push(SupersededBonusInfo {
                    parameter: "DEF (armure de substitution)".to_string(),
                    superseded_source: armor.map_or("DEF magique", |a| a.name.as_str()).to_string(),
                    superseded_value: normal_total,
                    kept_sources: vec![rep.source],
                    kept_value: rep.value,
                    note: Some("Ne se cumule pas avec une armure".to_string()),
                });
            }
        } else {
            eval.magic_bonus_defense = normal_magic_def;
            eval.summary.superseded_bonuses.push(SupersededBonusInfo {
                parameter: "DEF magique".to_string(),
                superseded_source: rep.source,
                superseded_value: rep.value,
                kept_sources: vec![armor
                    .map_or("DEF actuelle", |a| a.name.as_str())
                    .to_string()],
                kept_value: normal_total,
                note: Some(
                    "Ne se cumule pas avec une armure ou un autre bonus de DEF magique".to_string(),
                ),
            });
        }
    } else {
        eval.magic_bonus_defense = normal_magic_def;
    }

    // Armes de Parade : cumulables avec les autres bonus de DEF magique (exception officielle CPG).
    let mut parrying_cands = Vec::new();
    for w in record.weapons.iter().filter(|w| w.is_equipped) {
        if w.tier != EquipmentTier::Magic {
            continue;
        }
        if let Some(parry_def) = w.magic_properties.iter().find_map(|p| match p {
            WeaponMagicProperty::Parrying { defense_bonus } if *defense_bonus > 0 => {
                Some(*defense_bonus)
            }
            _ => None,
        }) {
            parrying_cands.push(BonusCandidate {
                source: format!("{} (Parade)", w.name),
                value: parry_def,
                tag: None,
            });
        }
    }
    let (parry_total, _) = resolve_top_k(
        "DEF (Parade)",
        parrying_cands,
        max_stack,
        &mut eval.summary.superseded_bonuses,
    );
    eval.parrying_bonus_defense = parry_total;
    eval.summary.parrying_defense_bonus = parry_total;
}

/// Évalue l'ensemble de l'équipement magique et des règles de cumul/limitations.
pub(crate) fn evaluate_magic_equipment(
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
) -> MagicEquipmentEvaluation {
    let rules_cfg = record.magic_rules.clone().unwrap_or_default();
    let max_stack_u8: u8 = if rules_cfg.setting == MagicSetting::HighFantasy {
        2
    } else {
        1
    };
    let max_stack = usize::from(max_stack_u8);

    let mut eval = MagicEquipmentEvaluation::default();
    eval.summary.setting = rules_cfg.setting;
    eval.summary.max_stack = max_stack_u8;
    eval.summary.recommended_major_item_cap =
        recommended_major_item_cap(record.level, rules_cfg.setting);
    eval.summary.recommended_total_limit = recommended_total_limit(record.level, rules_cfg.setting);

    evaluate_stat_and_resource_pools(record, max_stack, &mut eval);
    evaluate_defense_and_parrying(record, armor, shield, &rules_cfg, max_stack, &mut eval);

    let mut total_magic_level = eval
        .summary
        .armor_magic_level
        .saturating_add(eval.summary.shield_magic_level);
    let cap = eval.summary.recommended_major_item_cap;

    if armor.is_some() && eval.summary.armor_magic_level > cap && cap >= 0 {
        let name = effective_armor_custom(record)
            .and_then(|c| c.custom_name.as_deref())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| armor.map(|a| a.name.as_str()))
            .unwrap_or("Armure");
        eval.summary
            .over_cap_items
            .push(format!("{name} (NM {})", eval.summary.armor_magic_level));
    }
    if shield.is_some() && eval.summary.shield_magic_level > cap && cap >= 0 {
        let name = effective_shield_custom(record)
            .and_then(|c| c.custom_name.as_deref())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| shield.map(|s| s.name.as_str()))
            .unwrap_or("Bouclier");
        eval.summary
            .over_cap_items
            .push(format!("{name} (NM {})", eval.summary.shield_magic_level));
    }

    for w in record.weapons.iter().filter(|w| w.is_equipped) {
        let nm = compute_weapon_magic_level(w);
        total_magic_level = total_magic_level.saturating_add(nm);
        if nm > cap && nm > 0 {
            eval.summary
                .over_cap_items
                .push(format!("{} (NM {nm})", w.name));
        }
    }

    for item in &record.magic_items {
        let nm = compute_magic_item_level(item);
        eval.summary.item_magic_levels.insert(item.id.clone(), nm);
        let price = compute_magic_item_estimated_price(item, nm);
        if !price.is_empty() {
            eval.summary
                .item_estimated_prices
                .insert(item.id.clone(), price);
        }
        if item.equipped {
            total_magic_level = total_magic_level.saturating_add(nm);
            if nm > cap && nm > 0 {
                eval.summary
                    .over_cap_items
                    .push(format!("{} (NM {nm})", item.name));
            }
        }
    }

    eval.summary.total_magic_level = total_magic_level;
    eval.summary.exceeds_total_limit = total_magic_level > eval.summary.recommended_total_limit;
    eval.summary.slot_warnings = check_slot_warnings(&record.magic_items);

    let threshold = rules_cfg
        .brulepeste_threshold_override
        .unwrap_or(eval.summary.recommended_total_limit)
        .max(0);
    eval.summary.brulepeste_threshold = threshold;
    eval.summary.brulepeste_active = rules_cfg.brulepeste;
    if rules_cfg.brulepeste && total_magic_level > threshold {
        let penalty = total_magic_level - threshold;
        eval.summary.brulepeste_penalty = penalty;
        eval.situational_notes.push(format!(
            "Brûlepeste : -{penalty} à tous les tests (NM {total_magic_level}/{threshold})"
        ));
    }

    eval
}

/// Résout la combinaison arme à distance / projectiles selon les règles LDB & Compagnon.
pub(crate) fn resolve_weapon_and_ammo_bonuses(
    w: &CharacterWeaponInstance,
    setting: MagicSetting,
) -> WeaponAmmoResolution {
    let is_high = setting == MagicSetting::HighFantasy;
    let w_magic = if w.tier == EquipmentTier::Magic {
        w.magic_bonus.max(0)
    } else {
        0
    };
    let w_qual_atk =
        if w.tier == EquipmentTier::Quality && w.quality_target == WeaponQualityTarget::Attack {
            1
        } else {
            0
        };
    let w_qual_dm =
        if w.tier == EquipmentTier::Quality && w.quality_target == WeaponQualityTarget::Damage {
            1
        } else {
            0
        };
    let quality_label = match (w.tier, w.quality_target) {
        (EquipmentTier::Quality, WeaponQualityTarget::Attack) => {
            Some("Qualité (+1 ATQ)".to_string())
        }
        (EquipmentTier::Quality, WeaponQualityTarget::Damage) => {
            Some("Qualité (+1 DM)".to_string())
        }
        _ => None,
    };

    match &w.ammo {
        WeaponAmmoConfig::Standard => WeaponAmmoResolution {
            bonus_attack: w_magic + w_qual_atk,
            bonus_damage: w_magic + w_qual_dm,
            range_bonus_meters: 0,
            quality_label,
        },
        WeaponAmmoConfig::Quality => {
            if w.tier == EquipmentTier::Magic {
                // Non cumulable : arme magique prime sur projectile de qualité.
                WeaponAmmoResolution {
                    bonus_attack: w_magic,
                    bonus_damage: w_magic,
                    range_bonus_meters: 0,
                    quality_label: None,
                }
            } else {
                // Qualité + Qualité sont cumulables (+1 ATQ / +1 DM).
                WeaponAmmoResolution {
                    bonus_attack: w_qual_atk,
                    bonus_damage: w_qual_dm + 1,
                    range_bonus_meters: 0,
                    quality_label,
                }
            }
        }
        WeaponAmmoConfig::Magic { bonus } => {
            let a_magic = (*bonus).max(0);
            if w.tier != EquipmentTier::Magic {
                // Non cumulable : projectile magique prime sur arme normale/qualité.
                WeaponAmmoResolution {
                    bonus_attack: a_magic,
                    bonus_damage: a_magic,
                    range_bonus_meters: 0,
                    quality_label,
                }
            } else if is_high {
                // High Fantasy : cumul arme magique + projectile magique.
                WeaponAmmoResolution {
                    bonus_attack: w_magic.saturating_add(a_magic),
                    bonus_damage: w_magic.saturating_add(a_magic),
                    range_bonus_meters: 0,
                    quality_label: None,
                }
            } else {
                // Classique / Low : max(arme, projectile) + portée +(10 m × min).
                let best = w_magic.max(a_magic);
                let lowest = w_magic.min(a_magic);
                WeaponAmmoResolution {
                    bonus_attack: best,
                    bonus_damage: best,
                    range_bonus_meters: lowest.saturating_mul(10),
                    quality_label: None,
                }
            }
        }
    }
}

/// Ajoute un bonus en mètres à une chaîne de portée (ex. `"30 m"` + 20 -> `"50 m"`).
pub(crate) fn add_meters_to_range(range: &str, extra_meters: i32) -> String {
    if extra_meters <= 0 {
        return range.to_string();
    }
    let trimmed = range.trim();
    if let Some(pos) = trimmed.find(" m") {
        let prefix = &trimmed[..pos];
        let digits_start = prefix
            .rfind(|c: char| !c.is_ascii_digit())
            .map_or(0, |i| i + 1);
        if let Ok(base_m) = prefix[digits_start..].parse::<i32>() {
            let updated = base_m + extra_meters;
            return format!("{}{updated}{}", &trimmed[..digits_start], &trimmed[pos..]);
        }
    }
    format!("{trimmed} (+{extra_meters} m)")
}
