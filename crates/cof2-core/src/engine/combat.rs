use crate::engine::bonuses::{evaluate_fallback_defense_bonus, EvaluatedBonuses};
use crate::engine::diversity::{format_human_diversity_note_for_record, has_human_diversity_rank1};
use crate::engine::equipment::get_seconde_peau_armor_id;
use crate::engine::magic_items::MagicEquipmentEvaluation;
use crate::engine::paths::{
    get_geo_terrain_label, get_selected_geo_path_id, get_selected_pro_path_id,
    get_specialist_divine_ability_deity, has_wood_elf_racial_path, is_historical_mode,
    KEY_ERUDIT_R1, KEY_ERUDIT_R3, KEY_EXPERT_R3, PATH_VOIE_DES_CAMPAGNES, PATH_VOIE_DE_L_ERUDIT,
    PATH_VOIE_DE_L_EXPERT, PATH_VOIE_DE_L_HOMME_DU_PEUPLE, PATH_VOIE_DU_COURTISAN,
    PATH_VOIE_DU_NANTI,
};
use crate::engine::stats::CollectedSubstitution;
use crate::engine::ComputeContext;
use crate::models::{
    AttackBonuses, CharacterRecord, CharacterWeaponInstance, ComputedCharacterSheet, StatBlock,
    StatCode, WeaponCategory,
};
use crate::rules::{ArmorStatic, PathType, RulesDatabase, SubstitutionTarget, WeaponFilter};
use std::collections::HashSet;
use std::fmt::Write;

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
    pub situational_notes: Vec<String>,
    pub armor_penalty: i32,
    pub base_armor_penalty: i32,
}

struct NoteCollector {
    notes: Vec<String>,
    seen: HashSet<String>,
}

impl NoteCollector {
    fn new() -> Self {
        Self {
            notes: Vec::new(),
            seen: HashSet::new(),
        }
    }

    fn from_existing(existing: Vec<String>) -> Self {
        let seen: HashSet<String> = existing.iter().cloned().collect();
        Self {
            notes: existing,
            seen,
        }
    }

    fn push_str(&mut self, note: &str) {
        if !self.seen.contains(note) {
            let owned = note.to_string();
            self.seen.insert(owned.clone());
            self.notes.push(owned);
        }
    }

    fn push(&mut self, note: String) {
        if self.seen.insert(note.clone()) {
            self.notes.push(note);
        }
    }

    fn into_vec(self) -> Vec<String> {
        self.notes
    }
}

fn is_weapon_eligible_for_filter(
    weapon: &CharacterWeaponInstance,
    filter: Option<WeaponFilter>,
    rules: &RulesDatabase,
) -> bool {
    let Some(f) = filter else {
        return true;
    };
    if f == WeaponFilter::Any {
        return true;
    }

    let base_w = rules.weapons.get(&weapon.weapon_ref_id);
    let tags = base_w.map_or(&[][..], |w| w.tags.as_slice());
    let category = base_w.map_or(weapon.category, |w| w.category);

    match f {
        WeaponFilter::Any => true,
        WeaponFilter::BareHands => {
            tags.iter().any(|t| t == "mains-nues") || weapon.weapon_ref_id == "mains-nues"
        }
        WeaponFilter::LightWeapons => tags.iter().any(|t| t == "legere"),
        WeaponFilter::Sabres => tags.iter().any(|t| t == "sabre"),
        WeaponFilter::DuellisteWeapons => tags.iter().any(|t| t == "duelliste"),
        WeaponFilter::DanseurWeapons => tags.iter().any(|t| t == "danseur"),
        WeaponFilter::Projectiles => {
            category == WeaponCategory::Distance
                && !tags.iter().any(|t| t == "poudre")
                && (tags.iter().any(|t| t == "arc" || t == "arbalete")
                    || weapon.weapon_ref_id == "fronde")
        }
        WeaponFilter::OneHanded => base_w.is_none_or(|w| w.hands == 1),
    }
}

