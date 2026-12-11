use crate::models::{StatBlock, StatCode, StartingAgeCategory, VeryYoungBonus};

/// Modificateurs de caractéristiques liés à la catégorie d'âge de départ (Atlas).
pub fn age_stat_modifiers(category: Option<StartingAgeCategory>) -> StatBlock {
    let mut stats = StatBlock::default();
    match category {
        Some(StartingAgeCategory::TresJeune) => {
            stats.set(StatCode::INT, -1);
        }
        Some(StartingAgeCategory::Mur) => {
            stats.set(StatCode::AGI, -1);
        }
        Some(StartingAgeCategory::Venerable) => {
            stats.set(StatCode::AGI, -1);
            stats.set(StatCode::CON, -1);
        }
        Some(StartingAgeCategory::Jeune) | None => {}
    }
    stats
}

/// Bonus de ressources (PC, DR) accordés à un personnage Très jeune.
pub fn age_resource_bonuses(
    category: Option<StartingAgeCategory>,
    choice: Option<VeryYoungBonus>,
) -> (i32, i32) {
    match (category, choice) {
        (Some(StartingAgeCategory::TresJeune), Some(VeryYoungBonus::Pc)) => (1, 0),
        (Some(StartingAgeCategory::TresJeune), Some(VeryYoungBonus::Dr)) => (0, 1),
        _ => (0, 0),
    }
}

/// Points de capacité bonus accordés à la création selon la catégorie d'âge.
pub fn age_creation_capability_points(category: Option<StartingAgeCategory>) -> i32 {
    match category {
        Some(StartingAgeCategory::Mur) => 2,
        Some(StartingAgeCategory::Venerable) => 4,
        Some(StartingAgeCategory::TresJeune) | Some(StartingAgeCategory::Jeune) | None => 0,
    }
}

/// Rang maximal atteignable à la création selon la catégorie d'âge.
pub fn age_creation_max_rank(category: Option<StartingAgeCategory>) -> u8 {
    match category {
        Some(StartingAgeCategory::Mur) => 2,
        Some(StartingAgeCategory::Venerable) => 3,
        Some(StartingAgeCategory::TresJeune) | Some(StartingAgeCategory::Jeune) | None => 1,
    }
}

/// Extrait 1 ou 2 bornes entières depuis une chaîne de repère d'âge (ex: `"20 ans"`, `"0 à 5 ans"`).
pub fn parse_age_bounds(raw: &str) -> Option<(u32, u32)> {
    let mut nums = Vec::new();
    let mut current = String::new();
    for ch in raw.chars() {
        if ch.is_ascii_digit() {
            current.push(ch);
        } else if !current.is_empty() {
            if let Ok(val) = current.parse::<u32>() {
                nums.push(val);
            }
            current.clear();
        }
    }
    if !current.is_empty() {
        if let Ok(val) = current.parse::<u32>() {
            nums.push(val);
        }
    }
    match nums.as_slice() {
        [] => None,
        [single] => Some((*single, *single)),
        [a, b, ..] => Some((*a.min(b), *a.max(b))),
    }
}

/// Parse un âge saisi par le joueur (accepte un entier avec ou sans suffixe `"an"` / `"ans"`).
pub fn parse_character_age(raw: &str) -> Option<u32> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_lowercase();
    let numeric_part = if let Some(stripped) = lower.strip_suffix("ans") {
        stripped.trim()
    } else if let Some(stripped) = lower.strip_suffix("an") {
        stripped.trim()
    } else {
        lower.as_str()
    };
    if numeric_part.is_empty() || !numeric_part.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    numeric_part.parse::<u32>().ok()
}

/// Calcule l'intervalle inclusif `(min, max)` autorisé pour un peuple et une catégorie d'âge.
pub fn allowed_age_range(
    starting_age: &str,
    life_expectancy: &str,
    category: Option<StartingAgeCategory>,
) -> (u32, u32) {
    let (start_min, start_max) = parse_age_bounds(starting_age).unwrap_or((18, 18));
    let (_, life_max_raw) = parse_age_bounds(life_expectancy).unwrap_or((100, 100));
    let start_ref = if start_min > 0 { start_min } else { start_max };
    let life_max = life_max_raw.max(start_ref + 2);

    let one_third = (life_max / 3).max(start_ref);
    let two_thirds = ((life_max * 2) / 3).max(one_third + 1);

    match category {
        Some(StartingAgeCategory::TresJeune) => {
            let min = if start_min == 0 { 0 } else { 1 };
            let max = start_ref.saturating_sub(1).max(min);
            (min, max)
        }
        Some(StartingAgeCategory::Jeune) => (start_ref, one_third),
        Some(StartingAgeCategory::Mur) => (one_third + 1, two_thirds),
        Some(StartingAgeCategory::Venerable) => (two_thirds + 1, life_max),
        None => (start_min, life_max_raw.max(start_min)),
    }
}

/// Calcule un âge par défaut propre (ex: `"15 ans"`, `"113 ans"`) compatible avec les bornes.
pub fn default_age_string_for_people(
    starting_age: &str,
    life_expectancy: &str,
    category: Option<StartingAgeCategory>,
) -> String {
    let (min, max) = allowed_age_range(starting_age, life_expectancy, category);
    let value = match category {
        Some(StartingAgeCategory::TresJeune) => {
            let delta = ((max as f64) * 0.15).round() as u32;
            max.saturating_sub(delta).max(min)
        }
        Some(StartingAgeCategory::Mur) => (min + max) / 2,
        Some(StartingAgeCategory::Venerable) => {
            let quarter = (max.saturating_sub(min) / 4).max(1);
            (min + quarter).min(max)
        }
        Some(StartingAgeCategory::Jeune) | None => min,
    };
    format!("{value} ans")
}

/// Libellé lisible d'une catégorie d'âge.
pub fn age_category_label(category: StartingAgeCategory) -> &'static str {
    match category {
        StartingAgeCategory::TresJeune => "Très jeune",
        StartingAgeCategory::Jeune => "Jeune",
        StartingAgeCategory::Mur => "Mûr",
        StartingAgeCategory::Venerable => "Vénérable",
    }
}

/// Note récapitulative des répercussions de l'âge variable pour les fiches et rappels.
pub fn age_situational_note(
    category: Option<StartingAgeCategory>,
    choice: Option<VeryYoungBonus>,
) -> Option<String> {
    match category {
        Some(StartingAgeCategory::TresJeune) => Some(match choice {
            Some(VeryYoungBonus::Pc) => "Âge (Très jeune) : -1 INT • +1 PC".to_string(),
            Some(VeryYoungBonus::Dr) => "Âge (Très jeune) : -1 INT • +1 DR".to_string(),
            None => "Âge (Très jeune) : -1 INT".to_string(),
        }),
        Some(StartingAgeCategory::Mur) => {
            Some("Âge (Mûr) : -1 AGI • +2 pts cap. (rang 2 max)".to_string())
        }
        Some(StartingAgeCategory::Venerable) => {
            Some("Âge (Vénérable) : -1 AGI, -1 CON • +4 pts cap. (rang 3 max)".to_string())
        }
        Some(StartingAgeCategory::Jeune) | None => None,
    }
}
