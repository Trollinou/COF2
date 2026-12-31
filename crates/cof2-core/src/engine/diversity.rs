use crate::engine::paths::is_historical_mode;
use crate::models::{CharacterRecord, HumanDiversityChoice};
use crate::rules::RulesDatabase;
use serde::{Deserialize, Serialize};
use specta::Type;

pub const HUMAN_DIVERSITY_PATH_ID: &str = "voie-de-l-humain";
pub const NEPHILIM_PATH_ID: &str = "voie-du-nephilim";

/// Indique si la voie accorde un choix de domaines d'origine sociale ou géographique au rang 1.
pub fn is_diversity_origin_path(path_id: &str) -> bool {
    matches!(path_id, HUMAN_DIVERSITY_PATH_ID | NEPHILIM_PATH_ID)
}

/// Libellé de la capacité raciale de rang 1 accordant le choix de domaines d'origine.
pub fn diversity_ability_label(record: &CharacterRecord) -> &'static str {
    let has_human = record.people_id == "humain"
        || record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == HUMAN_DIVERSITY_PATH_ID && a.rank == 1);
    let has_nephilim = record.people_id == "nephilim"
        || record
            .acquired_abilities
            .iter()
            .any(|a| a.path_id == NEPHILIM_PATH_ID && a.rank == 1);
    if has_nephilim && !has_human {
        "Photosensible"
    } else {
        "Diversité"
    }
}

pub struct HumanOriginPreset {
    pub id: &'static str,
    pub label: &'static str,
    pub domains: [&'static str; 2],
}

pub const HUMAN_ORIGINS: [HumanOriginPreset; 6] = [
    HumanOriginPreset {
        id: "montagnard",
        label: "Montagnard",
        domains: ["Escalade", "Résistance au froid"],
    },
    HumanOriginPreset {
        id: "citadin",
        label: "Citadin",
        domains: ["Commerce", "Résistance aux maladies"],
    },
    HumanOriginPreset {
        id: "campagnard",
        label: "Campagnard",
        domains: ["Météorologie", "Équitation"],
    },
    HumanOriginPreset {
        id: "riverain",
        label: "Riverain",
        domains: ["Natation", "Navigation"],
    },
    HumanOriginPreset {
        id: "sauvage",
        label: "Sauvage",
        domains: ["Chasser", "Pister"],
    },
    HumanOriginPreset {
        id: "nomade",
        label: "Nomade",
        domains: ["Orientation", "Résistance à la chaleur ou au froid"],
    },
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedHumanDiversity {
    pub origin_id: String,
    pub origin_label: String,
    pub base_domains: [String; 2],
    pub effective_domains: [String; 2],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub replaced_domain_index: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub replacement_trade: Option<String>,
}

/// Indique si le personnage possède une capacité de rang 1 accordant des domaines d'origine
/// (« Diversité » pour l'humain ou « Photosensible » pour le nephilim).
pub fn has_human_diversity_rank1(record: &CharacterRecord) -> bool {
    if record
        .acquired_abilities
        .iter()
        .any(|a| is_diversity_origin_path(&a.path_id) && a.rank == 1)
    {
        return true;
    }
    matches!(record.people_id.as_str(), "humain" | "nephilim")
}

/// Résout l'origine et les deux domaines effectifs (+3), ou le bonus +5 en mode Historique.
pub fn resolve_human_diversity(
    choice: Option<&HumanDiversityChoice>,
) -> Option<ResolvedHumanDiversity> {
    let choice = choice?;
    if choice.origin_id.is_empty() {
        return None;
    }

    if choice.origin_id == "historical" {
        let trade = choice
            .historical_trade_bonus
            .as_deref()
            .or(choice.replacement_trade.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())?
            .to_string();
        return Some(ResolvedHumanDiversity {
            origin_id: "historical".to_string(),
            origin_label: "Profession / Hobby (Historique)".to_string(),
            base_domains: [trade.clone(), String::new()],
            effective_domains: [trade.clone(), String::new()],
            replaced_domain_index: None,
            replacement_trade: Some(trade),
        });
    }

    let (origin_label, base_domains) = if choice.origin_id == "custom" {
        let label = choice
            .custom_origin_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Origine personnalisée")
            .to_string();
        let d1 = choice
            .custom_domain_1
            .as_deref()
            .map(str::trim)
            .unwrap_or("")
            .to_string();
        let d2 = choice
            .custom_domain_2
            .as_deref()
            .map(str::trim)
            .unwrap_or("")
            .to_string();
        (label, [d1, d2])
    } else {
        let preset = HUMAN_ORIGINS.iter().find(|o| o.id == choice.origin_id)?;
        (
            preset.label.to_string(),
            [preset.domains[0].to_string(), preset.domains[1].to_string()],
        )
    };

    let trade = choice
        .replacement_trade
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let replaced_idx = match choice.replaced_domain_index {
        Some(0) => Some(0u8),
        Some(1) => Some(1u8),
        _ => None,
    };

    let mut effective_domains = base_domains.clone();
    let (final_idx, final_trade) = match (replaced_idx, trade) {
        (Some(idx), Some(t)) => {
            effective_domains[idx as usize] = t.clone();
            (Some(idx), Some(t))
        }
        _ => (None, None),
    };

    Some(ResolvedHumanDiversity {
        origin_id: choice.origin_id.clone(),
        origin_label,
        base_domains,
        effective_domains,
        replaced_domain_index: final_idx,
        replacement_trade: final_trade,
    })
}

/// Vérifie que le choix de Diversité est complet et valide.
pub fn is_human_diversity_valid(choice: Option<&HumanDiversityChoice>) -> bool {
    is_human_diversity_valid_for_mode(choice, false)
}

/// Vérifie que le choix de Diversité est complet et valide selon le mode (Classique ou Historique).
pub fn is_human_diversity_valid_for_mode(
    choice: Option<&HumanDiversityChoice>,
    is_historical: bool,
) -> bool {
    let Some(choice) = choice else {
        return false;
    };
    if choice.origin_id.is_empty() {
        return false;
    }

    if is_historical {
        if choice.origin_id != "historical" {
            return false;
        }
        return choice
            .historical_trade_bonus
            .as_deref()
            .or(choice.replacement_trade.as_deref())
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
    }

    if choice.origin_id == "historical" {
        return false;
    }

    let has_trade = choice
        .replacement_trade
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);

    if choice.origin_id == "custom" {
        let has_name = choice
            .custom_origin_name
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        if !has_name {
            return false;
        }
        let d1_ok = if choice.replaced_domain_index == Some(0) {
            has_trade
        } else {
            choice
                .custom_domain_1
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false)
        };
        let d2_ok = if choice.replaced_domain_index == Some(1) {
            has_trade
        } else {
            choice
                .custom_domain_2
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false)
        };
        return d1_ok && d2_ok;
    }

    if !HUMAN_ORIGINS.iter().any(|o| o.id == choice.origin_id) {
        return false;
    }

    if matches!(choice.replaced_domain_index, Some(0 | 1)) {
        return has_trade;
    }

    true
}

