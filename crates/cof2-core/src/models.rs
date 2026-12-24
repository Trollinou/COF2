use crate::engine::companion::ResolvedCompanionStats;
use crate::engine::diversity::ResolvedHumanDiversity;
use crate::engine::equipment::EquipmentOptionsResult;
use crate::engine::grants::ResolvedExternalGrant;
use crate::engine::progression::CapabilityPointsSummary;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
pub enum StatCode {
    FOR,
    AGI,
    CON,
    PER,
    INT,
    VOL,
    CHA,
}

/// Bloc complet des 7 caractéristiques COF2 (garantit toutes les clés côté TypeScript).
#[allow(non_snake_case)]
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct StatBlock {
    pub FOR: i32,
    pub AGI: i32,
    pub CON: i32,
    pub PER: i32,
    pub INT: i32,
    pub VOL: i32,
    pub CHA: i32,
}

impl StatBlock {
    pub fn get(&self, code: StatCode) -> i32 {
        match code {
            StatCode::FOR => self.FOR,
            StatCode::AGI => self.AGI,
            StatCode::CON => self.CON,
            StatCode::PER => self.PER,
            StatCode::INT => self.INT,
            StatCode::VOL => self.VOL,
            StatCode::CHA => self.CHA,
        }
    }

    pub fn set(&mut self, code: StatCode, value: i32) {
        match code {
            StatCode::FOR => self.FOR = value,
            StatCode::AGI => self.AGI = value,
            StatCode::CON => self.CON = value,
            StatCode::PER => self.PER = value,
            StatCode::INT => self.INT = value,
            StatCode::VOL => self.VOL = value,
            StatCode::CHA => self.CHA = value,
        }
    }

    pub fn add(&mut self, code: StatCode, delta: i32) {
        let cur = self.get(code);
        self.set(code, cur + delta);
    }

    pub fn iter(&self) -> [(StatCode, i32); 7] {
        [
            (StatCode::FOR, self.FOR),
            (StatCode::AGI, self.AGI),
            (StatCode::CON, self.CON),
            (StatCode::PER, self.PER),
            (StatCode::INT, self.INT),
            (StatCode::VOL, self.VOL),
            (StatCode::CHA, self.CHA),
        ]
    }
}

impl std::ops::Index<StatCode> for StatBlock {
    type Output = i32;

    fn index(&self, code: StatCode) -> &Self::Output {
        match code {
            StatCode::FOR => &self.FOR,
            StatCode::AGI => &self.AGI,
            StatCode::CON => &self.CON,
            StatCode::PER => &self.PER,
            StatCode::INT => &self.INT,
            StatCode::VOL => &self.VOL,
            StatCode::CHA => &self.CHA,
        }
    }
}

