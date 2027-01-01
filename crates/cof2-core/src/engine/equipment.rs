use crate::engine::magic_items::{
    add_meters_to_range, compute_weapon_magic_level, format_magic_item_price, format_quality_price,
    resolve_weapon_and_ammo_bonuses,
};
use crate::engine::paths::{is_domain_path, KEY_SECONDE_PEAU, PATH_VOIE_DE_L_HOMME_D_ARMES};
use crate::models::{
    AcquiredAbility, CharacterRecord, CharacterWeaponInstance, ComputedCharacterSheet,
    ComputedWeaponInfo, EquipmentTier, StatCode, WeaponCategory, WeaponMagicProperty,
    WeaponModifierRule, WeaponWieldMode,
};
use crate::rules::{
    ArmorItemType, ArmorStatic, DamageStatOverride, DeityStatic, PathStatic, PathType,
    PeopleStatic, ProfileStatic, RulesDatabase, ShieldPermission, WeaponStatic,
};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WeaponProficiencyCheck {
    pub allowed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub requires_two_hands: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AllowedWeaponOption {
    pub weapon_id: String,
    pub requires_two_hands: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DefaultEquipmentResult {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub armor_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shield_id: Option<String>,
    pub weapons: Vec<CharacterWeaponInstance>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EquipmentOptionsResult {
    pub allowed_armor_ids: Vec<String>,
    pub allowed_shield_ids: Vec<String>,
    pub allowed_weapons: Vec<AllowedWeaponOption>,
}

pub(crate) fn does_weapon_match_modifier_rule(
    weapon: &WeaponStatic,
    rule: &WeaponModifierRule,
) -> bool {
    if let Some(cat) = rule.category {
        if weapon.category != cat {
            return false;
        }
    }
    let has_weapon_ids = rule.weapon_ids.as_ref().is_some_and(|v| !v.is_empty());
    let has_tags = rule.tags.as_ref().is_some_and(|v| !v.is_empty());
    if !has_weapon_ids && !has_tags {
        return rule.category.is_some() || rule.grant_proficiency == Some(true);
    }
    if let Some(ref ids) = rule.weapon_ids {
        if ids.iter().any(|id| id == &weapon.id) {
            return true;
        }
    }
    if let Some(ref tags) = rule.tags {
        if weapon.tags.iter().any(|t| tags.contains(t)) {
            return true;
        }
    }
    false
}

fn armor_passes_people_restriction(armor: &ArmorStatic, people_id: Option<&str>) -> bool {
    let Some(ref restricted) = armor.restricted_to_people_ids else {
        return true;
    };
    if restricted.is_empty() {
        return true;
    }
    people_id.is_some_and(|pid| restricted.iter().any(|r| r == pid))
}

pub(crate) fn is_seconde_peau_armor_eligible(
    armor_id: &str,
    people_id: Option<&str>,
    rules: &RulesDatabase,
) -> bool {
    rules.armors.get(armor_id).is_some_and(|a| {
        a.item_type == ArmorItemType::Armor
            && a.id != "plaque-complete"
            && armor_passes_people_restriction(a, people_id)
    })
}

pub fn get_eligible_seconde_peau_armor_ids(
    people_id: Option<&str>,
    rules: &RulesDatabase,
) -> Vec<String> {
    rules
        .armors_order
        .iter()
        .filter_map(|id| rules.armors.get(id))
        .filter(|a| {
            a.item_type == ArmorItemType::Armor
                && a.id != "plaque-complete"
                && armor_passes_people_restriction(a, people_id)
        })
        .map(|a| a.id.clone())
        .collect()
}

pub fn get_seconde_peau_armor_id(record: &CharacterRecord) -> Option<&str> {
    let has_seconde_peau = record
        .acquired_abilities
        .iter()
        .any(|a| a.path_id == PATH_VOIE_DE_L_HOMME_D_ARMES && a.rank == 2);
    if !has_seconde_peau {
        return None;
    }
    record
        .path_rank_choices
        .get(KEY_SECONDE_PEAU)
        .map(String::as_str)
        .filter(|s| !s.is_empty())
}

pub fn get_allowed_armor_ids_for_record(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<String> {
    let mut allowed = get_allowed_armor_ids(
        &record.profile_id,
        record.secondary_profile_id.as_deref(),
        Some(&record.people_id),
        rules,
    );
    if let Some(sp_armor_id) = get_seconde_peau_armor_id(record) {
        if is_seconde_peau_armor_eligible(sp_armor_id, Some(&record.people_id), rules)
            && !allowed.iter().any(|id| id == sp_armor_id)
        {
            let allowed_set: HashSet<&str> = allowed.iter().map(String::as_str).collect();
            allowed = rules
                .armors_order
                .iter()
                .filter(|id| allowed_set.contains(id.as_str()) || id.as_str() == sp_armor_id)
                .cloned()
                .collect();
        }
    }
    allowed
}

fn resolve_max_armor_rank(
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    rules: &RulesDatabase,
) -> Option<usize> {
    let max1 = rules
        .profiles
        .get(profile_id)
        .and_then(|p| p.equipment_rules.as_ref())
        .and_then(|er| er.max_armor_id.as_deref())
        .and_then(|id| rules.armor_rank.get(id).copied());
    let max2 = secondary_profile_id
        .and_then(|id| rules.profiles.get(id))
        .and_then(|p| p.equipment_rules.as_ref())
        .and_then(|er| er.max_armor_id.as_deref())
        .and_then(|id| rules.armor_rank.get(id).copied());
    match (max1, max2) {
        (Some(a), Some(b)) => Some(a.max(b)),
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        (None, None) => None,
    }
}

pub fn get_allowed_armor_ids(
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    people_id: Option<&str>,
    rules: &RulesDatabase,
) -> Vec<String> {
    let Some(max_idx) = resolve_max_armor_rank(profile_id, secondary_profile_id, rules) else {
        return Vec::new();
    };

    rules
        .armors_order
        .iter()
        .filter_map(|id| rules.armors.get(id))
        .filter(|a| {
            if a.item_type != ArmorItemType::Armor || !armor_passes_people_restriction(a, people_id)
            {
                return false;
            }
            let tier_id = a.equivalent_armor_id.as_deref().unwrap_or(&a.id);
            rules
                .armor_rank
                .get(tier_id)
                .is_some_and(|&rank| rank <= max_idx)
        })
        .map(|a| a.id.clone())
        .collect()
}

fn shield_permissions(
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    rules: &RulesDatabase,
) -> (ShieldPermission, ShieldPermission) {
    let perm1 = rules
        .profiles
        .get(profile_id)
        .and_then(|p| p.equipment_rules.as_ref())
        .map_or(ShieldPermission::None, |er| er.shield_permission);
    let perm2 = secondary_profile_id
        .and_then(|id| rules.profiles.get(id))
        .and_then(|p| p.equipment_rules.as_ref())
        .map_or(ShieldPermission::None, |er| er.shield_permission);
    (perm1, perm2)
}

pub fn get_allowed_shield_ids(
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    rules: &RulesDatabase,
) -> Vec<String> {
    let (perm1, perm2) = shield_permissions(profile_id, secondary_profile_id, rules);

    if perm1 == ShieldPermission::Any || perm2 == ShieldPermission::Any {
        return rules
            .armors_order
            .iter()
            .filter_map(|id| rules.armors.get(id))
            .filter(|a| a.item_type == ArmorItemType::Shield)
            .map(|a| a.id.clone())
            .collect();
    }
    if perm1 == ShieldPermission::Small || perm2 == ShieldPermission::Small {
        return rules
            .armors
            .get("petit-bouclier")
            .map(|a| vec![a.id.clone()])
            .unwrap_or_default();
    }
    Vec::new()
}

pub fn is_armor_allowed(
    armor_id: Option<&str>,
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    people_id: Option<&str>,
    rules: &RulesDatabase,
) -> bool {
    let Some(armor_id) = armor_id else {
        return true;
    };
    let Some(max_idx) = resolve_max_armor_rank(profile_id, secondary_profile_id, rules) else {
        return false;
    };
    let Some(armor) = rules.armors.get(armor_id) else {
        return false;
    };
    if armor.item_type != ArmorItemType::Armor || !armor_passes_people_restriction(armor, people_id)
    {
        return false;
    }
    let tier_id = armor.equivalent_armor_id.as_deref().unwrap_or(&armor.id);
    rules
        .armor_rank
        .get(tier_id)
        .is_some_and(|&rank| rank <= max_idx)
}

pub fn is_shield_allowed(
    shield_id: Option<&str>,
    profile_id: &str,
    secondary_profile_id: Option<&str>,
    rules: &RulesDatabase,
) -> bool {
    let Some(shield_id) = shield_id else {
        return true;
    };
    let (perm1, perm2) = shield_permissions(profile_id, secondary_profile_id, rules);
    if perm1 == ShieldPermission::Any || perm2 == ShieldPermission::Any {
        return rules
            .armors
            .get(shield_id)
            .is_some_and(|a| a.item_type == ArmorItemType::Shield);
    }
    if perm1 == ShieldPermission::Small || perm2 == ShieldPermission::Small {
        return shield_id == "petit-bouclier" && rules.armors.contains_key("petit-bouclier");
    }
    false
}

fn resolve_deity_context<'a>(
    record: &'a CharacterRecord,
    rules: &RulesDatabase,
) -> Option<&'a str> {
    let domain_path_id = record
        .selected_path_ids
        .iter()
        .find(|pid| is_domain_path(pid, rules));
    domain_path_id
        .map(String::as_str)
        .or(record.deity.as_deref())
}

fn find_deity_path<'a>(
    deity_or_domain_path_id: &str,
    rules: &'a RulesDatabase,
) -> Option<&'a PathStatic> {
    if let Some(p) = rules.paths.get(deity_or_domain_path_id) {
        if p.path_type == Some(PathType::Domain) && p.deity.is_some() {
            return Some(p);
        }
    }
    let lower = deity_or_domain_path_id.to_lowercase();
    rules
        .deity_domain_paths
        .get(&lower)
        .and_then(|pid| rules.paths.get(pid))
}

