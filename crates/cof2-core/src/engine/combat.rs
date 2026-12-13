use crate::engine::bonuses::{evaluate_single_bonus, EvaluatedBonuses};
use crate::engine::diversity::{format_human_diversity_note_for_mode, has_human_diversity_rank1};
use crate::engine::equipment::get_seconde_peau_armor_id;
use crate::engine::paths::{
    get_geo_terrain_label, get_selected_geo_path_id, get_selected_pro_path_id,
    get_specialist_divine_ability_deity, has_wood_elf_racial_path, is_historical_mode,
    PATH_VOIE_DES_CAMPAGNES, PATH_VOIE_DE_L_ERUDIT, PATH_VOIE_DE_L_EXPERT,
    PATH_VOIE_DE_L_HOMME_DU_PEUPLE, PATH_VOIE_DU_COURTISAN, PATH_VOIE_DU_NANTI,
};
use crate::engine::stats::CollectedSubstitution;
use crate::models::{
    AcquiredAbility, AttackBonuses, CharacterRecord, CharacterWeaponInstance,
    ComputedCharacterSheet, StatBlock, StatCode, WeaponCategory,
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
    pub armor_penalty: i32,
    pub base_armor_penalty: i32,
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
        let is_hist = is_historical_mode(record, rules);
        if let Some(note) = format_human_diversity_note_for_mode(record.human_diversity.as_ref(), is_hist) {
            push_unique_note(&mut situational_notes, note);
        }
    }

    let base_armor_penalty = armor.map_or(0, |a| a.def.max(0));
    let mut armor_penalty = base_armor_penalty;
    if armor_penalty > 0 {
        if let Some(sp_id) = get_seconde_peau_armor_id(record) {
            if record.equipped_armor_id.as_deref() == Some(sp_id) {
                armor_penalty = (armor_penalty - 1).max(0);
            }
        }
        if record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == PATH_VOIE_DES_CAMPAGNES && a.rank == 4)
        {
            armor_penalty /= 2;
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
        armor_penalty,
        base_armor_penalty,
    }
}

fn source_suffix(source: Option<&str>) -> String {
    match source.map(str::trim).filter(|s| !s.is_empty()) {
        Some(src) => format!(" ({src})"),
        None => String::new(),
    }
}

