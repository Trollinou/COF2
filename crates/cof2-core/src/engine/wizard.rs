use crate::engine::age::{
    age_category_label, age_creation_capability_points, age_creation_max_rank, allowed_age_range,
    parse_character_age,
};
use crate::engine::creation::evaluate_point_buy_stats;
use crate::engine::diversity::{has_human_diversity_rank1, is_human_diversity_valid_for_mode};
use crate::engine::equipment::get_eligible_seconde_peau_armor_ids;
use crate::engine::grants::resolve_external_grants;
use crate::engine::paths::{
    get_effective_rank, get_mage_creation_rank2_ability, get_profile_all_pool_path_ids,
    get_specialist_divine_ability_deity, has_mage_creation_bonus, has_mutually_exclusive_paths,
    is_domain_path, is_geo_path_forbidden_for_record, is_historical_geo_path, is_historical_mode,
    is_historical_path, is_historical_pro_path, PATH_VOIE_DE_L_ERUDIT, PATH_VOIE_DE_L_EXPERT,
    PATH_VOIE_DE_L_HOMME_D_ARMES,
};
use crate::engine::progression::{
    calculate_creation_free_capability_points, get_path_rank_point_cost,
};
use crate::engine::stats::{parse_stat, ALL_STAT_CODES};
use crate::engine::RulesEngine;
use crate::models::{CharacterRecord, StartingAgeCategory};
use crate::rules::RulesDatabase;
use serde::{Deserialize, Serialize};
use specta::Type;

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

