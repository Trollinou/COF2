use crate::engine::creation::get_racial_path_id;
use crate::models::{AcquiredAbility, CharacterRecord};
use crate::rules::{ActionRankStatic, DeityStatic, PathType, ProfileStatic, RulesDatabase};
use std::collections::HashSet;

pub const PATH_VOIE_DES_SOINS: &str = "voie-des-soins";
pub const PATH_VOIE_DE_LA_CORRUPTION: &str = "voie-de-la-corruption";
pub const PATH_VOIE_DES_CITES: &str = "voie-des-cites";
pub const PATH_VOIE_DES_CAMPAGNES: &str = "voie-des-campagnes";
pub const PATH_VOIE_DES_FORETS: &str = "voie-des-forets";
pub const PATH_VOIE_DES_MONTAGNES: &str = "voie-des-montagnes";
pub const PATH_VOIE_DES_PLAINES: &str = "voie-des-plaines";
pub const PATH_VOIE_DE_L_ELFE_SYLVAIN: &str = "voie-de-l-elfe-sylvain";
pub const PATH_VOIE_DU_COURTISAN: &str = "voie-du-courtisan";
pub const PATH_VOIE_DE_L_ERUDIT: &str = "voie-de-l-erudit";
pub const PATH_VOIE_DE_L_EXPERT: &str = "voie-de-l-expert-professionnel";
pub const PATH_VOIE_DE_L_HOMME_DU_PEUPLE: &str = "voie-de-l-homme-du-peuple";
pub const PATH_VOIE_DE_L_HOMME_D_ARMES: &str = "voie-de-l-homme-d-armes";
pub const PATH_VOIE_DU_MISEREUX: &str = "voie-du-misereux";
pub const PATH_VOIE_DU_NANTI: &str = "voie-du-nanti";
pub const PATH_VOIE_DU_NOMADE: &str = "voie-du-nomade";

pub(crate) const KEY_SECONDE_PEAU: &str = "voie-de-l-homme-d-armes_2";
pub(crate) const KEY_ERUDIT_R1: &str = "voie-de-l-erudit_1";
pub(crate) const KEY_ERUDIT_R3: &str = "voie-de-l-erudit_3";
pub(crate) const KEY_EXPERT_R3: &str = "voie-de-l-expert-professionnel_3";

pub fn is_historical_geo_path(path_id: &str, rules: &RulesDatabase) -> bool {
    rules.paths.get(path_id).and_then(|p| p.path_type) == Some(PathType::HistoricalGeo)
}

pub fn is_historical_pro_path(path_id: &str, rules: &RulesDatabase) -> bool {
    rules.paths.get(path_id).and_then(|p| p.path_type) == Some(PathType::HistoricalPro)
}

pub fn is_historical_path(path_id: &str, rules: &RulesDatabase) -> bool {
    is_historical_geo_path(path_id, rules) || is_historical_pro_path(path_id, rules)
}

pub fn is_historical_mode(record: &CharacterRecord, rules: &RulesDatabase) -> bool {
    record.use_historical_paths == Some(true)
        || record
            .selected_path_ids
            .iter()
            .any(|id| is_historical_path(id, rules))
        || record
            .acquired_abilities
            .iter()
            .any(|a| is_historical_path(&a.path_id, rules))
}

pub fn has_wood_elf_racial_path(record: &CharacterRecord) -> bool {
    record.people_id == "elfe-sylvain"
        || record
            .selected_path_ids
            .iter()
            .any(|id| id == PATH_VOIE_DE_L_ELFE_SYLVAIN)
        || record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == PATH_VOIE_DE_L_ELFE_SYLVAIN)
}

pub fn is_geo_path_forbidden_for_record(record: &CharacterRecord, path_id: &str) -> bool {
    has_wood_elf_racial_path(record)
        && (path_id == PATH_VOIE_DES_CITES || path_id == PATH_VOIE_DES_CAMPAGNES)
}

pub fn get_selected_geo_path_id<'a>(
    record: &'a CharacterRecord,
    rules: &RulesDatabase,
) -> Option<&'a str> {
    record
        .selected_path_ids
        .iter()
        .map(String::as_str)
        .find(|id| is_historical_geo_path(id, rules))
        .or_else(|| {
            record
                .acquired_abilities
                .iter()
                .map(|a| a.path_id.as_str())
                .find(|id| is_historical_geo_path(id, rules))
        })
}

pub fn get_selected_pro_path_id<'a>(
    record: &'a CharacterRecord,
    rules: &RulesDatabase,
) -> Option<&'a str> {
    record
        .selected_path_ids
        .iter()
        .map(String::as_str)
        .find(|id| is_historical_pro_path(id, rules))
        .or_else(|| {
            record
                .acquired_abilities
                .iter()
                .map(|a| a.path_id.as_str())
                .find(|id| is_historical_pro_path(id, rules))
        })
}