fn matches_sacred_weapon_path(
    weapon_id: &str,
    deity_path: &PathStatic,
    rules: &RulesDatabase,
) -> bool {
    if let Some(ref ids) = deity_path.sacred_weapon_ids {
        if !ids.is_empty() {
            return ids.iter().any(|id| id == weapon_id);
        }
    }
    let Some(ref sacred_desc) = deity_path.sacred_weapon else {
        return false;
    };
    let desc = sacred_desc.to_lowercase();
    let Some(weapon) = rules.weapons.get(weapon_id) else {
        return false;
    };
    let name = weapon.name.to_lowercase();
    if desc.contains(&name) || name.contains(&desc) {
        return true;
    }
    const SACRED_MATCHES: [(&str, &str, bool); 11] = [
        ("bâton", "baton", true),
        ("marteau", "marteau", true),
        ("arc", "arc", true),
        ("épée courte", "epee-courte", false),
        ("épée longue", "epee-longue", false),
        ("épée à deux mains", "epee-deux-mains", false),
        ("masse", "masse", true),
        ("dague", "dague", false),
        ("rapière", "rapiere", false),
        ("arbalète légère", "arbalete-legere", false),
        ("mains nues", "mains-nues", false),
    ];
    SACRED_MATCHES.iter().any(|&(kw, target, is_contains)| {
        desc.contains(kw)
            && if is_contains {
                weapon_id.contains(target)
            } else {
                weapon_id == target
            }
    })
}

