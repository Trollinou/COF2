use crate::engine::bonuses::{evaluate_single_bonus, EvaluatedBonuses};
use crate::engine::diversity::{format_human_diversity_note, has_human_diversity_rank1};
use crate::engine::stats::CollectedSubstitution;
use crate::models::{
    AcquiredAbility, AttackBonuses, CharacterRecord, CharacterWeaponInstance,
    ComputedCharacterSheet, LiteracyStatus, StatBlock, StatCode, WeaponCategory,
};
use crate::rules::{ArmorStatic, PeopleStatic, RulesDatabase, ScalingBonusRuleStatic};
use std::collections::HashMap;

pub(crate) struct CombatSummary {
    pub bab: i32,
    pub defense: i32,
    pub defense_stat: StatCode,
    pub defense_stat_source: Option<String>,
    pub effective_agi: i32,
    pub armor_defense: i32,
    pub shield_defense: i32,
    pub initiative: i32,
    pub attacks: AttackBonuses,
    pub contact_attack_stat: StatCode,
    pub contact_attack_stat_source: Option<String>,
    pub distance_attack_stat: StatCode,
    pub distance_attack_stat_source: Option<String>,
    pub updated_weapons: Vec<CharacterWeaponInstance>,
    pub situational_notes: Vec<String>,
}

fn push_unique_note(notes: &mut Vec<String>, note: String) {
    if !notes.contains(&note) {
        notes.push(note);
    }
}

fn is_weapon_eligible_for_filter(
    weapon: &CharacterWeaponInstance,
    filter: Option<&str>,
    rules: &RulesDatabase,
) -> bool {
    let Some(f) = filter else {
        return true;
    };
    if f == "any" {
        return true;
    }

    let base_w = rules.weapons.get(&weapon.weapon_ref_id);
    let tags = base_w.map(|w| w.tags.as_slice()).unwrap_or(&[]);
    let category = base_w
        .map(|w| w.category.as_str())
        .unwrap_or(weapon.category.as_str());

    match f {
        "bareHands" => {
            tags.iter().any(|t| t == "mains-nues") || weapon.weapon_ref_id == "mains-nues"
        }
        "lightWeapons" => tags.iter().any(|t| t == "legere"),
        "sabres" => tags.iter().any(|t| t == "sabre"),
        "duellisteWeapons" => tags.iter().any(|t| t == "duelliste"),
        "danseurWeapons" => tags.iter().any(|t| t == "danseur"),
        "projectiles" => {
            category == "distance"
                && !tags.iter().any(|t| t == "poudre")
                && (tags.iter().any(|t| t == "arc" || t == "arbalete")
                    || weapon.weapon_ref_id == "fronde")
        }
        "oneHanded" => base_w.map(|w| w.hands == 1).unwrap_or(true),
        _ => false,
    }
}