pub fn validate_wizard_step(
    step: u8,
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> StepValidationResult {
    match step {
        1 => {
            let Some(people) = rules.peoples.get(&record.people_id) else {
                return err_step("Veuillez sélectionner un peuple pour continuer.");
            };

            if let Some(ref choices) = people.stat_choices {
                for (i, choice) in choices.iter().enumerate() {
                    let chosen = record.racial_stat_choices.get(i).copied();
                    let is_any = choice.options.iter().any(|o| o == "ANY_LOWEST");
                    let is_valid = match chosen {
                        Some(st) if is_any => ALL_STAT_CODES.contains(&st),
                        Some(st) => choice
                            .options
                            .iter()
                            .filter_map(|o| parse_stat(o).ok())
                            .any(|opt| opt == st),
                        None => false,
                    };
                    if !is_valid {
                        return err_step(
                            "Veuillez choisir tous les modificateurs de caractéristiques de votre peuple.",
                        );
                    }
                }
            }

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
                return err_step(
                    "Veuillez choisir le bonus d'âge Très jeune (+1 PC ou +1 DR).",
                );
            }

            ok_step()
        }
        2 => {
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
                    .map(|sp| sp.id != profile.id)
                    .unwrap_or(false);
                if !sec_ok {
                    return err_step(
                        "Veuillez choisir un profil secondaire différent du profil principal.",
                    );
                }
            }

            ok_step()
        }
        3 => {
            let raw_preset = match record.stat_array_preset.as_deref() {
                Some("libre") => Some("achat"),
                other => other,
            };
            let Some(preset) = raw_preset.filter(|s| !s.is_empty()) else {
                return err_step(
                    "Veuillez choisir une méthode d'attribution des caractéristiques.",
                );
            };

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
                return ok_step();
            }

            let Some(arr) = rules.characteristic_arrays.iter().find(|a| a.id == preset) else {
                return err_step(
                    "Veuillez choisir une méthode d'attribution des caractéristiques.",
                );
            };

            let mut current_sorted: Vec<i32> = ALL_STAT_CODES
                .iter()
                .map(|code| record.base_stats.get(*code))
                .collect();
            current_sorted.sort_by(|a, b| b.cmp(a));
            let mut target_sorted = arr.values.clone();
            target_sorted.sort_by(|a, b| b.cmp(a));

            if current_sorted != target_sorted {
                return err_step("Veuillez répartir toutes les valeurs de la série sélectionnée.");
            }

            ok_step()
        }
        4 => {
            let Some(profile) = rules.profiles.get(&record.profile_id) else {
                return err_step(
                    "Veuillez sélectionner un profil avant de choisir vos voies.",
                );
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
                if selected_profile_count < 1 {
                    return err_step("Veuillez choisir 1 voie de profil pour continuer.");
                }
                if selected_profile_count > 1 {
                    return err_step(
                        "En mode Voies d'historique, une seule voie de profil peut être choisie à la création.",
                    );
                }
                let geo_paths: Vec<&String> = record
                    .selected_path_ids
                    .iter()
                    .filter(|id| is_historical_geo_path(id, rules))
                    .collect();
                if geo_paths.is_empty() {
                    return err_step(
                        "Veuillez choisir votre voie d'origine géographique pour continuer.",
                    );
                }
                if geo_paths.len() > 1 {
                    return err_step(
                        "Vous ne pouvez choisir qu'une seule voie d'origine géographique.",
                    );
                }
                if is_geo_path_forbidden_for_record(record, geo_paths[0]) {
                    return err_step(
                        "Les voies des Cités et des Campagnes sont interdites avec la Voie de l'elfe sylvain.",
                    );
                }
                let pro_count = record
                    .selected_path_ids
                    .iter()
                    .filter(|id| is_historical_pro_path(id, rules))
                    .count();
                if pro_count < 1 {
                    return err_step("Veuillez choisir votre voie professionnelle pour continuer.");
                }
                if pro_count > 1 {
                    return err_step("Vous ne pouvez choisir qu'une seule voie professionnelle.");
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
                .find(|id| !all_profile_paths.contains(id) && !is_historical_path(id, rules))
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

            if let Some(divine_deity) = get_specialist_divine_ability_deity(record, rules) {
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
                        return err_step(
                            "Veuillez choisir quelle voie de profil voit son rang 1 remplacé par votre capacité divine.",
                        );
                    }
                } else {
                    let acquired_target_rank_paths: Vec<&str> = record
                        .acquired_abilities
                        .iter()
                        .filter(|a| {
                            a.rank == divine_rank
                                && all_profile_paths.iter().any(|p| p == &a.path_id)
                        })
                        .map(|a| a.path_id.as_str())
                        .collect();
                    if !acquired_target_rank_paths.is_empty() {
                        let valid_replaced = record
                            .divine_ability_replaced_path_id
                            .as_deref()
                            .is_some_and(|pid| acquired_target_rank_paths.contains(&pid));
                        if !valid_replaced {
                            return err_step(format!(
                                "Votre capacité divine (rang {divine_rank}) doit remplacer la première capacité de rang {divine_rank} acquise sur une voie de profil."
                            ));
                        }
                    }
                }
            }

            if has_mage_creation_bonus(record, rules)
                && get_mage_creation_rank2_ability(record, rules).is_none()
            {
                return err_step(
                    "Veuillez choisir votre capacité de rang 2 bonus (Famille des Mages).",
                );
            }

            let age_bonus_pts = age_creation_capability_points(record.starting_age_category);
            let max_creation_rank = age_creation_max_rank(record.starting_age_category).max(
                if has_mage_creation_bonus(record, rules) {
                    2
                } else {
                    1
                },
            );

            for acq in &record.acquired_abilities {
                if !is_historical_path(&acq.path_id, rules) && acq.rank > max_creation_rank {
                    return err_step(format!(
                        "Le rang {} dépasse le maximum autorisé à la création (rang {}).",
                        acq.rank, max_creation_rank
                    ));
                }
                if acq.rank > 1
                    && !record
                        .acquired_abilities
                        .iter()
                        .any(|prev| prev.path_id == acq.path_id && prev.rank == acq.rank - 1)
                {
                    return err_step(format!(
                        "Prérequis manquant pour le rang {} de {}.",
                        acq.rank, acq.path_id
                    ));
                }
            }

            if age_bonus_pts > 0 {
                let points_spent: i32 = record
                    .acquired_abilities
                    .iter()
                    .map(|a| get_path_rank_point_cost(&a.path_id, a.rank, rules))
                    .sum();
                let expected_total = calculate_creation_free_capability_points(record, rules);
                if points_spent < expected_total {
                    return err_step(format!(
                        "Il reste {} point(s) de capacité d'âge à dépenser.",
                        expected_total - points_spent
                    ));
                }
                if points_spent > expected_total {
                    return err_step(
                        "Vous avez dépensé plus de points de capacité que votre budget d'âge autorisé.",
                    );
                }
            }

            let external_grants = resolve_external_grants(record, rules);
            for acq in &record.acquired_abilities {
                let Some(rank_obj) = get_effective_rank(record, &acq.path_id, acq.rank, rules)
                else {
                    continue;
                };

                if let Some(ref mods) = rank_obj.modifiers {
                    if let Some(ref choice_opts) = mods.choice_options {
                        if !choice_opts.is_empty() {
                            let choice_key = format!("{}_{}", acq.path_id, acq.rank);
                            let chosen = record.path_rank_choices.get(&choice_key);
                            let valid_opt = chosen
                                .map(|c| choice_opts.iter().any(|o| &o.id == c))
                                .unwrap_or(false);
                            if !valid_opt {
                                return err_step(format!(
                                    "Veuillez sélectionner l'option du rang {} ({}).",
                                    acq.rank, rank_obj.title
                                ));
                            }
                        }
                    }

                    if mods.grant_external_ability.is_some() {
                        let source_key = format!("{}_{}", acq.path_id, acq.rank);
                        let resolved = external_grants.iter().find(|g| g.source_key == source_key);
                        if resolved.and_then(|g| g.ability.as_ref()).is_none() {
                            return err_step(format!(
                                "Veuillez sélectionner la capacité accordée par {}.",
                                rank_obj.title
                            ));
                        }
                    }
                }
            }

            if record
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == PATH_VOIE_DE_L_EXPERT && a.rank == 1)
                && record
                    .expert_profession
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .is_none()
            {
                return err_step("Veuillez préciser le métier de votre Expert (rang 1).");
            }
            if record
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == PATH_VOIE_DE_L_EXPERT && a.rank == 3)
                && record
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
                    .is_none()
            {
                return err_step("Veuillez définir le Talent spécial de votre Expert (rang 3).");
            }
            if record
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == PATH_VOIE_DE_L_ERUDIT && a.rank == 3)
            {
                let d1 = record
                    .path_rank_choices
                    .get(&format!("{PATH_VOIE_DE_L_ERUDIT}_1"));
                let d3 = record
                    .path_rank_choices
                    .get(&format!("{PATH_VOIE_DE_L_ERUDIT}_3"));
                if d1.is_some() && d1 == d3 {
                    return err_step(
                        "Le domaine secondaire d'Érudit (rang 3) doit être différent du domaine principal (rang 1).",
                    );
                }
            }
            if record
                .acquired_abilities
                .iter()
                .any(|a| a.path_id == PATH_VOIE_DE_L_HOMME_D_ARMES && a.rank == 2)
            {
                let chosen_armor = record
                    .path_rank_choices
                    .get(&format!("{PATH_VOIE_DE_L_HOMME_D_ARMES}_2"))
                    .map(String::as_str)
                    .unwrap_or("");
                let eligible = get_eligible_seconde_peau_armor_ids(Some(&record.people_id), rules);
                if !eligible.iter().any(|id| id == chosen_armor) {
                    return err_step(
                        "Veuillez choisir une armure de prédilection valide pour Seconde peau (rang 2).",
                    );
                }
            }

            if has_human_diversity_rank1(record)
                && !is_human_diversity_valid_for_mode(record.human_diversity.as_ref(), is_hist)
            {
                return err_step(if is_hist {
                    "Veuillez indiquer votre profession ou hobby (+5) pour la capacité Diversité."
                } else {
                    "Veuillez choisir l'origine (et, si remplacé, le gagne-pain) pour la capacité Diversité."
                });
            }

            ok_step()
        }
        5 => ok_step(),
        6 => {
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
                return err_step(
                    "Veuillez saisir un âge numérique valide (ex. 25 ou 25 ans).",
                );
            };
            if let Some(people) = rules.peoples.get(&record.people_id) {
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
            }

            if let Ok(computed) = RulesEngine::compute_sheet(record, rules) {
                let remaining = computed.languages_info.bonus_language_slots
                    - computed.languages_info.used_bonus_slots;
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

            ok_step()
        }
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