fn check_profile_weapon_allowed_fast(weapon: &WeaponStatic, profile: &ProfileStatic) -> bool {
    let Some(w_rules) = profile
        .equipment_rules
        .as_ref()
        .and_then(|er| er.weapon_rules.as_ref())
    else {
        return true;
    };

    if let Some(ref cats) = w_rules.allowed_categories {
        if !cats.contains(&weapon.category) {
            return false;
        }
    }
    if let Some(ref dmg_types) = w_rules.allowed_damage_types {
        if !dmg_types.contains(&weapon.damage_type) {
            return false;
        }
    }
    if w_rules.forbid_powder && weapon.tags.iter().any(|t| t == "poudre") {
        return false;
    }
    if w_rules.forbid_crossbows && weapon.tags.iter().any(|t| t == "arbalete") {
        return false;
    }
    if let Some(ref forbidden) = w_rules.forbidden_tags {
        if weapon.tags.iter().any(|t| forbidden.contains(t)) {
            return false;
        }
    }
    if w_rules.forbid_improved_crit && weapon.crit_min < 20 {
        return false;
    }
    if let Some(max_hands) = w_rules.max_hands {
        if weapon.hands > max_hands {
            return false;
        }
    }
    if let Some(max_melee) = w_rules.max_hands_melee {
        if weapon.category == WeaponCategory::Contact
            && weapon.hands > max_melee
            && !w_rules
                .allowed_exception_weapon_ids
                .as_ref()
                .is_some_and(|v| v.contains(&weapon.id))
        {
            return false;
        }
    }
    if let Some(ref explicit) = w_rules.explicit_allowed_weapon_ids {
        if !explicit.contains(&weapon.id) {
            return false;
        }
    }
    if let Some(max_dice) = w_rules.max_damage_dice {
        if weapon.max_damage_dice.unwrap_or(0) > max_dice
            && !w_rules
                .allowed_exception_weapon_ids
                .as_ref()
                .is_some_and(|v| v.contains(&weapon.id))
        {
            return false;
        }
    }
    true
}

fn check_profile_weapon_rule(
    weapon: &WeaponStatic,
    profile_id: &str,
    rules: &RulesDatabase,
) -> Result<(), String> {
    let Some(profile) = rules.profiles.get(profile_id) else {
        return Ok(());
    };
    if check_profile_weapon_allowed_fast(weapon, profile) {
        return Ok(());
    }
    let Some(w_rules) = profile
        .equipment_rules
        .as_ref()
        .and_then(|er| er.weapon_rules.as_ref())
    else {
        return Ok(());
    };

    if w_rules
        .allowed_categories
        .as_ref()
        .is_some_and(|cats| !cats.contains(&weapon.category))
    {
        return Err(format!("{} dédaigne les armes à distance.", profile.name));
    }
    if let Some(ref dmg_types) = w_rules.allowed_damage_types {
        if !dmg_types.contains(&weapon.damage_type) {
            return Err(format!(
                "{} a l'interdiction de faire couler le sang ({} uniquement).",
                profile.name,
                dmg_types.join(", ")
            ));
        }
    }
    if w_rules.forbid_powder && weapon.tags.iter().any(|t| t == "poudre") {
        return Err(format!("{} refuse les armes à poudre.", profile.name));
    }
    if w_rules.forbid_crossbows && weapon.tags.iter().any(|t| t == "arbalete") {
        return Err(format!("{} refuse les arbalètes.", profile.name));
    }
    if w_rules
        .forbidden_tags
        .as_ref()
        .is_some_and(|forbidden| weapon.tags.iter().any(|t| forbidden.contains(t)))
    {
        return Err(format!("{} refuse ce type d'arme.", profile.name));
    }
    if w_rules.forbid_improved_crit && weapon.crit_min < 20 {
        return Err(format!(
            "{} ne maîtrise pas les armes à critique étendu ({}-20).",
            profile.name, weapon.crit_min
        ));
    }
    if w_rules
        .max_hands
        .is_some_and(|max_hands| weapon.hands > max_hands)
    {
        return Err(format!(
            "{} manie uniquement les armes à 1 main (doit conserver une main libre).",
            profile.name
        ));
    }
    if let Some(max_melee) = w_rules.max_hands_melee {
        if weapon.category == WeaponCategory::Contact
            && weapon.hands > max_melee
            && !w_rules
                .allowed_exception_weapon_ids
                .as_ref()
                .is_some_and(|v| v.contains(&weapon.id))
        {
            return Err(format!(
                "{} sait manier les armes de contact à 1 main uniquement.",
                profile.name
            ));
        }
    }
    if w_rules
        .explicit_allowed_weapon_ids
        .as_ref()
        .is_some_and(|explicit| !explicit.contains(&weapon.id))
    {
        return Err(format!("{} ne maîtrise pas cette arme.", profile.name));
    }
    if let Some(max_dice) = w_rules.max_damage_dice {
        if weapon.max_damage_dice.unwrap_or(0) > max_dice
            && !w_rules
                .allowed_exception_weapon_ids
                .as_ref()
                .is_some_and(|v| v.contains(&weapon.id))
        {
            return Err(format!(
                "{} est limité aux armes n'excédant pas {} de DM.",
                profile.name, max_dice
            ));
        }
    }
    Ok(())
}