fn collect_initial_combat_notes(
    ctx: &ComputeContext<'_>,
    bonuses: &EvaluatedBonuses,
    path_situational_notes: &[String],
    magic_eval: &MagicEquipmentEvaluation,
) -> Vec<String> {
    let mut collector = NoteCollector::new();
    for n in path_situational_notes {
        collector.push_str(n);
    }
    for n in &bonuses.rd_notes {
        collector.push_str(n);
    }
    for n in &magic_eval.situational_notes {
        collector.push_str(n);
    }
    if let Some(age_note) = crate::engine::age::age_situational_note(
        ctx.record.starting_age_category,
        ctx.record.very_young_bonus,
    ) {
        collector.push(age_note);
    }
    if let Some(ref id) = ctx.record.equipped_armor_id {
        if ctx.armor.is_none() {
            collector.push(format!("Armure introuvable dans le compendium : {id}"));
        }
    }
    if let Some(ref id) = ctx.record.equipped_shield_id {
        if ctx.shield.is_none() {
            collector.push(format!("Bouclier introuvable dans le compendium : {id}"));
        }
    }
    if let Some(ref eq_rules) = ctx.people.equipment_rules {
        let has_size_notes = eq_rules.size_notes.as_ref().is_some_and(|n| !n.is_empty());
        if let Some(ref notes) = eq_rules.size_notes {
            for n in notes {
                collector.push_str(n);
            }
        }
        if !has_size_notes {
            if let Some(summary) = eq_rules
                .summary
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                collector.push_str(summary);
            }
        }
    }
    if let Some(arm) = ctx.armor {
        if let Some(ref n) = arm.notes {
            collector.push(format!("{} : {n}", arm.name));
        }
    }
    if has_human_diversity_rank1(ctx.record) {
        let is_hist = is_historical_mode(ctx.record, ctx.rules);
        if let Some(note) = format_human_diversity_note_for_record(ctx.record, is_hist) {
            collector.push(note);
        }
    }
    collector.into_vec()
}

struct DefenseResult {
    defense: i32,
    defense_stat: StatCode,
    defense_stat_source: Option<String>,
    effective_agi: i32,
    armor_defense: i32,
    shield_defense: i32,
}