/// Complète `situational_notes` avec les modificateurs actifs (substitutions, critique, armes, armure, divinité).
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

    // 4. Divinité choisie (Voie de Domaine ou Prêtre spécialiste Capacité divine)
    let domain_path = record
        .selected_path_ids
        .iter()
        .filter_map(|id| rules.paths.get(id))
        .find(|p| p.path_type.as_deref() == Some("domain") && p.deity.is_some());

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
    } else if let Some(deity) = get_specialist_divine_ability_deity(record, rules) {
        let mut label = if deity.domain_title.trim().is_empty() {
            format!("Divinité : {}", deity.name)
        } else {
            format!("Divinité : {} ({})", deity.name, deity.domain_title)
        };
        if !deity.sacred_weapon.trim().is_empty() {
            label.push_str(&format!(" • Arme sacrée : {}", deity.sacred_weapon));
        }
        if !deity.symbol_desc.trim().is_empty() {
            label.push_str(&format!(" • Symbole : {}", deity.symbol_desc));
        }
        if let Some(div_rank) = rules.resolve_divine_ability_rank(deity) {
            label.push_str(&format!(
                " • Capacité divine (R{}) : {}",
                deity.divine_ability.rank, div_rank.title
            ));
        }
        push_unique_note(&mut notes, label);
    }

    // 5. Pénalité d'armure effective et règles des Voies d'historique
    if sheet.base_armor_penalty > 0 {
        let armor_name = armor.map(|a| a.name.as_str()).unwrap_or("Armure");
        if sheet.armor_penalty < sheet.base_armor_penalty {
            push_unique_note(
                &mut notes,
                format!(
                    "Malus d'armure ({armor_name}) : -{} aux tests d'AGI/CON (réduit depuis -{})",
                    sheet.armor_penalty, sheet.base_armor_penalty
                ),
            );
        } else {
            push_unique_note(
                &mut notes,
                format!(
                    "Malus d'armure ({armor_name}) : -{} aux tests d'AGI/CON",
                    sheet.armor_penalty
                ),
            );
        }
    }

    if get_selected_pro_path_id(record, rules).is_some()
        && record.acquired_abilities.iter().any(|a| {
            rules
                .paths
                .get(&a.path_id)
                .and_then(|p| p.path_type.as_deref())
                == Some("historical_pro")
        })
    {
        push_unique_note(
            &mut notes,
            "Bonus communautaire : +3 aux tests d'interaction sociale avec un membre de votre communauté"
                .to_string(),
        );
    }

    if has_wood_elf_racial_path(record) {
        if let Some(geo_id) = get_selected_geo_path_id(record, rules) {
            let terrain = get_geo_terrain_label(geo_id);
            push_unique_note(
                &mut notes,
                format!(
                    "Lumière des étoiles (Elfe sauvage) : +5 aux tests de survie {terrain} (remplace forêt +3)"
                ),
            );
        }
    }

    let max_rank_of = |path_id: &str| -> u8 {
        record
            .acquired_abilities
            .iter()
            .filter(|a| a.path_id == path_id)
            .map(|a| a.rank)
            .max()
            .unwrap_or(0)
    };
    let has_rank = |path_id: &str, rank: u8| -> bool {
        record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == path_id && a.rank == rank)
    };

    let courtisan_rank = max_rank_of(PATH_VOIE_DU_COURTISAN);
    if courtisan_rank >= 1 {
        let bonus = i32::from(courtisan_rank) + 2;
        push_unique_note(
            &mut notes,
            format!("Charmant : +{bonus} CHA pour séduire, baratiner ou mentir (bonus type profil)"),
        );
    }
    if has_rank(PATH_VOIE_DU_COURTISAN, 2) {
        let bonus = i32::from(courtisan_rank) + 2;
        push_unique_note(
            &mut notes,
            format!(
                "Secrets et commérages : +{bonus} infos secrètes et perception auditive (bonus type profil)"
            ),
        );
    }
    if has_rank(PATH_VOIE_DU_COURTISAN, 3) {
        let bonus = i32::from(courtisan_rank) + 2;
        push_unique_note(
            &mut notes,
            format!(
                "Le diable est dans les détails : +{bonus} perception visuelle et détection de mensonge (bonus type profil)"
            ),
        );
    }

    let erudit_rank = max_rank_of(PATH_VOIE_DE_L_ERUDIT);
    fn erudit_domain_label(id: &str) -> &str {
        match id {
            "histoire-geographie" => "Histoire et géographie",
            "occultisme-magie" => "Occultisme et magie",
            "sciences-techniques" => "Sciences et techniques",
            "plantes-creatures" => "Plantes et créatures",
            other => other,
        }
    }
    if erudit_rank >= 1 {
        let bonus = i32::from(erudit_rank) + 2;
        let dom = record
            .path_rank_choices
            .get(&format!("{PATH_VOIE_DE_L_ERUDIT}_1"))
            .map(|s| erudit_domain_label(s))
            .unwrap_or("domaine choisi");
        push_unique_note(
            &mut notes,
            format!("Érudition ({dom}) : +{bonus} aux tests liés au domaine (bonus type profil)"),
        );
    }
    if has_rank(PATH_VOIE_DE_L_ERUDIT, 2) {
        let bonus = i32::from(erudit_rank) + 2;
        push_unique_note(
            &mut notes,
            format!("Argumenter : +{bonus} aux tests de CHA pour convaincre (bonus type profil)"),
        );
    }
    if has_rank(PATH_VOIE_DE_L_ERUDIT, 3) {
        let dom2 = record
            .path_rank_choices
            .get(&format!("{PATH_VOIE_DE_L_ERUDIT}_3"))
            .map(|s| erudit_domain_label(s))
            .unwrap_or("domaine secondaire");
        push_unique_note(
            &mut notes,
            format!("Domaine secondaire ({dom2}) : +3 aux tests liés au domaine (bonus type peuple)"),
        );
    }

    let expert_rank = max_rank_of(PATH_VOIE_DE_L_EXPERT);
    if expert_rank >= 1 {
        let bonus = i32::from(expert_rank) + 2;
        let salary = i32::from(expert_rank) * i32::from(record.level.max(1));
        let job = record
            .expert_profession
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("métier choisi");
        push_unique_note(
            &mut notes,
            format!(
                "Professionnel ({job}) : +{bonus} aux tests liés au métier (bonus type profil) ; salaire {salary} pa/jour"
            ),
        );
    }
    if has_rank(PATH_VOIE_DE_L_EXPERT, 3) {
        if let Some(talent) = record
            .expert_special_talent
            .as_deref()
            .or_else(|| {
                record
                    .path_rank_choices
                    .get(&format!("{PATH_VOIE_DE_L_EXPERT}_3"))
                    .map(String::as_str)
            })
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            push_unique_note(&mut notes, format!("Talent spécial : {talent}"));
        }
    }

    let peuple_rank = max_rank_of(PATH_VOIE_DE_L_HOMME_DU_PEUPLE);
    if has_rank(PATH_VOIE_DE_L_HOMME_DU_PEUPLE, 2) {
        let bonus = i32::from(peuple_rank) + 2;
        push_unique_note(
            &mut notes,
            format!(
                "J'ai un ami qui m'a dit... : +{bonus} INT pour rumeurs et personnalités (bonus type profil)"
            ),
        );
    }

    if let Some(sp_armor_id) = get_seconde_peau_armor_id(record) {
        let sp_name = rules
            .armors
            .get(sp_armor_id)
            .map(|a| a.name.as_str())
            .unwrap_or(sp_armor_id);
        push_unique_note(
            &mut notes,
            format!("Seconde peau : maîtrise et -1 malus avec {sp_name}"),
        );
    }

    let nanti_rank = max_rank_of(PATH_VOIE_DU_NANTI);
    if nanti_rank >= 1 {
        let pa = i32::from(nanti_rank) * 10;
        push_unique_note(
            &mut notes,
            format!("Plein aux as : {pa} pa/jour pour dépenses courantes"),
        );
    }

    sheet.situational_notes = notes;
}
