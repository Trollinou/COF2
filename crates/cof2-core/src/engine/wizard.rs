use crate::engine::age::{
    age_category_label, age_creation_capability_points, age_creation_max_rank, allowed_age_range,
    parse_character_age,
};
use crate::engine::creation::{detect_characteristic_array_preset, evaluate_point_buy_stats};
use crate::engine::diversity::{
    diversity_ability_label, has_human_diversity_rank1, is_human_diversity_valid_for_mode,
};
use crate::engine::equipment::is_seconde_peau_armor_eligible;
use crate::engine::grants::resolve_effective_abilities;
use crate::engine::languages;
use crate::engine::paths::{
    get_effective_rank, get_mage_creation_rank2_ability, get_profile_all_pool_path_ids,
    get_specialist_divine_ability_deity, has_mage_creation_bonus, has_mutually_exclusive_paths,
    is_domain_path, is_geo_path_forbidden_for_record, is_historical_geo_path, is_historical_mode,
    is_historical_path, is_historical_pro_path, is_valid_third_path_for_record, KEY_ERUDIT_R1,
    KEY_ERUDIT_R3, KEY_EXPERT_R3, KEY_SECONDE_PEAU, PATH_VOIE_DE_L_ERUDIT, PATH_VOIE_DE_L_EXPERT,
    PATH_VOIE_DE_L_HOMME_D_ARMES,
};
use crate::engine::progression::{
    calculate_creation_free_capability_points, get_path_rank_point_cost,
};
use crate::engine::stats;
use crate::models::{CharacterRecord, StartingAgeCategory, StatCode};
use crate::rules::{RacialStatOption, RulesDatabase};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::borrow::Cow;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct StepValidationResult {
    pub valid: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WizardValidationState {
    pub step_result: StepValidationResult,
    pub max_unlocked_step: u8,
}

fn ok_step() -> StepValidationResult {
    StepValidationResult {
        valid: true,
        reason: None,
    }
}

fn err_step(reason: impl Into<String>) -> StepValidationResult {
    StepValidationResult {
        valid: false,
        reason: Some(reason.into()),
    }
}

fn validate_step_1_people(record: &CharacterRecord, rules: &RulesDatabase) -> StepValidationResult {
    let Some(people) = rules.peoples.get(&record.people_id) else {
        return err_step("Veuillez sélectionner un peuple pour continuer.");
    };

    if let Some(ref selectable) = people.selectable_racial_paths {
        if !selectable.is_empty()
            && !selectable
                .iter()
                .any(|pid| record.selected_path_ids.contains(pid))
        {
            return err_step(format!(
                "Veuillez choisir l'héritage culturel de votre {}.",
                people.name
            ));
        }
    }

    if record.starting_age_category == Some(StartingAgeCategory::TresJeune)
        && record.very_young_bonus.is_none()
    {
        return err_step("Veuillez choisir le bonus d'âge Très jeune (+1 PC ou +1 DR).");
    }

    ok_step()
}

fn validate_step_2_profile(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    let Some(profile) = rules.profiles.get(&record.profile_id) else {
        return err_step("Veuillez sélectionner un profil pour continuer.");
    };

    if profile.is_family_selectable && record.profile_family.is_none() {
        return err_step(format!(
            "Veuillez choisir une famille pour le profil {}.",
            profile.name
        ));
    }

    if record.is_hybrid.unwrap_or(false) {
        if is_historical_mode(record, rules) {
            return err_step(
                "L'hybridation dès le niveau 1 est désactivée avec les Voies d'historique (accessible dès le niveau 2).",
            );
        }
        let sec_ok = record
            .secondary_profile_id
            .as_deref()
            .and_then(|id| rules.profiles.get(id))
            .is_some_and(|sp| sp.id != profile.id);
        if !sec_ok {
            return err_step(
                "Veuillez choisir un profil secondaire différent du profil principal.",
            );
        }
    }

    ok_step()
}

fn validate_step_3_racial_choices(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    let Some(people) = rules.peoples.get(&record.people_id) else {
        return ok_step();
    };
    let Some(ref choices) = people.stat_choices else {
        return ok_step();
    };

    let resolved = stats::resolve_racial_stat_choices(people, &record.racial_stat_choices);
    let mut lowest_eligible: Option<Vec<StatCode>> = None;

    for (idx, choice) in choices.iter().enumerate() {
        let is_any_lowest = choice.options.contains(&RacialStatOption::AnyLowest);
        match resolved.get(idx).copied().flatten() {
            None => {
                return if is_any_lowest {
                    err_step(
                        "Veuillez choisir le bonus racial (+1) sur l'une de vos 2 caractéristiques de base les plus faibles.",
                    )
                } else {
                    err_step(
                        "Veuillez choisir tous les modificateurs de caractéristiques de votre peuple.",
                    )
                };
            }
            Some(st) => {
                if is_any_lowest {
                    let eligible = lowest_eligible.get_or_insert_with(|| {
                        stats::human_lowest_eligible_stats(&record.base_stats)
                    });
                    if !eligible.contains(&st) {
                        return err_step(
                            "Le bonus racial humain (+1) doit porter sur l'une de vos 2 caractéristiques de base les plus faibles.",
                        );
                    }
                }
            }
        }
    }

    ok_step()
}

fn validate_step_3_max_stats(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    let Some(people) = rules.peoples.get(&record.people_id) else {
        return ok_step();
    };
    let Some(ref max_stats) = people.max_stats else {
        return ok_step();
    };
    let racial_mods = stats::compute_racial_stat_modifiers_for_people_mode(
        Some(people),
        &record.racial_stat_choices,
        None,
        false,
    );
    for &(code, max_cap) in max_stats {
        let total = record.base_stats.get(code) + racial_mods.get(code);
        if total > max_cap {
            return err_step(format!(
                "La caractéristique {code:?} totale ({total:+}) ne peut pas dépasser {max_cap:+} à la création pour un {}.",
                people.name
            ));
        }
    }
    ok_step()
}

fn resolve_effective_stat_array_preset<'a>(
    record: &'a CharacterRecord,
    rules: &RulesDatabase,
) -> Option<Cow<'a, str>> {
    match record.stat_array_preset.as_deref().map(str::trim) {
        Some("libre") => return Some(Cow::Borrowed("achat")),
        Some(p) if !p.is_empty() => return Some(Cow::Borrowed(p)),
        _ => {}
    }
    let has_non_zero_stat = stats::ALL_STAT_CODES
        .iter()
        .any(|&code| record.base_stats.get(code) != 0);
    has_non_zero_stat.then(|| {
        Cow::Owned(detect_characteristic_array_preset(
            &record.base_stats,
            rules,
        ))
    })
}