fn resolve_defense(
    ctx: &ComputeContext<'_>,
    final_stats: &StatBlock,
    bonuses: &mut EvaluatedBonuses,
    substitutions: &[CollectedSubstitution<'_>],
    magic_eval: &MagicEquipmentEvaluation,
) -> DefenseResult {
    let mut defense_stat = StatCode::AGI;
    let mut defense_stat_source: Option<String> = None;

    let raw_agi = final_stats.get(StatCode::AGI);
    let max_agi = ctx.armor.and_then(|a| a.max_agi);
    let mut effective_agi = max_agi.map_or(raw_agi, |cap| raw_agi.min(cap));

    for sub in substitutions
        .iter()
        .filter(|s| s.rule.target == SubstitutionTarget::Defense)
    {
        let rep_val = final_stats.get(sub.rule.replacement_stat);
        let capped_rep = max_agi.map_or(rep_val, |cap| rep_val.min(cap));
        if capped_rep > effective_agi {
            effective_agi = capped_rep;
            defense_stat = sub.rule.replacement_stat;
            defense_stat_source.clone_from(&sub.rule.source_name);
        }
    }

    for sub in substitutions
        .iter()
        .filter(|s| s.rule.target == SubstitutionTarget::Defense)
    {
        if let Some(ref fb) = sub.rule.fallback_defense_bonus {
            if defense_stat != sub.rule.replacement_stat {
                evaluate_fallback_defense_bonus(
                    fb,
                    sub.path_id,
                    sub.rank,
                    ctx.effective_abilities,
                    ctx.rules,
                    bonuses,
                );
            }
        }
    }

    let armor_defense = if magic_eval.replace_armor_base_with_zero {
        0
    } else {
        ctx.armor.map_or(0, |a| a.def)
    };
    let shield_defense = ctx.shield.map_or(0, |s| s.def);
    let size_bonus = ctx
        .people
        .equipment_rules
        .as_ref()
        .and_then(|er| er.size_defense_bonus)
        .unwrap_or(0);
    let defense = 10i32
        .saturating_add(effective_agi)
        .saturating_add(armor_defense)
        .saturating_add(shield_defense)
        .saturating_add(bonuses.defense)
        .saturating_add(magic_eval.magic_bonus_defense)
        .saturating_add(magic_eval.parrying_bonus_defense)
        .saturating_add(size_bonus);

    DefenseResult {
        defense,
        defense_stat,
        defense_stat_source,
        effective_agi,
        armor_defense,
        shield_defense,
    }
}

fn compute_armor_penalty(
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    magic_reduction: i32,
) -> (i32, i32) {
    let base_armor_penalty = armor.map_or(0, |a| a.def.max(0));
    let mut armor_penalty = base_armor_penalty.saturating_sub(magic_reduction).max(0);
    if armor_penalty > 0 {
        if let Some(sp_id) = get_seconde_peau_armor_id(record) {
            if record.equipped_armor_id.as_deref() == Some(sp_id) {
                armor_penalty = (armor_penalty - 1).max(0);
            }
        }
        if record.acquired_abilities.iter().any(|a| {
            (a.path_id == PATH_VOIE_DES_CAMPAGNES && a.rank == 4)
                || (a.path_id == "voie-de-la-guerre" && a.rank == 1)
        }) {
            armor_penalty /= 2;
        }
    }
    (base_armor_penalty, armor_penalty)
}

fn best_general_attack_stat(
    default_stat: StatCode,
    target: SubstitutionTarget,
    final_stats: &StatBlock,
    substitutions: &[CollectedSubstitution<'_>],
) -> (StatCode, Option<String>) {
    let mut best_stat = default_stat;
    let mut best_source: Option<String> = None;
    let mut best_val = final_stats.get(default_stat);

    for sub in substitutions.iter().filter(|s| {
        s.rule.target == target && s.rule.weapon_filter.is_none_or(|f| f == WeaponFilter::Any)
    }) {
        let rep_val = final_stats.get(sub.rule.replacement_stat);
        if rep_val > best_val {
            best_stat = sub.rule.replacement_stat;
            best_source.clone_from(&sub.rule.source_name);
            best_val = rep_val;
        }
    }
    (best_stat, best_source)
}

/// Met à jour en place la caractéristique d'attaque retenue pour chaque arme équipée.
pub(crate) fn resolve_weapon_instances(
    weapons: &mut [CharacterWeaponInstance],
    final_stats: &StatBlock,
    substitutions: &[CollectedSubstitution<'_>],
    rules: &RulesDatabase,
) {
    for w in weapons {
        let base_w = rules.weapons.get(&w.weapon_ref_id);
        let is_contact = w.category == WeaponCategory::Contact;
        let default_stat = base_w
            .and_then(|bw| bw.attack_stat)
            .unwrap_or(if is_contact {
                StatCode::FOR
            } else {
                StatCode::AGI
            });
        let mut best_stat = default_stat;
        let mut best_source = base_w
            .filter(|bw| bw.attack_stat.is_some())
            .map(|bw| bw.name.clone());
        let mut best_mod = final_stats.get(default_stat);

        let target = if is_contact {
            SubstitutionTarget::AttackContact
        } else {
            SubstitutionTarget::AttackDistance
        };

        for sub in substitutions.iter().filter(|s| s.rule.target == target) {
            if is_weapon_eligible_for_filter(w, sub.rule.weapon_filter, rules) {
                let rep_mod = final_stats.get(sub.rule.replacement_stat);
                if rep_mod > best_mod {
                    best_stat = sub.rule.replacement_stat;
                    best_source.clone_from(&sub.rule.source_name);
                    best_mod = rep_mod;
                }
            }
        }

        w.attack_stat_used = Some(best_stat);
        w.attack_stat_source = best_source;
    }
}

/// Calcule les valeurs de combat (Défense, Initiative, Attaques) et les notes initiales.
pub(crate) fn compute_combat(
    ctx: &ComputeContext<'_>,
    final_stats: &StatBlock,
    bonuses: &mut EvaluatedBonuses,
    substitutions: &[CollectedSubstitution<'_>],
    path_situational_notes: &[String],
    magic_eval: &MagicEquipmentEvaluation,
) -> CombatSummary {
    let bab = i32::from(ctx.record.level).min(10);
    let situational_notes =
        collect_initial_combat_notes(ctx, bonuses, path_situational_notes, magic_eval);
    let def_res = resolve_defense(ctx, final_stats, bonuses, substitutions, magic_eval);
    let (base_armor_penalty, armor_penalty) =
        compute_armor_penalty(ctx.record, ctx.armor, magic_eval.armor_penalty_reduction);

    let (contact_attack_stat, contact_attack_stat_source) = best_general_attack_stat(
        StatCode::FOR,
        SubstitutionTarget::AttackContact,
        final_stats,
        substitutions,
    );
    let (distance_attack_stat, distance_attack_stat_source) = best_general_attack_stat(
        StatCode::AGI,
        SubstitutionTarget::AttackDistance,
        final_stats,
        substitutions,
    );

    let attacks = AttackBonuses {
        contact: bab
            .saturating_add(final_stats.get(contact_attack_stat))
            .saturating_add(bonuses.atk_contact),
        distance: bab
            .saturating_add(final_stats.get(distance_attack_stat))
            .saturating_add(bonuses.atk_distance),
        magique: bab
            .saturating_add(final_stats.get(StatCode::VOL))
            .saturating_add(bonuses.atk_magic)
            .saturating_add(magic_eval.magic_bonus_attack_magic),
    };
    let initiative = 10i32
        .saturating_add(final_stats.get(StatCode::PER))
        .saturating_add(bonuses.initiative);

    CombatSummary {
        bab,
        defense: def_res.defense,
        defense_stat: def_res.defense_stat,
        defense_stat_source: def_res.defense_stat_source,
        effective_agi: def_res.effective_agi,
        armor_defense: def_res.armor_defense,
        shield_defense: def_res.shield_defense,
        initiative,
        attacks,
        contact_attack_stat,
        contact_attack_stat_source,
        distance_attack_stat,
        distance_attack_stat_source,
        situational_notes,
        armor_penalty,
        base_armor_penalty,
    }
}

fn write_source_suffix(buf: &mut String, source: Option<&str>) {
    if let Some(src) = source.map(str::trim).filter(|s| !s.is_empty()) {
        let _ = write!(buf, " ({src})");
    }
}

fn contains_ignore_case(haystack: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return true;
    }
    if haystack.is_ascii() && needle.is_ascii() {
        let n_bytes = needle.as_bytes();
        return haystack
            .as_bytes()
            .windows(n_bytes.len())
            .any(|w| w.eq_ignore_ascii_case(n_bytes));
    }
    haystack.to_lowercase().contains(&needle.to_lowercase())
}

fn append_substitution_notes(collector: &mut NoteCollector, sheet: &ComputedCharacterSheet) {
    if sheet.defense_stat != StatCode::AGI {
        let mut msg = format!("Défense : {:?} au lieu d'AGI", sheet.defense_stat);
        write_source_suffix(&mut msg, sheet.defense_stat_source.as_deref());
        collector.push(msg);
    }
    if sheet.contact_attack_stat != StatCode::FOR {
        let mut msg = format!(
            "Attaque contact : {:?} au lieu de FOR",
            sheet.contact_attack_stat
        );
        write_source_suffix(&mut msg, sheet.contact_attack_stat_source.as_deref());
        collector.push(msg);
    }
    if sheet.distance_attack_stat != StatCode::AGI {
        let mut msg = format!(
            "Attaque distance : {:?} au lieu d'AGI",
            sheet.distance_attack_stat
        );
        write_source_suffix(&mut msg, sheet.distance_attack_stat_source.as_deref());
        collector.push(msg);
    }
}

fn append_combat_modifier_notes(collector: &mut NoteCollector, sheet: &ComputedCharacterSheet) {
    if sheet.path_crit_range_bonus > 0 {
        let crit_min = (20 - sheet.path_crit_range_bonus).max(15);
        collector.push(format!("Critique étendu : {crit_min}–20"));
    }

    for wm in &sheet.active_weapon_modifiers {
        if let Some(wm_note) = wm.note.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            match wm
                .source_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                Some(src) if !contains_ignore_case(wm_note, src) => {
                    collector.push(format!("{src} : {wm_note}"));
                }
                _ => collector.push_str(wm_note),
            }
        }
    }
}

fn append_armor_spell_notes(
    collector: &mut NoteCollector,
    sheet: &ComputedCharacterSheet,
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
) {
    let Some(arm) = armor else {
        return;
    };
    let mut range: Option<(i32, i32)> = None;
    let mut key = String::new();
    for acq in &record.acquired_abilities {
        key.clear();
        let _ = write!(key, "{}_{}", acq.path_id, acq.rank);
        if let Some(&cost) = sheet.armor_spell_costs.get(&key) {
            if cost > 0 {
                range = Some(match range {
                    Some((min_c, max_c)) => (min_c.min(cost), max_c.max(cost)),
                    None => (cost, cost),
                });
            }
        }
    }
    if let Some((min_cost, max_cost)) = range {
        if min_cost == max_cost {
            collector.push(format!(
                "Magie en armure ({}) : +{min_cost} PM par sort",
                arm.name
            ));
        } else {
            collector.push(format!(
                "Magie en armure ({}) : +{min_cost} à +{max_cost} PM par sort",
                arm.name
            ));
        }
    }
}

fn append_deity_notes(
    collector: &mut NoteCollector,
    record: &CharacterRecord,
    rules: &RulesDatabase,
) {
    let domain_path = record
        .selected_path_ids
        .iter()
        .filter_map(|id| rules.paths.get(id))
        .find(|p| p.path_type == Some(PathType::Domain) && p.deity.is_some());

    if let Some(dp) = domain_path {
        if let Some(deity_name) = dp.deity.as_deref().or(record.deity.as_deref()) {
            let mut label = match dp
                .domain_title
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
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
                let _ = write!(label, " • Arme : {weapon}");
            }
            if let Some(symbol) = dp
                .symbol_desc
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                let _ = write!(label, " • Symbole : {symbol}");
            }
            collector.push(label);
        }
    } else if let Some(deity) = get_specialist_divine_ability_deity(record, rules) {
        let mut label = if deity.domain_title.trim().is_empty() {
            format!("Divinité : {}", deity.name)
        } else {
            format!("Divinité : {} ({})", deity.name, deity.domain_title)
        };
        if !deity.sacred_weapon.trim().is_empty() {
            let _ = write!(label, " • Arme sacrée : {}", deity.sacred_weapon);
        }
        if !deity.symbol_desc.trim().is_empty() {
            let _ = write!(label, " • Symbole : {}", deity.symbol_desc);
        }
        if let Some(div_rank) = rules.resolve_divine_ability_rank(deity) {
            let _ = write!(
                label,
                " • Capacité divine (R{}) : {}",
                deity.divine_ability.rank, div_rank.title
            );
        }
        collector.push(label);
    }
}