/// Calcule les valeurs de combat (Défense, Initiative, Attaques, Armes) et les notes situationnelles.
#[allow(clippy::too_many_arguments)]
pub(crate) fn compute_combat(
    record: &CharacterRecord,
    people: &PeopleStatic,
    final_stats: &StatBlock,
    armor: Option<&ArmorStatic>,
    shield: Option<&ArmorStatic>,
    bonuses: &mut EvaluatedBonuses,
    substitutions: &[CollectedSubstitution<'_>],
    path_situational_notes: &[String],
    effective_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
    non_stacking_best: &mut HashMap<String, i32>,
) -> CombatSummary {
    let level = record.level as i32;
    let bab = level.min(10);

    let mut situational_notes = Vec::new();
    for n in path_situational_notes {
        push_unique_note(&mut situational_notes, n.clone());
    }
    for n in &bonuses.rd_notes {
        push_unique_note(&mut situational_notes, n.clone());
    }
    if let Some(age_note) = crate::engine::age::age_situational_note(
        record.starting_age_category,
        record.very_young_bonus,
    ) {
        push_unique_note(&mut situational_notes, age_note);
    }

    if let Some(ref id) = record.equipped_armor_id {
        if armor.is_none() {
            push_unique_note(
                &mut situational_notes,
                format!("Armure introuvable dans le compendium : {id}"),
            );
        }
    }
    if let Some(ref id) = record.equipped_shield_id {
        if shield.is_none() {
            push_unique_note(
                &mut situational_notes,
                format!("Bouclier introuvable dans le compendium : {id}"),
            );
        }
    }

    // Substitutions de défense
    let mut defense_stat = StatCode::AGI;
    let mut defense_stat_source: Option<String> = None;

    let raw_agi = final_stats.get(StatCode::AGI);
    let mut effective_agi = armor.and_then(|a| a.max_agi).map_or(raw_agi, |cap| raw_agi.min(cap));

    let def_subs: Vec<&CollectedSubstitution<'_>> = substitutions
        .iter()
        .filter(|s| s.rule.target == "defense")
        .collect();

    for sub in &def_subs {
        let rep_val = final_stats.get(sub.rule.replacement_stat);
        let capped_rep = armor
            .and_then(|a| a.max_agi)
            .map_or(rep_val, |cap| rep_val.min(cap));

        if capped_rep > effective_agi {
            effective_agi = capped_rep;
            defense_stat = sub.rule.replacement_stat;
            defense_stat_source = sub.rule.source_name.clone();
        }
    }

    // Fallback défensif si la stat de substitution n'a pas été retenue
    for sub in &def_subs {
        if let Some(ref fb) = sub.rule.fallback_defense_bonus {
            if defense_stat != sub.rule.replacement_stat {
                let fb_rule = ScalingBonusRuleStatic {
                    target: "defense".to_string(),
                    flat: Some(fb.flat),
                    stat: None,
                    per_rank: None,
                    per_level: None,
                    at_rank: fb.at_rank.clone(),
                    at_level: None,
                    cap: None,
                    condition: None,
                    non_stacking_group: None,
                    note: None,
                };
                evaluate_single_bonus(
                    &fb_rule,
                    sub.path_id,
                    sub.rank,
                    level,
                    armor,
                    shield,
                    final_stats,
                    effective_abilities,
                    rules,
                    non_stacking_best,
                    bonuses,
                );
            }
        }
    }

    let armor_defense = armor.map_or(0, |a| a.def);
    let shield_defense = shield.map_or(0, |s| s.def);

    let mut path_bonus_defense = bonuses.defense;

    if let Some(ref eq_rules) = people.equipment_rules {
        if let Some(bonus) = eq_rules.size_defense_bonus {
            path_bonus_defense += bonus;
        }
        let has_size_notes = eq_rules
            .size_notes
            .as_ref()
            .is_some_and(|notes| !notes.is_empty());
        if let Some(ref notes) = eq_rules.size_notes {
            for n in notes {
                push_unique_note(&mut situational_notes, n.clone());
            }
        }
        if !has_size_notes {
            if let Some(summary_text) = eq_rules
                .summary
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                push_unique_note(&mut situational_notes, summary_text.to_string());
            }
        }
    }

    if let Some(arm) = armor {
        if let Some(ref n) = arm.notes {
            push_unique_note(&mut situational_notes, format!("{} : {}", arm.name, n));
        }
    }

    if has_human_diversity_rank1(record) {
        if let Some(note) = format_human_diversity_note(record.human_diversity.as_ref()) {
            push_unique_note(&mut situational_notes, note);
        }
    }

    let defense = 10 + effective_agi + armor_defense + shield_defense + path_bonus_defense;

    // Substitutions d'attaques générales
    let mut contact_attack_stat = StatCode::FOR;
    let mut contact_attack_stat_source: Option<String> = None;
    let mut distance_attack_stat = StatCode::AGI;
    let mut distance_attack_stat_source: Option<String> = None;

    for sub in substitutions.iter().filter(|s| {
        s.rule.target == "attackContact"
            && s.rule
                .weapon_filter
                .as_deref()
                .is_none_or(|f| f == "any")
    }) {
        let rep_val = final_stats.get(sub.rule.replacement_stat);
        let cur_val = final_stats.get(contact_attack_stat);
        if rep_val > cur_val {
            contact_attack_stat = sub.rule.replacement_stat;
            contact_attack_stat_source = sub.rule.source_name.clone();
        }
    }

    for sub in substitutions.iter().filter(|s| {
        s.rule.target == "attackDistance"
            && s.rule
                .weapon_filter
                .as_deref()
                .is_none_or(|f| f == "any")
    }) {
        let rep_val = final_stats.get(sub.rule.replacement_stat);
        let cur_val = final_stats.get(distance_attack_stat);
        if rep_val > cur_val {
            distance_attack_stat = sub.rule.replacement_stat;
            distance_attack_stat_source = sub.rule.source_name.clone();
        }
    }

    let stat_contact = final_stats.get(contact_attack_stat);
    let stat_distance = final_stats.get(distance_attack_stat);
    let stat_vol = final_stats.get(StatCode::VOL);
    let stat_per = final_stats.get(StatCode::PER);

    let attacks = AttackBonuses {
        contact: bab + stat_contact + bonuses.atk_contact,
        distance: bab + stat_distance + bonuses.atk_distance,
        magique: bab + stat_vol + bonuses.atk_magic,
    };

    // Évaluation des instances d'armes
    let updated_weapons = record
        .weapons
        .iter()
        .cloned()
        .map(|mut w| {
            let base_w = rules.weapons.get(&w.weapon_ref_id);
            let is_contact = w.category == WeaponCategory::Contact;
            let default_stat = base_w
                .and_then(|bw| bw.attack_stat)
                .unwrap_or(if is_contact { StatCode::FOR } else { StatCode::AGI });
            let mut best_stat = default_stat;
            let mut best_source = base_w
                .filter(|bw| bw.attack_stat.is_some())
                .map(|bw| bw.name.clone());
            let mut best_mod = final_stats.get(default_stat);

            let target = if is_contact {
                "attackContact"
            } else {
                "attackDistance"
            };

            for sub in substitutions.iter().filter(|s| s.rule.target == target) {
                if is_weapon_eligible_for_filter(&w, sub.rule.weapon_filter.as_deref(), rules) {
                    let rep_mod = final_stats.get(sub.rule.replacement_stat);
                    if rep_mod > best_mod {
                        best_stat = sub.rule.replacement_stat;
                        best_source = sub.rule.source_name.clone();
                        best_mod = rep_mod;
                    }
                }
            }

            w.attack_stat_used = Some(best_stat);
            w.attack_stat_source = best_source;
            w
        })
        .collect();

    let initiative = 10 + stat_per + bonuses.initiative;

    CombatSummary {
        bab,
        defense,
        defense_stat,
        defense_stat_source,
        effective_agi,
        armor_defense,
        shield_defense,
        initiative,
        attacks,
        contact_attack_stat,
        contact_attack_stat_source,
        distance_attack_stat,
        distance_attack_stat_source,
        updated_weapons,
        situational_notes,
    }
}