fn collect_grant_proficiency_rules<'a>(
    acquired_abilities: &[AcquiredAbility],
    path_rank_choices: Option<&HashMap<String, String>>,
    rules: &'a RulesDatabase,
) -> Vec<&'a WeaponModifierRule> {
    let mut out = Vec::new();
    for acq in acquired_abilities {
        let Some(rank_obj) = rules
            .paths
            .get(&acq.path_id)
            .and_then(|p| p.ranks.iter().find(|r| r.rank == acq.rank))
        else {
            continue;
        };
        let Some(ref mods) = rank_obj.modifiers else {
            continue;
        };
        if let Some(ref wms) = mods.weapon_modifiers {
            for wm in wms {
                if wm.grant_proficiency == Some(true) {
                    out.push(wm);
                }
            }
        }
        if let (Some(choices_map), Some(choice_opts)) =
            (path_rank_choices, mods.choice_options.as_ref())
        {
            let choice_key = format!("{}_{}", acq.path_id, acq.rank);
            if let Some(chosen_id) = choices_map.get(&choice_key) {
                if let Some(opt_wms) = choice_opts
                    .iter()
                    .find(|o| &o.id == chosen_id)
                    .and_then(|o| o.modifiers.as_ref())
                    .and_then(|m| m.weapon_modifiers.as_ref())
                {
                    for wm in opt_wms {
                        if wm.grant_proficiency == Some(true) {
                            out.push(wm);
                        }
                    }
                }
            }
        }
    }
    out
}

struct WeaponProficiencyContext<'a> {
    profile: Option<&'a ProfileStatic>,
    secondary_profile: Option<&'a ProfileStatic>,
    people: Option<&'a PeopleStatic>,
    deity: Option<&'a DeityStatic>,
    deity_path: Option<&'a PathStatic>,
    grant_rules: Vec<&'a WeaponModifierRule>,
    rules: &'a RulesDatabase,
}

impl<'a> WeaponProficiencyContext<'a> {
    fn from_parts(
        profile_id: &str,
        people_id: &str,
        deity_or_domain_path_id: Option<&str>,
        secondary_profile_id: Option<&str>,
        grant_rules: Vec<&'a WeaponModifierRule>,
        rules: &'a RulesDatabase,
    ) -> Self {
        let is_priest = profile_id == "pretre" || secondary_profile_id == Some("pretre");
        let (deity, deity_path) = if is_priest {
            (
                deity_or_domain_path_id.and_then(|d| rules.find_deity(d)),
                deity_or_domain_path_id.and_then(|d| find_deity_path(d, rules)),
            )
        } else {
            (None, None)
        };
        Self {
            profile: rules.profiles.get(profile_id),
            secondary_profile: secondary_profile_id.and_then(|id| rules.profiles.get(id)),
            people: rules.peoples.get(people_id),
            deity,
            deity_path,
            grant_rules,
            rules,
        }
    }

    fn is_sacred_weapon(&self, weapon_id: &str) -> bool {
        if let Some(deity) = self.deity {
            if deity.sacred_weapon_ids.iter().any(|id| id == weapon_id) {
                return true;
            }
        }
        self.deity_path
            .is_some_and(|dp| matches_sacred_weapon_path(weapon_id, dp, self.rules))
    }

    fn has_path_proficiency(&self, weapon: &WeaponStatic) -> bool {
        self.grant_rules
            .iter()
            .any(|wm| does_weapon_match_modifier_rule(weapon, wm))
    }

    fn check_people_fast(&self, weapon: &WeaponStatic, has_path_prof: bool) -> Option<bool> {
        let mut requires_two_hands = weapon.hands == 2;
        let Some(p_rules) = self.people.and_then(|p| p.equipment_rules.as_ref()) else {
            return Some(requires_two_hands);
        };
        if p_rules
            .forbidden_weapon_ids
            .as_ref()
            .is_some_and(|f| f.contains(&weapon.id))
        {
            return None;
        }
        if p_rules
            .max_damage_dice
            .is_some_and(|max_dice| weapon.max_damage_dice.unwrap_or(0) > max_dice)
        {
            return None;
        }
        let weapon_dice = weapon.max_damage_dice.unwrap_or(0);
        let force_two_hands = p_rules
            .two_handed_weapon_ids
            .as_ref()
            .is_some_and(|v| v.contains(&weapon.id))
            || p_rules
                .two_handed_min_damage_dice
                .is_some_and(|min| weapon_dice >= min && weapon_dice <= 10)
            || p_rules
                .max_one_handed_damage_dice
                .is_some_and(|max_1h| weapon_dice > max_1h);
        if force_two_hands {
            requires_two_hands = true;
            let max_hands_1 = self
                .profile
                .and_then(|p| p.equipment_rules.as_ref())
                .and_then(|er| er.weapon_rules.as_ref())
                .and_then(|wr| wr.max_hands)
                == Some(1);
            if max_hands_1 && self.secondary_profile.is_none() && !has_path_prof {
                return None;
            }
        }
        Some(requires_two_hands)
    }