fn erudit_domain_label(id: &str) -> &str {
    match id {
        "histoire-geographie" => "Histoire et géographie",
        "occultisme-magie" => "Occultisme et magie",
        "sciences-techniques" => "Sciences et techniques",
        "plantes-creatures" => "Plantes et créatures",
        other => other,
    }
}

fn append_armor_penalty_and_geo_notes(
    collector: &mut NoteCollector,
    sheet: &ComputedCharacterSheet,
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    rules: &RulesDatabase,
) {
    if sheet.base_armor_penalty > 0 {
        let armor_name = armor.map_or("Armure", |a| a.name.as_str());
        if sheet.armor_penalty < sheet.base_armor_penalty {
            collector.push(format!(
                "Malus d'armure ({armor_name}) : -{} aux tests d'AGI/CON (réduit depuis -{})",
                sheet.armor_penalty, sheet.base_armor_penalty
            ));
        } else {
            collector.push(format!(
                "Malus d'armure ({armor_name}) : -{} aux tests d'AGI/CON",
                sheet.armor_penalty
            ));
        }
    }

    if get_selected_pro_path_id(record, rules).is_some()
        && record.acquired_abilities.iter().any(|a| {
            rules.paths.get(&a.path_id).and_then(|p| p.path_type) == Some(PathType::HistoricalPro)
        })
    {
        collector.push_str(
            "Bonus communautaire : +3 aux tests d'interaction sociale avec un membre de votre communauté",
        );
    }

    if has_wood_elf_racial_path(record) {
        if let Some(geo_id) = get_selected_geo_path_id(record, rules) {
            let terrain = get_geo_terrain_label(geo_id);
            collector.push(format!(
                "Lumière des étoiles (Elfe sauvage) : +5 aux tests de survie {terrain} (remplace forêt +3)"
            ));
        }
    }
}