pub fn get_geo_terrain_label(geo_path_id: &str) -> &'static str {
    match geo_path_id {
        "voie-des-campagnes" => "dans les campagnes",
        "voie-des-cites" => "en ville",
        "voie-des-deserts" => "en désert",
        "voie-des-forets" => "en forêt",
        "voie-des-grottes" => "sous terre",
        "voie-des-marais" => "en marécages",
        "voie-des-montagnes" => "en montagne",
        "voie-des-plaines" => "en plaines",
        "voie-des-rivages" => "sur les rivages",
        _ => "dans son milieu d'origine",
    }
}

/// Retourne la voie mutuellement exclusive d'une voie donnée, le cas échéant.
pub fn get_conflicting_path_id(path_id: &str) -> Option<&'static str> {
    match path_id {
        PATH_VOIE_DES_SOINS => Some(PATH_VOIE_DE_LA_CORRUPTION),
        PATH_VOIE_DE_LA_CORRUPTION => Some(PATH_VOIE_DES_SOINS),
        _ => None,
    }
}

fn record_has_path(record: &CharacterRecord, path_id: &str) -> bool {
    record.selected_path_ids.iter().any(|id| id == path_id)
        || record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == path_id)
}

/// Indique si le personnage possède déjà la voie antagoniste à `candidate_path_id`.
pub fn has_conflicting_path(record: &CharacterRecord, candidate_path_id: &str) -> bool {
    get_conflicting_path_id(candidate_path_id)
        .is_some_and(|conflict_id| record_has_path(record, conflict_id))
}

/// Indique si le personnage cumule deux voies mutuellement exclusives.
pub fn has_mutually_exclusive_paths(record: &CharacterRecord) -> bool {
    record_has_path(record, PATH_VOIE_DES_SOINS)
        && record_has_path(record, PATH_VOIE_DE_LA_CORRUPTION)
}

pub fn has_mage_creation_bonus(record: &CharacterRecord, rules: &RulesDatabase) -> bool {
    let profile = rules.profiles.get(&record.profile_id);
    let sec_profile = if record.is_hybrid.unwrap_or(false) {
        record
            .secondary_profile_id
            .as_ref()
            .and_then(|id| rules.profiles.get(id))
    } else {
        None
    };

    profile.is_some_and(|p| rules.profile_has_mage_bonus(p, record.profile_family))
        || sec_profile.is_some_and(|p| rules.profile_has_mage_bonus(p, record.profile_family))
}

pub fn can_use_voie_du_mage(record: &CharacterRecord, rules: &RulesDatabase) -> bool {
    let profile = rules.profiles.get(&record.profile_id);
    let sec_profile = if record.is_hybrid.unwrap_or(false) {
        record
            .secondary_profile_id
            .as_ref()
            .and_then(|id| rules.profiles.get(id))
    } else {
        None
    };

    profile.is_some_and(|p| rules.profile_can_use_voie_du_mage(p, record.profile_family))
        || sec_profile.is_some_and(|p| rules.profile_can_use_voie_du_mage(p, record.profile_family))
}

pub fn get_profile_all_pool_path_ids(profile: &ProfileStatic) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for pid in profile.paths.iter().chain(profile.optional_paths.iter()) {
        if seen.insert(pid.clone()) {
            out.push(pid.clone());
        }
    }
    out
}

pub fn is_path_in_profile_pool(profile: &ProfileStatic, path_id: &str) -> bool {
    profile.paths.iter().any(|p| p == path_id)
        || profile.optional_paths.iter().any(|p| p == path_id)
}