impl std::ops::IndexMut<StatCode> for StatBlock {
    fn index_mut(&mut self, code: StatCode) -> &mut Self::Output {
        match code {
            StatCode::FOR => &mut self.FOR,
            StatCode::AGI => &mut self.AGI,
            StatCode::CON => &mut self.CON,
            StatCode::PER => &mut self.PER,
            StatCode::INT => &mut self.INT,
            StatCode::VOL => &mut self.VOL,
            StatCode::CHA => &mut self.CHA,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum WeaponCategory {
    Contact,
    Distance,
}

impl WeaponCategory {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Contact => "contact",
            Self::Distance => "distance",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        if s.eq_ignore_ascii_case("distance") {
            Self::Distance
        } else {
            Self::Contact
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
pub enum EnergyType {
    PM,
    PE,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum StartingAgeCategory {
    TresJeune,
    Jeune,
    Mur,
    Venerable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum VeryYoungBonus {
    Pc,
    Dr,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
pub enum ProfileFamily {
    Aventuriers,
    Combattants,
    Mages,
    Mystiques,
}

impl ProfileFamily {
    pub const fn label(self) -> &'static str {
        match self {
            Self::Aventuriers => "Aventuriers",
            Self::Combattants => "Combattants",
            Self::Mages => "Mages",
            Self::Mystiques => "Mystiques",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AcquiredAbility {
    pub path_id: String,
    pub rank: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CharacterWeaponInstance {
    pub id: String,
    pub weapon_ref_id: String,
    pub name: String,
    pub damage: String,
    pub range: String,
    pub category: WeaponCategory,
    #[serde(default)]
    pub bonus_attack: i32,
    #[serde(default)]
    pub bonus_damage: i32,
    #[serde(default)]
    pub requires_two_hands: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attack_stat_used: Option<StatCode>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attack_stat_source: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct InventoryItem {
    pub id: String,
    pub name: String,
    pub quantity: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Coins {
    pub pa: i32,
    pub pc: i32,
    pub po: i32,
}

/// Choix structuré pour la capacité « Diversité » (Voie de l'humain, Rang 1)
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HumanDiversityChoice {
    pub origin_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_origin_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_domain_1: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_domain_2: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replaced_domain_index: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replacement_trade: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub historical_trade_bonus: Option<String>,
}

/// Mémorisation détaillée des apprentissages et choix effectués à un niveau précis
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LevelProgressionStep {
    pub level: u8,
    pub hp_gain: i32,
    #[serde(default)]
    pub abilities_learned: Vec<AcquiredAbility>,
    #[serde(default)]
    pub selected_path_ids: Vec<String>,
    #[serde(default)]
    pub path_rank_choices: HashMap<String, String>,
    #[serde(default)]
    pub manual_stat_bonuses: HashMap<StatCode, i32>,
    #[serde(default)]
    pub languages_learned: Vec<String>,
    #[serde(default)]
    pub secondary_talents_learned: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub divine_ability_replaced_path_id: Option<String>,
    #[serde(default)]
    pub external_ability_choices: HashMap<String, AcquiredAbility>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_half_hp_pending: Option<bool>,
    #[serde(default)]
    pub timestamp: String,
}

/// Modèle persistant officiel d'un personnage COF2 (compatible avec les fichiers .cof2)
#[derive(Debug, Clone, Default, Serialize, Deserialize, Type)]
#[serde(default, rename_all = "camelCase")]
pub struct CharacterRecord {
    pub id: String,
    #[serde(default = "default_version")]
    pub version: String,
    pub updated_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub creation_completed: Option<bool>,
    pub name: String,
    pub player_name: String,
    pub sex: String,
    pub age: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub starting_age_category: Option<StartingAgeCategory>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub very_young_bonus: Option<VeryYoungBonus>,
    pub height: String,
    pub weight: String,
    pub physical_traits: String,
    pub languages: Vec<String>,
    pub secondary_talents: Vec<String>,
    pub background: String,
    pub ideal: String,
    pub flaw: String,
    pub notes: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub deity: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub divine_ability_replaced_path_id: Option<String>,

    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub use_historical_paths: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wild_elf_alias: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expert_profession: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expert_special_talent: Option<String>,

    pub people_id: String,
    pub profile_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile_family: Option<ProfileFamily>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_hybrid: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub secondary_profile_id: Option<String>,
    pub level: u8,

    pub base_stats: StatBlock,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stat_array_preset: Option<String>,
    pub racial_stat_choices: Vec<StatCode>,
    pub racial_stat_modifiers: StatBlock,
    pub manual_stat_bonuses: StatBlock,

    pub selected_path_ids: Vec<String>,
    pub acquired_abilities: Vec<AcquiredAbility>,
    pub path_rank_choices: HashMap<String, String>,
    pub external_ability_choices: HashMap<String, AcquiredAbility>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub human_diversity: Option<HumanDiversityChoice>,

    /// Historique des apprentissages niveau par niveau (permet de tracer et de revenir en arrière)
    pub progression_history: Vec<LevelProgressionStep>,

    pub current_hp: i32,
    pub max_hp_bonus: i32,
    pub level_up_hp_gains: Vec<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub half_hp_pending: Option<bool>,
    pub current_dr: i32,
    pub current_pc: i32,
    pub current_pm: i32,

    #[serde(skip_serializing_if = "Option::is_none")]
    pub equipped_armor_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub equipped_shield_id: Option<String>,

    pub weapons: Vec<CharacterWeaponInstance>,
    pub inventory: Vec<InventoryItem>,
    pub coins: Coins,
}

fn default_version() -> String {
    crate::APP_VERSION.to_string()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AttackBonuses {
    pub contact: i32,
    pub distance: i32,
    pub magique: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum LiteracyStatus {
    Illiterate,
    Hesitant,
    Literate,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LanguageSummary {
    pub automatic_languages: Vec<String>,
    pub bonus_language_slots: i32,
    pub used_bonus_slots: i32,
    pub argotien_slot_cost: i32,
    pub literacy: LiteracyStatus,
    pub int_note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WeaponModifierRule {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tags: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weapon_ids: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<WeaponCategory>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub grant_proficiency: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attack_bonus: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub damage_bonus: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub damage_stat_bonus: Option<StatCode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub crit_range_bonus: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

/// Fiche de statistiques dérivées calculée à la volée par le moteur Rust
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ComputedWeaponInfo {
    pub weapon_id: String,
    pub atk_bonus: i32,
    pub stat_used: StatCode,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_name: Option<String>,
    pub is_substituted: bool,
    pub dm_bonus: String,
    pub crit_min: i32,
    pub crit_range: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ComputedCharacterSheet {
    pub record: CharacterRecord,
    pub base_stats: StatBlock,
    pub racial_bonus_stats: StatBlock,
    pub path_bonus_stats: StatBlock,
    pub manual_bonus_stats: StatBlock,
    pub age_bonus_stats: StatBlock,
    pub other_bonus_stats: StatBlock,
    pub final_stats: StatBlock,
    pub bab: i32,
    pub defense: i32,
    pub defense_stat: StatCode,
    pub defense_stat_source: Option<String>,
    pub effective_agi: i32,
    pub armor_defense: i32,
    pub shield_defense: i32,
    pub initiative: i32,
    pub max_hp: i32,
    pub max_dr: i32,
    pub dr_dice: String,
    pub max_pc: i32,
    pub max_pm: i32,
    pub energy_type: EnergyType,
    pub effective_family: ProfileFamily,
    pub is_hybrid: bool,
    pub secondary_profile_name: Option<String>,
    pub attacks: AttackBonuses,
    pub contact_attack_stat: StatCode,
    pub contact_attack_stat_source: Option<String>,
    pub distance_attack_stat: StatCode,
    pub distance_attack_stat_source: Option<String>,
    pub path_bonus_defense: i32,
    pub path_bonus_initiative: i32,
    pub path_bonus_hp: i32,
    pub path_bonus_attacks: AttackBonuses,
    pub path_bonus_damage: AttackBonuses,
    pub path_crit_range_bonus: i32,
    pub path_bonus_pc: i32,
    pub path_bonus_dr: i32,
    pub path_bonus_pm: i32,
    pub age_bonus_pc: i32,
    pub age_bonus_dr: i32,
    pub active_weapon_modifiers: Vec<WeaponModifierRule>,
    pub situational_notes: Vec<String>,
    pub languages_info: LanguageSummary,
    #[serde(default)]
    pub companions: Vec<ResolvedCompanionStats>,
    #[serde(default)]
    pub computed_weapons: Vec<ComputedWeaponInfo>,
    #[serde(default)]
    pub capability_points: CapabilityPointsSummary,
    #[serde(default)]
    pub equipment_options: EquipmentOptionsResult,
    #[serde(default)]
    pub external_grants: Vec<ResolvedExternalGrant>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_human_diversity: Option<ResolvedHumanDiversity>,
    #[serde(default)]
    pub armor_spell_costs: HashMap<String, i32>,
    #[serde(default)]
    pub armor_penalty: i32,
    #[serde(default)]
    pub base_armor_penalty: i32,
    #[serde(default)]
    pub is_historical_mode: bool,
    #[serde(default)]
    pub required_books: Vec<crate::books::ExtensionBookId>,
}