fn append_erudit_and_expert_notes(
    collector: &mut NoteCollector,
    record: &CharacterRecord,
    erudit_max: u8,
    erudit_r2: bool,
    erudit_r3: bool,
    expert_max: u8,
    expert_r3: bool,
) {
    if erudit_max >= 1 {
        let bonus = i32::from(erudit_max) + 2;
        let dom = record
            .path_rank_choices
            .get(KEY_ERUDIT_R1)
            .map_or("domaine choisi", |s| erudit_domain_label(s));
        collector.push(format!(
            "Érudition ({dom}) : +{bonus} aux tests liés au domaine (bonus type profil)"
        ));
    }
    if erudit_r2 {
        let bonus = i32::from(erudit_max) + 2;
        collector.push(format!(
            "Argumenter : +{bonus} aux tests de CHA pour convaincre (bonus type profil)"
        ));
    }
    if erudit_r3 {
        let dom2 = record
            .path_rank_choices
            .get(KEY_ERUDIT_R3)
            .map_or("domaine secondaire", |s| erudit_domain_label(s));
        collector.push(format!(
            "Domaine secondaire ({dom2}) : +3 aux tests liés au domaine (bonus type peuple)"
        ));
    }
    if expert_max >= 1 {
        let bonus = i32::from(expert_max) + 2;
        let salary = i32::from(expert_max) * i32::from(record.level.max(1));
        let job = record
            .expert_profession
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("métier choisi");
        collector.push(format!(
            "Professionnel ({job}) : +{bonus} aux tests liés au métier (bonus type profil) ; salaire {salary} pa/jour"
        ));
    }
    if expert_r3 {
        if let Some(talent) = record
            .expert_special_talent
            .as_deref()
            .or_else(|| {
                record
                    .path_rank_choices
                    .get(KEY_EXPERT_R3)
                    .map(String::as_str)
            })
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            collector.push(format!("Talent spécial : {talent}"));
        }
    }
}