pub fn get_mage_creation_rank2_ability(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Option<AcquiredAbility> {
    if !has_mage_creation_bonus(record, rules) {
        return None;
    }

    let mut all_pool: HashSet<String> = HashSet::new();
    if let Some(p) = rules.profiles.get(&record.profile_id) {
        all_pool.extend(get_profile_all_pool_path_ids(p));
    }
    if record.is_hybrid.unwrap_or(false) {
        if let Some(ref sec_id) = record.secondary_profile_id {
            if let Some(sp) = rules.profiles.get(sec_id) {
                all_pool.extend(get_profile_all_pool_path_ids(sp));
            }
        }
    }

    let can_mage = can_use_voie_du_mage(record, rules);
    let eligible_paths: HashSet<&str> = record
        .selected_path_ids
        .iter()
        .filter(|id| all_pool.contains(*id) || (*id == "voie-du-mage" && can_mage))
        .map(String::as_str)
        .collect();

    record
        .acquired_abilities
        .iter()
        .find(|a| a.rank == 2 && eligible_paths.contains(a.path_id.as_str()))
        .cloned()
}

pub fn is_domain_path(path_id: &str, rules: &RulesDatabase) -> bool {
    rules.paths.get(path_id).and_then(|p| p.path_type) == Some(PathType::Domain)
}

pub fn is_racial_replacement_path(path_id: &str, rules: &RulesDatabase) -> bool {
    matches!(
        rules.paths.get(path_id).and_then(|p| p.path_type),
        Some(PathType::Domain | PathType::Mage)
    )
}

/// Indique si `path_id` est une voie raciale autorisée pour le peuple `people_id`.
pub fn is_valid_racial_path_for_people(
    people_id: &str,
    path_id: &str,
    rules: &RulesDatabase,
) -> bool {
    if people_id.is_empty() || path_id.is_empty() {
        return false;
    }
    if let Some(selectable) = rules
        .peoples
        .get(people_id)
        .and_then(|p| p.selectable_racial_paths.as_ref())
        .filter(|v| !v.is_empty())
    {
        return selectable.iter().any(|p| p == path_id);
    }
    path_id == get_racial_path_id(people_id, rules)
}

/// Indique si `path_id` est une 3e voie valide (peuple, domaine prêtre ou Voie du Mage) pour ce personnage.
pub fn is_valid_third_path_for_record(
    record: &CharacterRecord,
    path_id: &str,
    rules: &RulesDatabase,
) -> bool {
    if is_valid_racial_path_for_people(&record.people_id, path_id, rules) {
        return true;
    }
    if is_domain_path(path_id, rules) {
        return is_priest_character(record);
    }
    if path_id == "voie-du-mage" {
        return can_use_voie_du_mage(record, rules);
    }
    false
}

/// Indique si le personnage est Prêtre (profil principal ou secondaire).
pub fn is_priest_character(record: &CharacterRecord) -> bool {
    record.profile_id == "pretre" || record.secondary_profile_id.as_deref() == Some("pretre")
}

/// Retourne la divinité d'un Prêtre spécialiste en mode Capacité divine (aucune Voie de Domaine sélectionnée).
pub fn get_specialist_divine_ability_deity<'a>(
    record: &CharacterRecord,
    rules: &'a RulesDatabase,
) -> Option<&'a DeityStatic> {
    if !is_priest_character(record) {
        return None;
    }
    let deity_name = record.deity.as_deref()?.trim();
    if deity_name.is_empty() {
        return None;
    }
    let has_domain_path = record
        .selected_path_ids
        .iter()
        .any(|id| is_domain_path(id, rules));
    if has_domain_path {
        return None;
    }
    rules.find_deity(deity_name)
}

/// Indique si la capacité `(path_id, rank)` du personnage est remplacée par sa Capacité divine.
pub fn is_divine_ability_slot(
    record: &CharacterRecord,
    path_id: &str,
    rank: u8,
    rules: &RulesDatabase,
) -> bool {
    let Some(deity) = get_specialist_divine_ability_deity(record, rules) else {
        return false;
    };
    deity.divine_ability.rank == rank
        && record.divine_ability_replaced_path_id.as_deref() == Some(path_id)
}

/// Retourne le rang effectif d'une capacité (en tenant compte d'une éventuelle Capacité divine).
pub fn get_effective_rank<'a>(
    record: &CharacterRecord,
    path_id: &str,
    rank: u8,
    rules: &'a RulesDatabase,
) -> Option<&'a ActionRankStatic> {
    if let Some(deity) = get_specialist_divine_ability_deity(record, rules) {
        if deity.divine_ability.rank == rank
            && record.divine_ability_replaced_path_id.as_deref() == Some(path_id)
        {
            if let Some(divine_rank) = rules.resolve_divine_ability_rank(deity) {
                return Some(divine_rank);
            }
        }
    }
    rules
        .paths
        .get(path_id)?
        .ranks
        .iter()
        .find(|r| r.rank == rank)
}

pub fn get_replaced_racial_path_id(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Option<String> {
    record
        .selected_path_ids
        .iter()
        .find(|id| is_racial_replacement_path(id, rules))?;

    let racial_acq = record.acquired_abilities.iter().find(|a| {
        rules.paths.get(&a.path_id).and_then(|p| p.path_type) == Some(PathType::Racial)
            && a.rank == 1
    });

    Some(
        racial_acq
            .map(|a| a.path_id.clone())
            .unwrap_or_else(|| get_racial_path_id(&record.people_id, rules)),
    )
}