/// Formate la note situationnelle associée au choix de Diversité.
pub fn format_human_diversity_note(choice: Option<&HumanDiversityChoice>) -> Option<String> {
    format_human_diversity_note_for_mode(choice, false)
}

/// Formate la note situationnelle associée au choix de domaines d'origine selon le mode.
pub fn format_human_diversity_note_for_mode(
    choice: Option<&HumanDiversityChoice>,
    is_historical: bool,
) -> Option<String> {
    format_diversity_note_with_label(choice, is_historical, "Diversité")
}

/// Formate la note situationnelle associée au choix de domaines d'origine pour la fiche donnée
/// (« Diversité » pour l'humain / demi-elfe, « Photosensible » pour le nephilim).
pub fn format_human_diversity_note_for_record(
    record: &CharacterRecord,
    is_historical: bool,
) -> Option<String> {
    format_diversity_note_with_label(
        record.human_diversity.as_ref(),
        is_historical,
        diversity_ability_label(record),
    )
}

fn format_diversity_note_with_label(
    choice: Option<&HumanDiversityChoice>,
    is_historical: bool,
    ability_label: &str,
) -> Option<String> {
    let resolved = resolve_human_diversity(choice)?;
    if is_historical || resolved.origin_id == "historical" {
        let trade = resolved
            .replacement_trade
            .as_deref()
            .or_else(|| resolved.effective_domains.first().map(String::as_str))
            .map(str::trim)
            .filter(|s| !s.is_empty())?;
        return Some(format!(
            "{ability_label} (Historique) : +5 aux tests de {trade} (remplace le bonus d'origine)"
        ));
    }
    let formatted: Vec<String> = resolved
        .effective_domains
        .iter()
        .enumerate()
        .filter_map(|(idx, d)| {
            if d.is_empty() {
                None
            } else if resolved.replaced_domain_index == Some(idx as u8) {
                Some(format!("{d} (gagne-pain)"))
            } else {
                Some(d.clone())
            }
        })
        .collect();

    if formatted.is_empty() {
        None
    } else {
        Some(format!(
            "{ability_label} ({}) : +3 aux tests de {}",
            resolved.origin_label,
            formatted.join(" et ")
        ))
    }
}

pub fn is_human_diversity_historical_mode(record: &CharacterRecord, rules: &RulesDatabase) -> bool {
    is_historical_mode(record, rules)
}