fn source_suffix(source: Option<&str>) -> String {
    match source.map(str::trim).filter(|s| !s.is_empty()) {
        Some(src) => format!(" ({src})"),
        None => String::new(),
    }
}

/// Complète `situational_notes` avec les modificateurs actifs (substitutions, critique, armes, armure, littératie, divinité).
pub(crate) fn enrich_situational_notes(
    sheet: &mut ComputedCharacterSheet,
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    rules: &RulesDatabase,
) {
    let mut notes = std::mem::take(&mut sheet.situational_notes);

    // 1. Substitutions de caractéristiques actives
    if sheet.defense_stat != StatCode::AGI {
        push_unique_note(
            &mut notes,
            format!(
                "Défense : {:?} au lieu d'AGI{}",
                sheet.defense_stat,
                source_suffix(sheet.defense_stat_source.as_deref())
            ),
        );
    }
    if sheet.contact_attack_stat != StatCode::FOR {
        push_unique_note(
            &mut notes,
            format!(
                "Attaque contact : {:?} au lieu de FOR{}",
                sheet.contact_attack_stat,
                source_suffix(sheet.contact_attack_stat_source.as_deref())
            ),
        );
    }
    if sheet.distance_attack_stat != StatCode::AGI {
        push_unique_note(
            &mut notes,
            format!(
                "Attaque distance : {:?} au lieu d'AGI{}",
                sheet.distance_attack_stat,
                source_suffix(sheet.distance_attack_stat_source.as_deref())
            ),
        );
    }

    // 2. Critique étendu et modificateurs d'armes actifs
    if sheet.path_crit_range_bonus > 0 {
        let crit_min = (20 - sheet.path_crit_range_bonus).max(15);
        push_unique_note(&mut notes, format!("Critique étendu : {crit_min}–20"));
    }

    for wm in &sheet.active_weapon_modifiers {
        if let Some(wm_note) = wm.note.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let formatted = match wm.source_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                Some(src) if !wm_note.to_lowercase().contains(&src.to_lowercase()) => {
                    format!("{src} : {wm_note}")
                }
                _ => wm_note.to_string(),
            };
            push_unique_note(&mut notes, formatted);
        }
    }

    // 3. Malus de magie en armure sur les sorts acquis
    if let Some(arm) = armor {
        let acquired_spell_costs: Vec<i32> = record
            .acquired_abilities
            .iter()
            .filter_map(|acq| {
                let key = format!("{}_{}", acq.path_id, acq.rank);
                sheet.armor_spell_costs.get(&key).copied()
            })
            .filter(|&c| c > 0)
            .collect();

        if let (Some(&min_cost), Some(&max_cost)) = (
            acquired_spell_costs.iter().min(),
            acquired_spell_costs.iter().max(),
        ) {
            let penalty_text = if min_cost == max_cost {
                format!("Magie en armure ({}) : +{min_cost} PM par sort", arm.name)
            } else {
                format!(
                    "Magie en armure ({}) : +{min_cost} à +{max_cost} PM par sort",
                    arm.name
                )
            };
            push_unique_note(&mut notes, penalty_text);
        }
    }

    // 4. Note d'alphabétisation (INT)
    if sheet.languages_info.literacy != LiteracyStatus::Literate {
        let literacy_note = sheet
            .languages_info
            .int_note
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| match sheet.languages_info.literacy {
                LiteracyStatus::Illiterate => "Illettré".to_string(),
                LiteracyStatus::Hesitant => "Lecture hésitante".to_string(),
                LiteracyStatus::Literate => String::new(),
            });
        if !literacy_note.is_empty() {
            push_unique_note(&mut notes, literacy_note);
        }
    }

    // 5. Divinité choisie (Voie de Domaine)
    let domain_path = record
        .selected_path_ids
        .iter()
        .filter_map(|id| rules.paths.get(id))
        .find(|p| p.path_type.as_deref() == Some("domain") && p.deity.is_some())
        .or_else(|| {
            record.deity.as_deref().and_then(|deity_name| {
                rules.paths.values().find(|p| {
                    p.path_type.as_deref() == Some("domain")
                        && p.deity
                            .as_deref()
                            .is_some_and(|d| d.eq_ignore_ascii_case(deity_name.trim()))
                })
            })
        });

    if let Some(dp) = domain_path {
        if let Some(deity_name) = dp.deity.as_deref().or(record.deity.as_deref()) {
            let mut label = match dp.domain_title.as_deref().map(str::trim).filter(|s| !s.is_empty())
            {
                Some(dom) => format!("Divinité : {deity_name} ({dom})"),
                None => format!("Divinité : {deity_name}"),
            };
            if let Some(weapon) = dp
                .sacred_weapon
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                label.push_str(&format!(" • Arme : {weapon}"));
            }
            if let Some(symbol) = dp
                .symbol_desc
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                label.push_str(&format!(" • Symbole : {symbol}"));
            }
            push_unique_note(&mut notes, label);
        }
    }

    sheet.situational_notes = notes;
}