fn validate_step_3_stats(record: &CharacterRecord, rules: &RulesDatabase) -> StepValidationResult {
    let Some(preset_cow) = resolve_effective_stat_array_preset(record, rules) else {
        return err_step("Veuillez choisir une méthode d'attribution des caractéristiques.");
    };
    let preset = preset_cow.as_ref();

    if preset == "achat" {
        let pb = evaluate_point_buy_stats(&record.base_stats);
        if !pb.is_valid || pb.remaining != 0 {
            let msg = if pb.remaining > 0 {
                format!(
                    "Il reste {} point(s) de caractéristique à répartir.",
                    pb.remaining
                )
            } else {
                "La répartition par achat dépasse les limites autorisées.".to_string()
            };
            return err_step(msg);
        }
        let choice_res = validate_step_3_racial_choices(record, rules);
        if !choice_res.valid {
            return choice_res;
        }
        return validate_step_3_max_stats(record, rules);
    }

    let Some(arr) = rules.characteristic_arrays.iter().find(|a| a.id == preset) else {
        return err_step("Veuillez choisir une méthode d'attribution des caractéristiques.");
    };

    let mut current_arr = [
        record.base_stats.FOR,
        record.base_stats.AGI,
        record.base_stats.CON,
        record.base_stats.PER,
        record.base_stats.INT,
        record.base_stats.VOL,
        record.base_stats.CHA,
    ];
    current_arr.sort_unstable_by(|a, b| b.cmp(a));

    let matches = if arr.values.len() == 7 {
        let mut target_arr = [
            arr.values[0],
            arr.values[1],
            arr.values[2],
            arr.values[3],
            arr.values[4],
            arr.values[5],
            arr.values[6],
        ];
        target_arr.sort_unstable_by(|a, b| b.cmp(a));
        current_arr == target_arr
    } else {
        let mut target_sorted = arr.values.clone();
        target_sorted.sort_unstable_by(|a, b| b.cmp(a));
        current_arr.as_slice() == target_sorted.as_slice()
    };

    if !matches {
        return err_step("Veuillez répartir toutes les valeurs de la série sélectionnée.");
    }

    let choice_res = validate_step_3_racial_choices(record, rules);
    if !choice_res.valid {
        return choice_res;
    }
    validate_step_3_max_stats(record, rules)
}