fn append_historical_notes(
    collector: &mut NoteCollector,
    sheet: &ComputedCharacterSheet,
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    rules: &RulesDatabase,
) {
    append_armor_penalty_and_geo_notes(collector, sheet, record, armor, rules);

    let (mut courtisan_max, mut courtisan_r2, mut courtisan_r3) = (0u8, false, false);
    let (mut erudit_max, mut erudit_r2, mut erudit_r3) = (0u8, false, false);
    let (mut expert_max, mut expert_r3) = (0u8, false);
    let (mut peuple_max, mut peuple_r2) = (0u8, false);
    let mut nanti_max = 0u8;

    for a in &record.acquired_abilities {
        match a.path_id.as_str() {
            PATH_VOIE_DU_COURTISAN => {
                courtisan_max = courtisan_max.max(a.rank);
                courtisan_r2 |= a.rank == 2;
                courtisan_r3 |= a.rank == 3;
            }
            PATH_VOIE_DE_L_ERUDIT => {
                erudit_max = erudit_max.max(a.rank);
                erudit_r2 |= a.rank == 2;
                erudit_r3 |= a.rank == 3;
            }
            PATH_VOIE_DE_L_EXPERT => {
                expert_max = expert_max.max(a.rank);
                expert_r3 |= a.rank == 3;
            }
            PATH_VOIE_DE_L_HOMME_DU_PEUPLE => {
                peuple_max = peuple_max.max(a.rank);
                peuple_r2 |= a.rank == 2;
            }
            PATH_VOIE_DU_NANTI => nanti_max = nanti_max.max(a.rank),
            _ => {}
        }
    }

    if courtisan_max >= 1 {
        let bonus = i32::from(courtisan_max) + 2;
        collector.push(format!(
            "Charmant : +{bonus} CHA pour séduire, baratiner ou mentir (bonus type profil)"
        ));
    }
    if courtisan_r2 {
        let bonus = i32::from(courtisan_max) + 2;
        collector.push(format!(
            "Secrets et commérages : +{bonus} infos secrètes et perception auditive (bonus type profil)"
        ));
    }
    if courtisan_r3 {
        let bonus = i32::from(courtisan_max) + 2;
        collector.push(format!(
            "Le diable est dans les détails : +{bonus} perception visuelle et détection de mensonge (bonus type profil)"
        ));
    }
    append_erudit_and_expert_notes(
        collector, record, erudit_max, erudit_r2, erudit_r3, expert_max, expert_r3,
    );
    if peuple_r2 {
        let bonus = i32::from(peuple_max) + 2;
        collector.push(format!(
            "J'ai un ami qui m'a dit... : +{bonus} INT pour rumeurs et personnalités (bonus type profil)"
        ));
    }
    if let Some(sp_armor_id) = get_seconde_peau_armor_id(record) {
        let sp_name = rules
            .armors
            .get(sp_armor_id)
            .map_or(sp_armor_id, |a| a.name.as_str());
        collector.push(format!(
            "Seconde peau : maîtrise et -1 malus avec {sp_name}"
        ));
    }
    if nanti_max >= 1 {
        let pa = i32::from(nanti_max) * 10;
        collector.push(format!(
            "Plein aux as : {pa} pa/jour pour dépenses courantes"
        ));
    }
}

/// Complète `situational_notes` avec les modificateurs actifs (substitutions, critique, armes, armure, divinité).
pub(crate) fn enrich_situational_notes(
    sheet: &mut ComputedCharacterSheet,
    record: &CharacterRecord,
    armor: Option<&ArmorStatic>,
    rules: &RulesDatabase,
) {
    let mut collector = NoteCollector::from_existing(std::mem::take(&mut sheet.situational_notes));
    append_substitution_notes(&mut collector, sheet);
    append_combat_modifier_notes(&mut collector, sheet);
    append_armor_spell_notes(&mut collector, sheet, record, armor);
    append_deity_notes(&mut collector, record, rules);
    append_historical_notes(&mut collector, sheet, record, armor, rules);
    sheet.situational_notes = collector.into_vec();
}