    fn check_allowed_fast(&self, weapon: &WeaponStatic) -> Option<bool> {
        if self.is_sacred_weapon(&weapon.id) {
            return Some(weapon.hands == 2);
        }
        let has_path_prof = self.has_path_proficiency(weapon);
        let profile_allowed = has_path_prof
            || self
                .profile
                .is_none_or(|p| check_profile_weapon_allowed_fast(weapon, p))
            || self
                .secondary_profile
                .is_some_and(|sp| check_profile_weapon_allowed_fast(weapon, sp));
        if !profile_allowed {
            return None;
        }
        self.check_people_fast(weapon, has_path_prof)
    }
}

fn check_people_weapon_rules(
    weapon: &WeaponStatic,
    people: Option<&PeopleStatic>,
    profile: Option<&ProfileStatic>,
    has_secondary_profile: bool,
    has_path_weapon_prof: bool,
) -> WeaponProficiencyCheck {
    let mut requires_two_hands = weapon.hands == 2;
    if let Some(p_rules) = people.and_then(|p| p.equipment_rules.as_ref()) {
        let people_name = people.map_or("raciale", |p| p.name.as_str());
        if p_rules
            .forbidden_weapon_ids
            .as_ref()
            .is_some_and(|forbidden| forbidden.contains(&weapon.id))
        {
            return WeaponProficiencyCheck {
                allowed: false,
                reason: Some(format!("Morphologie {people_name} : arme interdite.")),
                requires_two_hands: false,
            };
        }
        if let Some(max_dice) = p_rules.max_damage_dice {
            if weapon.max_damage_dice.unwrap_or(0) > max_dice {
                return WeaponProficiencyCheck {
                    allowed: false,
                    reason: Some(format!(
                        "Taille {people_name} : armes supérieures à 1d{max_dice} DM interdites."
                    )),
                    requires_two_hands: false,
                };
            }
        }
        let weapon_dice = weapon.max_damage_dice.unwrap_or(0);
        let force_two_hands = p_rules
            .two_handed_weapon_ids
            .as_ref()
            .is_some_and(|v| v.contains(&weapon.id))
            || p_rules
                .two_handed_min_damage_dice
                .is_some_and(|min| weapon_dice >= min && weapon_dice <= 10)
            || p_rules
                .max_one_handed_damage_dice
                .is_some_and(|max_1h| weapon_dice > max_1h);

        if force_two_hands {
            requires_two_hands = true;
            let max_hands_1 = profile
                .and_then(|p| p.equipment_rules.as_ref())
                .and_then(|er| er.weapon_rules.as_ref())
                .and_then(|wr| wr.max_hands)
                == Some(1);
            if max_hands_1 && !has_secondary_profile && !has_path_weapon_prof {
                let prof_name = profile.map_or("ce profil", |p| p.name.as_str());
                return WeaponProficiencyCheck {
                    allowed: false,
                    reason: Some(format!(
                        "Un {people_name} doit manier cette arme à deux mains, or {prof_name} requiert une main libre."
                    )),
                    requires_two_hands: true,
                };
            }
        }
    }

    WeaponProficiencyCheck {
        allowed: true,
        reason: None,
        requires_two_hands,
    }
}