fn validate_step_4_historical(
    record: &CharacterRecord,
    selected_profile_count: usize,
    rules: &RulesDatabase,
) -> Option<StepValidationResult> {
    if selected_profile_count < 1 {
        return Some(err_step(
            "Veuillez choisir 1 voie de profil pour continuer.",
        ));
    }
    if selected_profile_count > 1 {
        return Some(err_step(
            "En mode Voies d'historique, une seule voie de profil peut être choisie à la création.",
        ));
    }

    let mut geo_first: Option<&str> = None;
    let mut geo_count = 0usize;
    let mut pro_count = 0usize;
    for id in &record.selected_path_ids {
        if is_historical_geo_path(id, rules) {
            if geo_first.is_none() {
                geo_first = Some(id.as_str());
            }
            geo_count += 1;
        } else if is_historical_pro_path(id, rules) {
            pro_count += 1;
        }
    }

    if geo_count == 0 {
        return Some(err_step(
            "Veuillez choisir votre voie d'origine géographique pour continuer.",
        ));
    }
    if geo_count > 1 {
        return Some(err_step(
            "Vous ne pouvez choisir qu'une seule voie d'origine géographique.",
        ));
    }
    if let Some(geo_id) = geo_first {
        if is_geo_path_forbidden_for_record(record, geo_id) {
            return Some(err_step(
                "Les voies des Cités et des Campagnes sont interdites avec la Voie de l'elfe sylvain.",
            ));
        }
    }
    if pro_count < 1 {
        return Some(err_step(
            "Veuillez choisir votre voie professionnelle pour continuer.",
        ));
    }
    if pro_count > 1 {
        return Some(err_step(
            "Vous ne pouvez choisir qu'une seule voie professionnelle.",
        ));
    }
    None
}

fn validate_step_4_divine(
    record: &CharacterRecord,
    all_profile_paths: &[String],
    rules: &RulesDatabase,
) -> Option<StepValidationResult> {
    let divine_deity = get_specialist_divine_ability_deity(record, rules)?;
    let divine_rank = divine_deity.divine_ability.rank;
    if divine_rank == 1 {
        let valid_replaced = record
            .divine_ability_replaced_path_id
            .as_deref()
            .is_some_and(|pid| {
                all_profile_paths.iter().any(|p| p == pid)
                    && record.selected_path_ids.iter().any(|s| s == pid)
            });
        if !valid_replaced {
            return Some(err_step(
                "Veuillez choisir quelle voie de profil voit son rang 1 remplacé par votre capacité divine.",
            ));
        }
        return None;
    }

    let acquired_target_rank_paths: Vec<&str> = record
        .acquired_abilities
        .iter()
        .filter(|a| a.rank == divine_rank && all_profile_paths.iter().any(|p| p == &a.path_id))
        .map(|a| a.path_id.as_str())
        .collect();
    if !acquired_target_rank_paths.is_empty() {
        let valid_replaced = record
            .divine_ability_replaced_path_id
            .as_deref()
            .is_some_and(|pid| acquired_target_rank_paths.contains(&pid));
        if !valid_replaced {
            return Some(err_step(format!(
                "Votre capacité divine (rang {divine_rank}) doit remplacer la première capacité de rang {divine_rank} acquise sur une voie de profil."
            )));
        }
    }
    None
}

fn validate_special_historical_choices(
    record: &CharacterRecord,
    has_expert_r1: bool,
    has_expert_r3: bool,
    has_erudit_r3: bool,
    has_seconde_peau: bool,
    rules: &RulesDatabase,
) -> Option<StepValidationResult> {
    if has_expert_r1
        && record
            .expert_profession
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .is_none()
    {
        return Some(err_step(
            "Veuillez préciser le métier de votre Expert (rang 1).",
        ));
    }
    if has_expert_r3
        && record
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
            .is_none()
    {
        return Some(err_step(
            "Veuillez définir le Talent spécial de votre Expert (rang 3).",
        ));
    }
    if has_erudit_r3 {
        let d1 = record.path_rank_choices.get(KEY_ERUDIT_R1);
        let d3 = record.path_rank_choices.get(KEY_ERUDIT_R3);
        if d1.is_some() && d1 == d3 {
            return Some(err_step(
                "Le domaine secondaire d'Érudit (rang 3) doit être différent du domaine principal (rang 1).",
            ));
        }
    }
    if has_seconde_peau {
        let chosen_armor = record
            .path_rank_choices
            .get(KEY_SECONDE_PEAU)
            .map_or("", String::as_str);
        if !is_seconde_peau_armor_eligible(chosen_armor, Some(&record.people_id), rules) {
            return Some(err_step(
                "Veuillez choisir une armure de prédilection valide pour Seconde peau (rang 2).",
            ));
        }
    }
    None
}

fn validate_step_4_ability_choices(
    record: &CharacterRecord,
    max_creation_rank: u8,
    rules: &RulesDatabase,
) -> Option<StepValidationResult> {
    let mut external_grants: Option<Vec<crate::engine::grants::ResolvedExternalGrant>> = None;
    let (mut has_expert_r1, mut has_expert_r3, mut has_erudit_r3, mut has_seconde_peau) =
        (false, false, false, false);

    for acq in &record.acquired_abilities {
        if !is_historical_path(&acq.path_id, rules) && acq.rank > max_creation_rank {
            return Some(err_step(format!(
                "Le rang {} dépasse le maximum autorisé à la création (rang {}).",
                acq.rank, max_creation_rank
            )));
        }
        if acq.rank > 1
            && !record
                .acquired_abilities
                .iter()
                .any(|prev| prev.path_id == acq.path_id && prev.rank == acq.rank - 1)
        {
            return Some(err_step(format!(
                "Prérequis manquant pour le rang {} de {}.",
                acq.rank, acq.path_id
            )));
        }

        match (acq.path_id.as_str(), acq.rank) {
            (PATH_VOIE_DE_L_EXPERT, 1) => has_expert_r1 = true,
            (PATH_VOIE_DE_L_EXPERT, 3) => has_expert_r3 = true,
            (PATH_VOIE_DE_L_ERUDIT, 3) => has_erudit_r3 = true,
            (PATH_VOIE_DE_L_HOMME_D_ARMES, 2) => has_seconde_peau = true,
            _ => {}
        }

        let Some(rank_obj) = get_effective_rank(record, &acq.path_id, acq.rank, rules) else {
            continue;
        };
        if let Some(ref mods) = rank_obj.modifiers {
            if let Some(ref choice_opts) = mods.choice_options {
                if !choice_opts.is_empty() {
                    let choice_key = format!("{}_{}", acq.path_id, acq.rank);
                    let valid_opt = record
                        .path_rank_choices
                        .get(&choice_key)
                        .is_some_and(|c| choice_opts.iter().any(|o| &o.id == c));
                    if !valid_opt {
                        return Some(err_step(format!(
                            "Veuillez sélectionner l'option du rang {} ({}).",
                            acq.rank, rank_obj.title
                        )));
                    }
                }
            }
            if mods.grant_external_ability.is_some() {
                let grants = external_grants
                    .get_or_insert_with(|| resolve_effective_abilities_grants(record, rules));
                let source_key = format!("{}_{}", acq.path_id, acq.rank);
                let resolved = grants.iter().find(|g| g.source_key == source_key);
                if resolved.and_then(|g| g.ability.as_ref()).is_none() {
                    return Some(err_step(format!(
                        "Veuillez sélectionner la capacité accordée par {}.",
                        rank_obj.title
                    )));
                }
            }
        }
    }

    validate_special_historical_choices(
        record,
        has_expert_r1,
        has_expert_r3,
        has_erudit_r3,
        has_seconde_peau,
        rules,
    )
}