pub fn check_weapon_proficiency(
    weapon_id: &str,
    profile_id: &str,
    people_id: &str,
    deity_or_domain_path_id: Option<&str>,
    secondary_profile_id: Option<&str>,
    acquired_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> WeaponProficiencyCheck {
    check_weapon_proficiency_with_choices(
        weapon_id,
        profile_id,
        people_id,
        deity_or_domain_path_id,
        secondary_profile_id,
        acquired_abilities,
        None,
        rules,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn check_weapon_proficiency_with_choices(
    weapon_id: &str,
    profile_id: &str,
    people_id: &str,
    deity_or_domain_path_id: Option<&str>,
    secondary_profile_id: Option<&str>,
    acquired_abilities: &[AcquiredAbility],
    path_rank_choices: Option<&HashMap<String, String>>,
    rules: &RulesDatabase,
) -> WeaponProficiencyCheck {
    let Some(weapon) = rules.weapons.get(weapon_id) else {
        return WeaponProficiencyCheck {
            allowed: false,
            reason: Some("Arme inconnue".to_string()),
            requires_two_hands: false,
        };
    };

    let grant_rules = collect_grant_proficiency_rules(acquired_abilities, path_rank_choices, rules);
    let ctx = WeaponProficiencyContext::from_parts(
        profile_id,
        people_id,
        deity_or_domain_path_id,
        secondary_profile_id,
        grant_rules,
        rules,
    );

    if ctx.is_sacred_weapon(weapon_id) {
        return WeaponProficiencyCheck {
            allowed: true,
            reason: None,
            requires_two_hands: weapon.hands == 2,
        };
    }

    let has_path_weapon_prof = ctx.has_path_proficiency(weapon);
    let rule1 = check_profile_weapon_rule(weapon, profile_id, rules);
    let mut profile_allowed = rule1.is_ok() || has_path_weapon_prof;
    let mut profile_reason = rule1.err();

    if !profile_allowed {
        if let Some(sec_id) = secondary_profile_id {
            if check_profile_weapon_rule(weapon, sec_id, rules).is_ok() {
                profile_allowed = true;
                profile_reason = None;
            }
        }
    }

    if !profile_allowed {
        return WeaponProficiencyCheck {
            allowed: false,
            reason: profile_reason,
            requires_two_hands: false,
        };
    }

    check_people_weapon_rules(
        weapon,
        ctx.people,
        ctx.profile,
        secondary_profile_id.is_some(),
        has_path_weapon_prof,
    )
}

fn collect_allowed_weapons_from_ctx(
    ctx: &WeaponProficiencyContext<'_>,
) -> Vec<AllowedWeaponOption> {
    ctx.rules
        .weapons_order
        .iter()
        .filter_map(|wid| {
            let weapon = ctx.rules.weapons.get(wid)?;
            ctx.check_allowed_fast(weapon)
                .map(|requires_two_hands| AllowedWeaponOption {
                    weapon_id: wid.clone(),
                    requires_two_hands,
                })
        })
        .collect()
}

pub fn get_allowed_weapons_for_record(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<AllowedWeaponOption> {
    let grant_rules = collect_grant_proficiency_rules(
        &record.acquired_abilities,
        Some(&record.path_rank_choices),
        rules,
    );
    let deity_ctx = resolve_deity_context(record, rules);
    let ctx = WeaponProficiencyContext::from_parts(
        &record.profile_id,
        &record.people_id,
        deity_ctx,
        record.secondary_profile_id.as_deref(),
        grant_rules,
        rules,
    );
    collect_allowed_weapons_from_ctx(&ctx)
}

pub fn get_allowed_weapons(
    profile_id: &str,
    people_id: &str,
    secondary_profile_id: Option<&str>,
    acquired_abilities: &[AcquiredAbility],
    rules: &RulesDatabase,
) -> Vec<AllowedWeaponOption> {
    let grant_rules = collect_grant_proficiency_rules(acquired_abilities, None, rules);
    let ctx = WeaponProficiencyContext::from_parts(
        profile_id,
        people_id,
        None,
        secondary_profile_id,
        grant_rules,
        rules,
    );
    collect_allowed_weapons_from_ctx(&ctx)
}

pub fn get_default_equipment_for_profile(
    profile_id: &str,
    people_id: &str,
    rules: &RulesDatabase,
) -> DefaultEquipmentResult {
    let profile = rules.profiles.get(profile_id).or_else(|| {
        rules
            .default_profile_id()
            .and_then(|id| rules.profiles.get(id))
    });
    let people = rules.peoples.get(people_id);
    let def = profile.and_then(|p| p.default_equipment.as_ref());

    let mut armor_id = def.and_then(|d| d.armor_id.clone());
    let shield_id = def.and_then(|d| d.shield_id.clone());

    if let Some(pref) = people
        .and_then(|p| p.equipment_rules.as_ref())
        .and_then(|er| er.preferred_armor_id.as_deref())
    {
        if armor_id.is_some()
            && is_armor_allowed(Some(pref), profile_id, None, Some(people_id), rules)
        {
            armor_id = Some(pref.to_string());
        }
    }

    let mut target_weapon_ids = def
        .and_then(|d| d.default_weapon_ids.clone())
        .unwrap_or_else(|| vec!["epee-courte".to_string()]);

    let is_small_race = people
        .and_then(|p| p.equipment_rules.as_ref())
        .and_then(|er| er.max_damage_dice)
        .is_some();

    if is_small_race {
        let prof_id_str = profile.map_or("", |p| p.id.as_str());
        target_weapon_ids = target_weapon_ids
            .into_iter()
            .map(|wid| {
                if wid == "epee-longue" && prof_id_str == "barde" {
                    return "epee-courte".to_string();
                }
                if let Some(rep) = rules
                    .weapons
                    .get(&wid)
                    .and_then(|w| w.small_race_replacement_id.clone())
                {
                    return rep;
                }
                wid
            })
            .collect();
    }

    let ctx =
        WeaponProficiencyContext::from_parts(profile_id, people_id, None, None, Vec::new(), rules);

    let mut weapons = Vec::new();
    for (idx, wid) in target_weapon_ids.iter().enumerate() {
        if let Some(w) = rules.weapons.get(wid) {
            if let Some(requires_two_hands) = ctx.check_allowed_fast(w) {
                weapons.push(CharacterWeaponInstance {
                    id: format!("w_{}", idx + 1),
                    weapon_ref_id: w.id.clone(),
                    name: w.name.clone(),
                    damage: w.damage.clone(),
                    range: w.range.clone(),
                    category: w.category,
                    bonus_attack: 0,
                    bonus_damage: 0,
                    requires_two_hands,
                    attack_stat_used: None,
                    attack_stat_source: None,
                    ..CharacterWeaponInstance::default()
                });
            }
        }
    }

    DefaultEquipmentResult {
        armor_id,
        shield_id,
        weapons,
    }
}

pub fn sanitize_character_equipment(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> CharacterRecord {
    let sec = record.secondary_profile_id.as_deref();
    let allowed_armors = get_allowed_armor_ids_for_record(record, rules);
    let allowed_shields = get_allowed_shield_ids(&record.profile_id, sec, rules);

    let mut equipped_armor_id = record.equipped_armor_id.clone();
    let mut equipped_armor_custom = record.equipped_armor_custom.clone();
    if let Some(current_armor) = equipped_armor_id.clone() {
        if !allowed_armors.contains(&current_armor) {
            let def_armor =
                get_default_equipment_for_profile(&record.profile_id, &record.people_id, rules)
                    .armor_id;
            if let Some(def) = def_armor.filter(|id| allowed_armors.contains(id)) {
                equipped_armor_id = Some(def);
            } else {
                equipped_armor_id = allowed_armors.last().cloned();
            }
            if equipped_armor_id.as_deref() != Some(current_armor.as_str()) {
                equipped_armor_custom = equipped_armor_id
                    .as_deref()
                    .and_then(|id| record.armor_customizations.get(id).cloned());
            }
        }
    } else {
        equipped_armor_custom = None;
    }

    let mut equipped_shield_id = record.equipped_shield_id.clone();
    let mut equipped_shield_custom = record.equipped_shield_custom.clone();
    if let Some(current_shield) = equipped_shield_id.clone() {
        if !allowed_shields.contains(&current_shield) {
            equipped_shield_id = allowed_shields.first().cloned();
            if equipped_shield_id.as_deref() != Some(current_shield.as_str()) {
                equipped_shield_custom = equipped_shield_id
                    .as_deref()
                    .and_then(|id| record.armor_customizations.get(id).cloned());
            }
        }
    } else {
        equipped_shield_custom = None;
    }

    let grant_rules = collect_grant_proficiency_rules(
        &record.acquired_abilities,
        Some(&record.path_rank_choices),
        rules,
    );
    let ctx = WeaponProficiencyContext::from_parts(
        &record.profile_id,
        &record.people_id,
        resolve_deity_context(record, rules),
        sec,
        grant_rules,
        rules,
    );

    let mut sanitized_weapons: Vec<CharacterWeaponInstance> = Vec::new();
    for w in &record.weapons {
        if let Some(requires_two_hands) = rules
            .weapons
            .get(&w.weapon_ref_id)
            .and_then(|bw| ctx.check_allowed_fast(bw))
        {
            let mut copy = w.clone();
            copy.requires_two_hands = requires_two_hands;
            sanitized_weapons.push(copy);
        }
    }

    if sanitized_weapons.is_empty() {
        sanitized_weapons =
            get_default_equipment_for_profile(&record.profile_id, &record.people_id, rules).weapons;
    }

    let mut next = record.clone();
    next.equipped_armor_id = equipped_armor_id;
    next.equipped_shield_id = equipped_shield_id;
    next.equipped_armor_custom = equipped_armor_custom;
    next.equipped_shield_custom = equipped_shield_custom;
    next.weapons = sanitized_weapons;
    next
}

pub(crate) fn get_equipment_options_with_modifiers(
    record: &CharacterRecord,
    active_weapon_modifiers: &[WeaponModifierRule],
    rules: &RulesDatabase,
) -> EquipmentOptionsResult {
    let sec = record.secondary_profile_id.as_deref();
    let grant_rules: Vec<&WeaponModifierRule> = active_weapon_modifiers
        .iter()
        .filter(|wm| wm.grant_proficiency == Some(true))
        .collect();
    let ctx = WeaponProficiencyContext::from_parts(
        &record.profile_id,
        &record.people_id,
        resolve_deity_context(record, rules),
        sec,
        grant_rules,
        rules,
    );

    EquipmentOptionsResult {
        allowed_armor_ids: get_allowed_armor_ids_for_record(record, rules),
        allowed_shield_ids: get_allowed_shield_ids(&record.profile_id, sec, rules),
        allowed_weapons: collect_allowed_weapons_from_ctx(&ctx),
    }
}

pub fn get_equipment_options(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> EquipmentOptionsResult {
    let sec = record.secondary_profile_id.as_deref();
    EquipmentOptionsResult {
        allowed_armor_ids: get_allowed_armor_ids_for_record(record, rules),
        allowed_shield_ids: get_allowed_shield_ids(&record.profile_id, sec, rules),
        allowed_weapons: get_allowed_weapons_for_record(record, rules),
    }
}

fn collect_weapon_property_effects(w: &CharacterWeaponInstance) -> (i32, Vec<String>) {
    if w.tier != EquipmentTier::Magic {
        return (0, Vec::new());
    }
    let mut keen_bonus = 0;
    let mut notes = Vec::new();
    for prop in &w.magic_properties {
        match prop {
            WeaponMagicProperty::Keen { intensity } => {
                let n = i32::from((*intensity).clamp(1, 2));
                keen_bonus += n;
                notes.push(format!("+{n}d4° DM critiques (Affûtée)"));
            }
            WeaponMagicProperty::Elemental { element, intensity } => {
                let n = i32::from((*intensity).clamp(1, 2));
                let elem = element.trim();
                let label = if elem.is_empty() { "élément" } else { elem };
                notes.push(format!("+{n}d4° {label}"));
            }
            WeaponMagicProperty::Bane { target, intensity } => {
                let n = i32::from((*intensity).clamp(1, 2));
                let tgt = target.trim();
                let label = if tgt.is_empty() { "cible" } else { tgt };
                notes.push(format!("+{n}d4° vs {label}"));
            }
            WeaponMagicProperty::Parrying { defense_bonus } if *defense_bonus > 0 => {
                notes.push(format!("+{defense_bonus} DEF (Parade)"));
            }
            WeaponMagicProperty::Parrying { .. } => {}
            WeaponMagicProperty::Custom {
                label, description, ..
            } => {
                let desc = description.trim();
                if desc.is_empty() {
                    notes.push(label.clone());
                } else {
                    notes.push(format!("{label} : {desc}"));
                }
            }
        }
    }
    (keen_bonus, notes)
}

fn resolve_effective_weapon_damage(
    w: &CharacterWeaponInstance,
    base_w: Option<&WeaponStatic>,
) -> String {
    let Some(bw) = base_w else {
        return w.damage.clone();
    };
    let is_versatile = bw.tags.iter().any(|t| t == "polyvalente");
    if is_versatile && (w.wield_mode == WeaponWieldMode::TwoHands || w.requires_two_hands) {
        bw.two_handed_damage
            .clone()
            .unwrap_or_else(|| w.damage.clone())
    } else if is_versatile {
        w.damage
            .split('/')
            .next()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&w.damage)
            .to_string()
    } else {
        w.damage.clone()
    }
}

fn accumulate_active_weapon_modifiers(
    base_w: Option<&WeaponStatic>,
    sheet: &ComputedCharacterSheet,
) -> (i32, i32, i32) {
    base_w.map_or((0, 0, 0), |bw| {
        sheet
            .active_weapon_modifiers
            .iter()
            .filter(|rule| does_weapon_match_modifier_rule(bw, rule))
            .fold((0, 0, 0), |(atk, dm, crit), r| {
                let stat_dm = r
                    .damage_stat_bonus
                    .map_or(0, |st| sheet.final_stats.get(st));
                (
                    atk + r.attack_bonus.unwrap_or(0),
                    dm + r.damage_bonus.unwrap_or(0) + stat_dm,
                    crit + r.crit_range_bonus.unwrap_or(0),
                )
            })
    })
}

fn format_weapon_dm_bonus(total_dm_mod: i32) -> String {
    if total_dm_mod > 0 {
        format!("+ {total_dm_mod}")
    } else if total_dm_mod < 0 {
        format!("- {}", total_dm_mod.abs())
    } else {
        String::new()
    }
}

fn resolve_single_weapon_info(
    w: &CharacterWeaponInstance,
    sheet: &ComputedCharacterSheet,
    rules: &RulesDatabase,
) -> ComputedWeaponInfo {
    let base_w = rules.weapons.get(&w.weapon_ref_id);
    let is_contact = w.category == WeaponCategory::Contact;
    let default_stat = if is_contact {
        StatCode::FOR
    } else {
        StatCode::AGI
    };
    let stat_used = w
        .attack_stat_used
        .or_else(|| base_w.and_then(|bw| bw.attack_stat))
        .unwrap_or(default_stat);
    let is_substituted = stat_used != default_stat;
    let source_name = w
        .attack_stat_source
        .clone()
        .or_else(|| base_w.and_then(|bw| bw.attack_stat.map(|_| bw.name.clone())));

    let (weapon_atk_bonus, weapon_dm_bonus, weapon_crit_bonus) =
        accumulate_active_weapon_modifiers(base_w, sheet);
    let ammo_res = resolve_weapon_and_ammo_bonuses(w, sheet.magic_summary.setting);
    let (keen_crit_bonus, extra_damage_notes) = collect_weapon_property_effects(w);
    let magic_level = compute_weapon_magic_level(w);
    let estimated_price = match w.tier {
        EquipmentTier::Standard => base_w.and_then(|bw| bw.price.clone()).unwrap_or_default(),
        EquipmentTier::Quality => base_w
            .and_then(|bw| bw.price.as_deref())
            .map(format_quality_price)
            .unwrap_or_else(|| "100 pa".to_string()),
        EquipmentTier::Magic => format_magic_item_price(magic_level),
    };

    let effective_damage = resolve_effective_weapon_damage(w, base_w);
    let effective_range = if ammo_res.range_bonus_meters > 0 {
        add_meters_to_range(&w.range, ammo_res.range_bonus_meters)
    } else {
        w.range.clone()
    };

    let (path_bonus, path_dm_bonus) = if is_contact {
        (
            sheet.path_bonus_attacks.contact,
            sheet.path_bonus_damage.contact,
        )
    } else {
        (
            sheet.path_bonus_attacks.distance,
            sheet.path_bonus_damage.distance,
        )
    };
    let atk_bonus = sheet
        .bab
        .saturating_add(sheet.final_stats.get(stat_used))
        .saturating_add(path_bonus)
        .saturating_add(w.bonus_attack)
        .saturating_add(ammo_res.bonus_attack)
        .saturating_add(weapon_atk_bonus);
    let base_dm_stat_mod = match base_w.map_or(DamageStatOverride::Inherit, |bw| bw.damage_stat) {
        DamageStatOverride::Stat(st) => sheet.final_stats.get(st),
        DamageStatOverride::None => 0,
        DamageStatOverride::Inherit if is_contact => sheet.final_stats.get(StatCode::FOR),
        DamageStatOverride::Inherit => 0,
    };
    let dm_bonus = format_weapon_dm_bonus(
        base_dm_stat_mod
            .saturating_add(w.bonus_damage)
            .saturating_add(ammo_res.bonus_damage)
            .saturating_add(weapon_dm_bonus)
            .saturating_add(path_dm_bonus),
    );

    let crit_min = base_w
        .map_or(20, |bw| bw.crit_min)
        .saturating_sub(sheet.path_crit_range_bonus)
        .saturating_sub(weapon_crit_bonus)
        .saturating_sub(keen_crit_bonus)
        .max(2);
    let crit_range = if crit_min < 20 {
        format!("{crit_min}-20")
    } else {
        "20".to_string()
    };

    ComputedWeaponInfo {
        weapon_id: w.id.clone(),
        atk_bonus,
        stat_used,
        source_name,
        is_substituted,
        dm_bonus,
        crit_min,
        crit_range,
        effective_damage,
        effective_range,
        extra_damage_notes,
        magic_level,
        estimated_price,
        quality_label: ammo_res.quality_label,
    }
}

/// Calcule les informations d'attaque, dégâts et critique de toutes les armes équipées.
pub(crate) fn compute_weapons_info(
    sheet: &ComputedCharacterSheet,
    rules: &RulesDatabase,
) -> Vec<ComputedWeaponInfo> {
    sheet
        .record
        .weapons
        .iter()
        .map(|w| resolve_single_weapon_info(w, sheet, rules))
        .collect()
}