fn resolve_effective_abilities_grants(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<crate::engine::grants::ResolvedExternalGrant> {
    crate::engine::grants::resolve_external_grants(record, rules)
}

fn validate_step_4_age_budget(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Option<StepValidationResult> {
    if age_creation_capability_points(record.starting_age_category) <= 0 {
        return None;
    }
    let points_spent: i32 = record
        .acquired_abilities
        .iter()
        .map(|a| get_path_rank_point_cost(&a.path_id, a.rank, rules))
        .sum();
    let expected_total = calculate_creation_free_capability_points(record, rules);
    if points_spent < expected_total {
        return Some(err_step(format!(
            "Il reste {} point(s) de capacité d'âge à dépenser.",
            expected_total - points_spent
        )));
    }
    if points_spent > expected_total {
        return Some(err_step(
            "Vous avez dépensé plus de points de capacité que votre budget d'âge autorisé.",
        ));
    }
    None
}

fn validate_step_4_paths(record: &CharacterRecord, rules: &RulesDatabase) -> StepValidationResult {
    let Some(profile) = rules.profiles.get(&record.profile_id) else {
        return err_step("Veuillez sélectionner un profil avant de choisir vos voies.");
    };
    let sec_profile = if record.is_hybrid.unwrap_or(false) {
        record
            .secondary_profile_id
            .as_deref()
            .and_then(|id| rules.profiles.get(id))
    } else {
        None
    };

    let mut all_profile_paths = get_profile_all_pool_path_ids(profile);
    if let Some(sp) = sec_profile {
        all_profile_paths.extend(get_profile_all_pool_path_ids(sp));
    }

    let is_hist = is_historical_mode(record, rules);
    let selected_profile_count = record
        .selected_path_ids
        .iter()
        .filter(|id| all_profile_paths.contains(id))
        .count();

    if is_hist {
        if let Some(failed) = validate_step_4_historical(record, selected_profile_count, rules) {
            return failed;
        }
    } else if selected_profile_count < 2 {
        return err_step("Veuillez choisir 2 voies de profil pour continuer.");
    }

    if has_mutually_exclusive_paths(record) {
        return err_step(
            "La Voie des soins et la Voie de la corruption sont mutuellement exclusives.",
        );
    }

    let Some(third_path) = record
        .selected_path_ids
        .iter()
        .find(|id| is_valid_third_path_for_record(record, id, rules))
    else {
        return err_step(
            "Veuillez choisir votre voie de peuple (Peuple, Domaine ou Voie du Mage).",
        );
    };

    if is_domain_path(third_path, rules)
        && record
            .deity
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .is_none()
    {
        return err_step("Veuillez choisir votre divinité pour la voie de Domaine.");
    }

    if let Some(failed) = validate_step_4_divine(record, &all_profile_paths, rules) {
        return failed;
    }
    if has_mage_creation_bonus(record, rules)
        && get_mage_creation_rank2_ability(record, rules).is_none()
    {
        return err_step("Veuillez choisir votre capacité de rang 2 bonus (Famille des Mages).");
    }

    let max_creation_rank = age_creation_max_rank(record.starting_age_category).max(
        if has_mage_creation_bonus(record, rules) {
            2
        } else {
            1
        },
    );

    if let Some(failed) = validate_step_4_ability_choices(record, max_creation_rank, rules) {
        return failed;
    }
    if let Some(failed) = validate_step_4_age_budget(record, rules) {
        return failed;
    }

    if has_human_diversity_rank1(record)
        && !is_human_diversity_valid_for_mode(record.human_diversity.as_ref(), is_hist)
    {
        let label = diversity_ability_label(record);
        return err_step(if is_hist {
            format!("Veuillez indiquer votre profession ou hobby (+5) pour la capacité {label}.")
        } else {
            format!(
                "Veuillez choisir l'origine (et, si remplacé, le gagne-pain) pour la capacité {label}."
            )
        });
    }

    ok_step()
}

fn validate_step_6_identity(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    if record.name.trim().is_empty() {
        return err_step("Veuillez saisir le nom du personnage.");
    }
    if record.player_name.trim().is_empty() {
        return err_step("Veuillez saisir le nom du joueur.");
    }
    if record.sex.trim().is_empty() {
        return err_step("Veuillez sélectionner le sexe / genre du personnage.");
    }
    if record.height.trim().is_empty() {
        return err_step("Veuillez saisir la taille du personnage.");
    }
    if record.weight.trim().is_empty() {
        return err_step("Veuillez saisir le poids du personnage.");
    }
    if record.age.trim().is_empty() {
        return err_step("Veuillez saisir l'âge du personnage.");
    }
    let Some(age_num) = parse_character_age(&record.age) else {
        return err_step("Veuillez saisir un âge numérique valide (ex. 25 ou 25 ans).");
    };
    if let Some(people) = rules.peoples.get(&record.people_id) {
        let trimmed_sex = record.sex.trim();
        if let Some(ref required) = people.fixed_sex {
            if trimmed_sex != required.as_str() {
                return err_step(format!(
                    "Le genre pour un {} est obligatoirement {required}.",
                    people.name
                ));
            }
        } else if trimmed_sex.eq_ignore_ascii_case("asexué")
            || trimmed_sex.eq_ignore_ascii_case("asexue")
        {
            return err_step(
                "Le genre Asexué est réservé aux peuples qui le définissent (ex. Automaton).",
            );
        }

        let (min_age, max_age) = allowed_age_range(
            &people.starting_age,
            &people.life_expectancy,
            record.starting_age_category,
        );
        if age_num < min_age || age_num > max_age {
            if let Some(cat) = record.starting_age_category {
                return err_step(format!(
                    "L'âge doit être compris entre {min_age} et {max_age} ans pour un {} ({}).",
                    people.name,
                    age_category_label(cat)
                ));
            }
            return err_step(format!(
                "L'âge doit être compris entre {min_age} et {max_age} ans pour un {}.",
                people.name
            ));
        }

        if record.level >= 1
            && record.level <= 20
            && rules.profiles.contains_key(&record.profile_id)
        {
            let effective_abilities = resolve_effective_abilities(record, rules);
            let no_mana_granted = std::collections::HashSet::new();
            let no_magic = crate::models::StatBlock::default();
            let stat_decomp = stats::compute_stats(
                record,
                people,
                &effective_abilities,
                &no_mana_granted,
                &no_magic,
                rules,
            );
            let stat_int = stat_decomp.final_stats.get(StatCode::INT);
            let languages_info = languages::compute_languages_info(record, people, stat_int);
            let remaining = languages_info.bonus_language_slots - languages_info.used_bonus_slots;
            if remaining > 0 {
                return err_step(format!(
                    "Il reste {remaining} point(s) de langue / talent bonus à répartir."
                ));
            }
            if remaining < 0 {
                return err_step(
                    "Vous avez utilisé plus de points de langues / talents que votre maximum autorisé.",
                );
            }
        }
    }

    ok_step()
}

pub fn validate_wizard_step(
    step: u8,
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    match step {
        1 => validate_step_1_people(record, rules),
        2 => validate_step_2_profile(record, rules),
        3 => validate_step_3_stats(record, rules),
        4 => validate_step_4_paths(record, rules),
        6 => validate_step_6_identity(record, rules),
        _ => ok_step(),
    }
}

pub fn get_max_unlocked_wizard_step(record: &CharacterRecord, rules: &RulesDatabase) -> u8 {
    for step in 1..=7u8 {
        if step == 7 {
            return 7;
        }
        if !validate_wizard_step(step, record, rules).valid {
            return step;
        }
    }
    7
}

pub fn validate_wizard_state(
    record: &CharacterRecord,
    step: u8,
    rules: &RulesDatabase,
) -> WizardValidationState {
    let mut max_unlocked_step = 7u8;
    let mut target_step_result: Option<StepValidationResult> = None;

    for s in 1..=6u8 {
        let res = validate_wizard_step(s, record, rules);
        let is_valid = res.valid;
        if s == step {
            target_step_result = Some(res);
        }
        if !is_valid && max_unlocked_step == 7 {
            max_unlocked_step = s;
            if target_step_result.is_some() || step < s {
                break;
            }
        }
    }

    let step_result =
        target_step_result.unwrap_or_else(|| validate_wizard_step(step, record, rules));
    WizardValidationState {
        step_result,
        max_unlocked_step,
    }
}
