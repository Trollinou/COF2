use crate::models::{ProfileFamily, StatCode, WeaponCategory, WeaponModifierRule};
use serde::de::{self, Visitor};
use serde::{Deserialize, Deserializer, Serialize};
use specta::Type;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt;
#[cfg(feature = "embed-extensions")]
use std::sync::OnceLock;
use thiserror::Error;

#[derive(Debug, Error, Serialize, Deserialize, Type)]
pub enum RuleError {
    #[error("Peuple non reconnu : {0}")]
    PeopleNotFound(String),
    #[error("Profil non reconnu : {0}")]
    ProfileNotFound(String),
    #[error("Voie non reconnue : {0}")]
    PathNotFound(String),
    #[error("Capacité ou rang manquant : voie {0}, rang {1}")]
    RankNotFound(String, u8),
    #[error("Niveau invalide ({0}) : doit être compris entre 1 et 20")]
    InvalidLevel(u8),
    #[error("Erreur de chargement du compendium : {0}")]
    DatabaseLoad(String),
    #[error("Erreur de règle : {0}")]
    Custom(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RacialStatOption {
    AnyLowest,
    Stat(StatCode),
}

impl<'de> Deserialize<'de> for RacialStatOption {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        let s = String::deserialize(deserializer)?;
        if s == "ANY_LOWEST" {
            return Ok(Self::AnyLowest);
        }
        match s.as_str() {
            "FOR" => Ok(Self::Stat(StatCode::FOR)),
            "AGI" => Ok(Self::Stat(StatCode::AGI)),
            "CON" => Ok(Self::Stat(StatCode::CON)),
            "PER" => Ok(Self::Stat(StatCode::PER)),
            "INT" => Ok(Self::Stat(StatCode::INT)),
            "VOL" => Ok(Self::Stat(StatCode::VOL)),
            "CHA" => Ok(Self::Stat(StatCode::CHA)),
            other => Err(de::Error::unknown_variant(
                other,
                &[
                    "ANY_LOWEST",
                    "FOR",
                    "AGI",
                    "CON",
                    "PER",
                    "INT",
                    "VOL",
                    "CHA",
                ],
            )),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RacialStatChoice {
    pub value: i32,
    pub options: Vec<RacialStatOption>,
}

fn deserialize_optional_stat_list<'de, D>(
    deserializer: D,
) -> Result<Option<Vec<(StatCode, i32)>>, D::Error>
where
    D: Deserializer<'de>,
{
    let opt = Option::<HashMap<StatCode, i32>>::deserialize(deserializer)?;
    Ok(opt.map(|map| map.into_iter().collect()))
}

fn deserialize_threshold_table<'de, D>(deserializer: D) -> Result<Option<Vec<(i32, i32)>>, D::Error>
where
    D: Deserializer<'de>,
{
    let opt = Option::<HashMap<String, i32>>::deserialize(deserializer)?;
    match opt {
        None => Ok(None),
        Some(map) => {
            let mut entries = Vec::with_capacity(map.len());
            for (k, v) in map {
                let threshold = k.parse::<i32>().map_err(|_| {
                    de::Error::custom(format!("Clé numérique invalide dans table : {k}"))
                })?;
                entries.push((threshold, v));
            }
            entries.sort_unstable_by_key(|(t, _)| *t);
            Ok(Some(entries))
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeopleEquipmentRules {
    pub size_defense_bonus: Option<i32>,
    pub size_notes: Option<Vec<String>>,
    #[serde(default)]
    pub preferred_armor_id: Option<String>,
    #[serde(default)]
    pub forbidden_weapon_ids: Option<Vec<String>>,
    #[serde(default)]
    pub max_damage_dice: Option<i32>,
    #[serde(default)]
    pub two_handed_weapon_ids: Option<Vec<String>>,
    #[serde(default)]
    pub two_handed_min_damage_dice: Option<i32>,
    #[serde(default)]
    pub max_one_handed_damage_dice: Option<i32>,
    #[serde(default)]
    pub summary: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupersededByRef {
    pub book: String,
    pub id: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeopleStatic {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub canonical_id: Option<String>,
    #[serde(default)]
    pub superseded_by: Option<SupersededByRef>,
    #[serde(default)]
    pub fixed_sex: Option<String>,
    #[serde(default)]
    pub default_languages: String,
    #[serde(default)]
    pub starting_age: String,
    #[serde(default)]
    pub life_expectancy: String,
    #[serde(default)]
    pub height_range: String,
    #[serde(default)]
    pub weight_range: String,
    #[serde(default)]
    pub physical_traits: String,
    #[serde(default)]
    pub racial_path_id: Option<String>,
    #[serde(default)]
    pub selectable_racial_paths: Option<Vec<String>>,
    #[serde(default, deserialize_with = "deserialize_optional_stat_list")]
    pub stats: Option<Vec<(StatCode, i32)>>,
    #[serde(default, deserialize_with = "deserialize_optional_stat_list")]
    pub max_stats: Option<Vec<(StatCode, i32)>>,
    pub stat_choices: Option<Vec<RacialStatChoice>>,
    pub equipment_rules: Option<PeopleEquipmentRules>,
}

impl PeopleStatic {
    /// Retourne la langue maternelle du peuple (hors "Commun"), si elle existe.
    pub fn native_language(&self) -> Option<String> {
        let langs: Vec<&str> = self
            .default_languages
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("Commun"))
            .collect();
        if langs.is_empty() {
            None
        } else {
            Some(langs.join(", "))
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ShieldPermission {
    #[default]
    None,
    Small,
    Any,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ArmorItemType {
    Armor,
    Shield,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PathType {
    Domain,
    HistoricalGeo,
    HistoricalPro,
    Mage,
    Prestige,
    Profile,
    Racial,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BonusTarget {
    AtkContact,
    AtkDistance,
    AtkMagic,
    CritRange,
    DamageReduction,
    Defense,
    DmContact,
    DmDistance,
    DmMagic,
    Dr,
    Hp,
    Initiative,
    Pc,
    Pm,
    ScalingDieStep,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SubstitutionTarget {
    AttackContact,
    AttackDistance,
    Defense,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BonusCondition {
    NoArmor,
    NoShield,
    LightArmor,
    HeavyArmor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WeaponFilter {
    Any,
    BareHands,
    LightWeapons,
    Sabres,
    DuellisteWeapons,
    DanseurWeapons,
    Projectiles,
    OneHanded,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileWeaponRulesStatic {
    pub allowed_categories: Option<Vec<WeaponCategory>>,
    pub allowed_damage_types: Option<Vec<String>>,
    #[serde(default)]
    pub forbid_powder: bool,
    #[serde(default)]
    pub forbid_crossbows: bool,
    pub forbidden_tags: Option<Vec<String>>,
    #[serde(default)]
    pub forbid_improved_crit: bool,
    pub max_hands: Option<u8>,
    pub max_hands_melee: Option<u8>,
    pub allowed_exception_weapon_ids: Option<Vec<String>>,
    pub explicit_allowed_weapon_ids: Option<Vec<String>>,
    pub max_damage_dice: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileEquipmentRulesStatic {
    pub max_armor_id: Option<String>,
    #[serde(default)]
    pub shield_permission: ShieldPermission,
    #[serde(default)]
    pub max_spellcasting_armor_def: Option<i32>,
    pub weapon_rules: Option<ProfileWeaponRulesStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileDefaultEquipmentStatic {
    pub armor_id: Option<String>,
    pub shield_id: Option<String>,
    pub default_weapon_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileFamilyRulesStatic {
    pub hp_per_level: i32,
    pub hd: String,
    #[serde(default, rename = "bonusPC")]
    pub bonus_pc: i32,
    #[serde(default, rename = "bonusDR")]
    pub bonus_dr: i32,
    #[serde(default)]
    pub has_mage_bonus: bool,
    #[serde(default)]
    pub can_use_voie_du_mage: bool,
}

#[derive(Debug, Clone)]
pub struct FamilyRulesTable {
    pub aventuriers: ProfileFamilyRulesStatic,
    pub combattants: ProfileFamilyRulesStatic,
    pub mages: ProfileFamilyRulesStatic,
    pub mystiques: ProfileFamilyRulesStatic,
}

impl FamilyRulesTable {
    pub fn get(&self, family: ProfileFamily) -> &ProfileFamilyRulesStatic {
        match family {
            ProfileFamily::Aventuriers => &self.aventuriers,
            ProfileFamily::Combattants => &self.combattants,
            ProfileFamily::Mages => &self.mages,
            ProfileFamily::Mystiques => &self.mystiques,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStatic {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub family: Option<ProfileFamily>,
    #[serde(default)]
    pub hp_per_level: Option<i32>,
    #[serde(default)]
    pub can_use_voie_du_mage: Option<bool>,
    #[serde(default)]
    pub paths: Vec<String>,
    #[serde(default)]
    pub optional_paths: Vec<String>,
    #[serde(default)]
    pub is_family_selectable: bool,
    #[serde(default)]
    pub primary_stats: Vec<StatCode>,
    #[serde(default)]
    pub equipment_rules: Option<ProfileEquipmentRulesStatic>,
    #[serde(default)]
    pub default_equipment: Option<ProfileDefaultEquipmentStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArmorStatic {
    pub id: String,
    pub name: String,
    pub def: i32,
    pub max_agi: Option<i32>,
    #[serde(default)]
    pub price: String,
    #[serde(rename = "type")]
    pub item_type: ArmorItemType,
    pub notes: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub restricted_to_people_ids: Option<Vec<String>>,
    #[serde(default)]
    pub equivalent_armor_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DamageStatOverride {
    #[default]
    Inherit,
    None,
    Stat(StatCode),
}

fn deserialize_damage_stat_override<'de, D>(deserializer: D) -> Result<DamageStatOverride, D::Error>
where
    D: Deserializer<'de>,
{
    match Option::<StatCode>::deserialize(deserializer)? {
        None => Ok(DamageStatOverride::None),
        Some(stat) => Ok(DamageStatOverride::Stat(stat)),
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeaponStatic {
    pub id: String,
    pub name: String,
    pub category: WeaponCategory,
    #[serde(default)]
    pub damage: String,
    #[serde(default)]
    pub two_handed_damage: Option<String>,
    #[serde(default)]
    pub damage_type: String,
    #[serde(default)]
    pub range: String,
    #[serde(default)]
    pub price: Option<String>,
    #[serde(default = "default_crit_min")]
    pub crit_min: i32,
    #[serde(default)]
    pub max_damage_dice: Option<i32>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub small_race_replacement_id: Option<String>,
    #[serde(default = "default_hands")]
    pub hands: u8,
    #[serde(default)]
    pub tags: Vec<String>,
    pub attack_stat: Option<StatCode>,
    #[serde(default, deserialize_with = "deserialize_damage_stat_override")]
    pub damage_stat: DamageStatOverride,
}

fn default_crit_min() -> i32 {
    20
}

fn default_hands() -> u8 {
    1
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipmentStatic {
    pub armors: Vec<ArmorStatic>,
    #[serde(default)]
    pub weapons: Vec<WeaponStatic>,
    #[serde(default)]
    pub starting_adventurer_kit: Vec<String>,
    #[serde(default)]
    pub armor_hierarchy: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CapRule {
    Rank,
    Number(i32),
}

impl<'de> Deserialize<'de> for CapRule {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        struct CapVisitor;
        impl Visitor<'_> for CapVisitor {
            type Value = CapRule;

            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str("la chaîne \"rank\" ou un entier")
            }

            fn visit_str<E: de::Error>(self, v: &str) -> Result<CapRule, E> {
                if v == "rank" {
                    Ok(CapRule::Rank)
                } else {
                    Err(E::unknown_variant(v, &["rank"]))
                }
            }

            fn visit_i64<E: de::Error>(self, v: i64) -> Result<CapRule, E> {
                i32::try_from(v).map(CapRule::Number).map_err(E::custom)
            }

            fn visit_u64<E: de::Error>(self, v: u64) -> Result<CapRule, E> {
                i32::try_from(v).map(CapRule::Number).map_err(E::custom)
            }
        }
        deserializer.deserialize_any(CapVisitor)
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScalingBonusRuleStatic {
    pub target: BonusTarget,
    pub flat: Option<i32>,
    pub stat: Option<StatCode>,
    pub per_rank: Option<i32>,
    pub per_level: Option<i32>,
    pub per_profile_rank3: Option<i32>,
    pub per_profile_rank4: Option<i32>,
    pub per_profile_rank5: Option<i32>,
    #[serde(default, deserialize_with = "deserialize_threshold_table")]
    pub at_rank: Option<Vec<(i32, i32)>>,
    #[serde(default, deserialize_with = "deserialize_threshold_table")]
    pub at_level: Option<Vec<(i32, i32)>>,
    pub cap: Option<CapRule>,
    pub condition: Option<BonusCondition>,
    pub non_stacking_group: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FallbackDefenseBonusStatic {
    #[serde(default)]
    pub flat: i32,
    #[serde(default, deserialize_with = "deserialize_threshold_table")]
    pub at_rank: Option<Vec<(i32, i32)>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatSubstitutionRuleStatic {
    pub target: SubstitutionTarget,
    pub replacement_stat: StatCode,
    pub base_stat: StatCode,
    pub weapon_filter: Option<WeaponFilter>,
    pub source_name: Option<String>,
    pub fallback_defense_bonus: Option<FallbackDefenseBonusStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum AllowedProfilesRule {
    Keyword(String),
    List(Vec<String>),
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AbilityRefStatic {
    pub path_id: String,
    pub rank: u8,
}

const fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalAbilityGrantRuleStatic {
    #[serde(default)]
    pub allowed_profiles: Option<AllowedProfilesRule>,
    #[serde(default)]
    pub allowed_families: Option<AllowedFamiliesRule>,
    pub max_rank: u8,
    pub default_ability: Option<AbilityRefStatic>,
    pub replacement_abilities: Option<Vec<AbilityRefStatic>>,
    #[serde(default = "default_true")]
    pub grants_mana: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RankChoiceOptionStatic {
    pub id: String,
    pub modifiers: Option<RankModifiersStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DynamicEffectRuleStatic {
    pub label: String,
    #[serde(default)]
    pub value_prefix: String,
    pub unit: String,
    pub suffix: Option<String>,
    #[serde(default)]
    pub base: i32,
    #[serde(default, deserialize_with = "deserialize_threshold_table")]
    pub at_rank: Option<Vec<(i32, i32)>>,
    pub per_rank: Option<i32>,
    pub per_level: Option<i32>,
    pub per_profile_rank3: Option<i32>,
    pub per_profile_rank4: Option<i32>,
    pub per_profile_rank5: Option<i32>,
    #[serde(default)]
    pub exclude_self_path: bool,
    #[serde(default)]
    pub extra_counted_paths: Vec<String>,
    pub stat: Option<StatCode>,
    pub max_value: Option<i32>,
    pub max_stat: Option<StatCode>,
    pub dice_prefix: Option<String>,
    pub bonus_stat: Option<StatCode>,
    #[serde(default)]
    pub bonus_level: bool,
    pub duration_stat: Option<StatCode>,
    pub duration_unit: Option<String>,
    #[serde(default)]
    pub hide_if_zero: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RankModifiersStatic {
    #[serde(default, deserialize_with = "deserialize_optional_stat_list")]
    pub stats: Option<Vec<(StatCode, i32)>>,
    pub bonuses: Option<Vec<ScalingBonusRuleStatic>>,
    pub dynamic_effects: Option<Vec<DynamicEffectRuleStatic>>,
    pub stat_substitutions: Option<Vec<StatSubstitutionRuleStatic>>,
    pub weapon_modifiers: Option<Vec<WeaponModifierRule>>,
    pub luck_stat_replacement: Option<StatCode>,
    pub mana_stat_replacement: Option<StatCode>,
    pub grant_external_ability: Option<ExternalAbilityGrantRuleStatic>,
    pub choice_options: Option<Vec<RankChoiceOptionStatic>>,
    pub situational_notes: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionFormulaStatic {
    pub base: Option<i32>,
    pub per_level: Option<i32>,
    pub per_rank: Option<i32>,
    pub per_profile_rank5: Option<i32>,
    pub profile_rank5_min_path_rank: Option<i32>,
    pub stat: Option<StatCode>,
    pub hero_stat_ref: Option<String>,
    pub offset: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatureAttackStatic {
    pub name: String,
    pub attack_bonus: Option<String>,
    pub attack_formula: Option<CompanionFormulaStatic>,
    pub damage: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionStatBlockStatic {
    pub name: String,
    pub defense: Option<String>,
    pub defense_formula: Option<CompanionFormulaStatic>,
    pub hp: Option<String>,
    pub hp_formula: Option<CompanionFormulaStatic>,
    pub initiative: Option<String>,
    pub initiative_formula: Option<CompanionFormulaStatic>,
    #[serde(default)]
    pub attacks: Vec<CreatureAttackStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionRankStatic {
    pub rank: u8,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub is_spell: bool,
    #[serde(default = "default_true")]
    pub grants_mana: bool,
    #[serde(default)]
    pub scaling_die_target_indexed: bool,
    pub modifiers: Option<RankModifiersStatic>,
    #[serde(default)]
    pub companions: Option<Vec<CompanionStatBlockStatic>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinProfilePathsAtRankStatic {
    pub count: usize,
    pub rank: u8,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum AllowedFamiliesRule {
    Keyword(String),
    List(Vec<ProfileFamily>),
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathPrerequisitesStatic {
    pub min_level: Option<u8>,
    pub allowed_families: Option<AllowedFamiliesRule>,
    pub min_profile_paths_at_rank: Option<MinProfilePathsAtRankStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathStatic {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(rename = "type")]
    pub path_type: Option<PathType>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub family_restriction: Option<String>,
    #[serde(default)]
    pub prerequisites: Option<PathPrerequisitesStatic>,
    #[serde(default)]
    pub deity: Option<String>,
    #[serde(default)]
    pub domain_title: Option<String>,
    #[serde(default)]
    pub symbol_desc: Option<String>,
    #[serde(default)]
    pub sacred_weapon: Option<String>,
    #[serde(default)]
    pub sacred_weapon_ids: Option<Vec<String>>,
    pub ranks: Vec<ActionRankStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DivineAbilityDef {
    #[serde(default)]
    pub source_path_id: Option<String>,
    pub rank: u8,
    #[serde(default)]
    pub custom_rank: Option<ActionRankStatic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeityStatic {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub domain_title: String,
    #[serde(default)]
    pub symbol_desc: String,
    #[serde(default)]
    pub sacred_weapon: String,
    #[serde(default)]
    pub sacred_weapon_ids: Vec<String>,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub alignment_group: String,
    #[serde(default)]
    pub domain_path_id: Option<String>,
    pub divine_ability: DivineAbilityDef,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacteristicArrayStatic {
    pub id: String,
    pub values: Vec<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TablesStatic {
    #[serde(default)]
    characteristic_arrays: Vec<CharacteristicArrayStatic>,
    #[serde(default)]
    profile_families: HashMap<ProfileFamily, ProfileFamilyRulesStatic>,
}

pub struct RulesDatabase {
    pub peoples: HashMap<String, PeopleStatic>,
    pub profiles: HashMap<String, ProfileStatic>,
    pub armors: HashMap<String, ArmorStatic>,
    pub weapons: HashMap<String, WeaponStatic>,
    pub paths: HashMap<String, PathStatic>,
    pub deities: HashMap<String, DeityStatic>,
    pub peoples_order: Vec<String>,
    pub profiles_order: Vec<String>,
    pub armors_order: Vec<String>,
    pub weapons_order: Vec<String>,
    pub paths_order: Vec<String>,
    pub deities_order: Vec<String>,
    pub armor_hierarchy: Vec<String>,
    pub armor_rank: HashMap<String, usize>,
    pub deity_aliases: HashMap<String, String>,
    pub deity_domain_paths: HashMap<String, String>,
    pub path_owner_profile: HashMap<String, String>,
    pub starting_adventurer_kit: Vec<String>,
    pub characteristic_arrays: Vec<CharacteristicArrayStatic>,
    pub family_rules: FamilyRulesTable,
    pub loaded_books: HashSet<String>,
    pub book_manifest: BookManifest,
}

#[cfg(feature = "embed-extensions")]
static GLOBAL_RULES_DB: OnceLock<Result<RulesDatabase, String>> = OnceLock::new();

impl RulesDatabase {
    /// Retourne une instance partagée du compendium statique complet (initialisée une seule fois).
    #[cfg(feature = "embed-extensions")]
    pub fn global() -> Result<&'static Self, RuleError> {
        match GLOBAL_RULES_DB.get_or_init(|| Self::load_embedded().map_err(|e| e.to_string())) {
            Ok(db) => Ok(db),
            Err(msg) => Err(RuleError::DatabaseLoad(msg.clone())),
        }
    }

    /// Retourne les règles de base associées à une famille de profils.
    pub fn family_rules(&self, family: ProfileFamily) -> &ProfileFamilyRulesStatic {
        self.family_rules.get(family)
    }

    /// Résout la famille effective d'un profil (choix joueur si sélectionnable, sinon famille du profil).
    pub fn effective_family(
        &self,
        profile: &ProfileStatic,
        chosen_family: Option<ProfileFamily>,
    ) -> ProfileFamily {
        if profile.is_family_selectable {
            if let Some(fam) = chosen_family {
                return fam;
            }
        }
        profile
            .family
            .or(chosen_family)
            .unwrap_or(ProfileFamily::Mystiques)
    }

    /// Retourne les PV par niveau effectifs d'un profil (surcharge profil ou défaut de famille).
    pub fn profile_hp_per_level(
        &self,
        profile: &ProfileStatic,
        chosen_family: Option<ProfileFamily>,
    ) -> i32 {
        profile.hp_per_level.unwrap_or_else(|| {
            let fam = self.effective_family(profile, chosen_family);
            self.family_rules(fam).hp_per_level
        })
    }

    /// Indique si le profil bénéficie du bonus de création Mage (rang 2 offert au niveau 1).
    pub fn profile_has_mage_bonus(
        &self,
        profile: &ProfileStatic,
        chosen_family: Option<ProfileFamily>,
    ) -> bool {
        let fam = self.effective_family(profile, chosen_family);
        self.family_rules(fam).has_mage_bonus
    }

    /// Indique si le profil peut remplacer sa voie de peuple par la Voie du mage.
    pub fn profile_can_use_voie_du_mage(
        &self,
        profile: &ProfileStatic,
        chosen_family: Option<ProfileFamily>,
    ) -> bool {
        profile.can_use_voie_du_mage.unwrap_or_else(|| {
            let fam = self.effective_family(profile, chosen_family);
            self.family_rules(fam).can_use_voie_du_mage
        })
    }
    /// Retourne l'identifiant du peuple par défaut (`humain` si présent, sinon le premier du compendium).
    pub fn default_people_id(&self) -> Option<&str> {
        if self.peoples.contains_key("humain") {
            Some("humain")
        } else {
            self.peoples_order.first().map(String::as_str)
        }
    }

    /// Retourne l'identifiant du premier profil du compendium.
    pub fn default_profile_id(&self) -> Option<&str> {
        self.profiles_order.first().map(String::as_str)
    }

    /// Recherche une divinité par son identifiant, son nom ou sa voie de domaine (insensible à la casse).
    pub fn find_deity(&self, query: &str) -> Option<&DeityStatic> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return None;
        }
        if let Some(d) = self.deities.get(trimmed) {
            return Some(d);
        }
        let lower = trimmed.to_lowercase();
        if let Some(d) = self.deities.get(&lower) {
            return Some(d);
        }
        self.deity_aliases
            .get(&lower)
            .and_then(|id| self.deities.get(id))
    }

    /// Résout le rang de la capacité divine d'une divinité (custom ou depuis sa voie source).
    pub fn resolve_divine_ability_rank<'a>(
        &'a self,
        deity: &'a DeityStatic,
    ) -> Option<&'a ActionRankStatic> {
        if let Some(ref custom) = deity.divine_ability.custom_rank {
            return Some(custom);
        }
        let source_path_id = deity.divine_ability.source_path_id.as_deref()?;
        self.paths
            .get(source_path_id)?
            .ranks
            .iter()
            .find(|r| r.rank == deity.divine_ability.rank)
    }

    /// Retourne la voie source de la capacité divine d'une divinité (si non custom).
    pub fn resolve_divine_ability_source_path(&self, deity: &DeityStatic) -> Option<&PathStatic> {
        let source_path_id = deity.divine_ability.source_path_id.as_deref()?;
        self.paths.get(source_path_id)
    }

    /// Construit le manifeste déterministe associant chaque identifiant d'entité à son livre source.
    pub fn build_book_manifest(&self) -> BookManifest {
        let mut peoples = BTreeMap::new();
        for (id, item) in &self.peoples {
            peoples.insert(id.clone(), item.source.clone().unwrap_or_default());
        }
        let mut profiles = BTreeMap::new();
        for (id, item) in &self.profiles {
            profiles.insert(id.clone(), item.source.clone().unwrap_or_default());
        }
        let mut paths = BTreeMap::new();
        for (id, item) in &self.paths {
            paths.insert(id.clone(), item.source.clone().unwrap_or_default());
        }
        let mut deities = BTreeMap::new();
        let mut deity_aliases = BTreeMap::new();
        for id in &self.deities_order {
            if let Some(item) = self.deities.get(id) {
                deities.insert(id.clone(), item.source.clone());
                deity_aliases
                    .entry(item.id.to_lowercase())
                    .or_insert_with(|| item.source.clone());
                deity_aliases
                    .entry(item.name.to_lowercase())
                    .or_insert_with(|| item.source.clone());
                if let Some(ref dp) = item.domain_path_id {
                    deity_aliases
                        .entry(dp.to_lowercase())
                        .or_insert_with(|| item.source.clone());
                }
            }
        }
        let mut armors = BTreeMap::new();
        for (id, item) in &self.armors {
            armors.insert(id.clone(), item.source.clone().unwrap_or_default());
        }
        let mut weapons = BTreeMap::new();
        for (id, item) in &self.weapons {
            weapons.insert(id.clone(), item.source.clone().unwrap_or_default());
        }
        BookManifest {
            books: crate::books::CONTENT_BOOKS
                .iter()
                .map(|b| b.id.to_string())
                .collect(),
            peoples,
            profiles,
            paths,
            deities,
            deity_aliases,
            armors,
            weapons,
        }
    }

    /// Charge uniquement le pack de base (`src/data/base/**`) et le manifeste léger d'IDs.
    pub fn load_embedded_base() -> Result<Self, RuleError> {
        let mut peoples_vec = Vec::new();
        parse_opt_sourced_slice(
            include_str!("../../../src/data/base/peoples.json"),
            "base",
            "base/peoples.json",
            "peuple",
            &mut peoples_vec,
            |p: &mut PeopleStatic| (&p.id, &mut p.source),
        )?;

        let mut profiles_vec = Vec::new();
        parse_opt_sourced_slice(
            include_str!("../../../src/data/base/profiles.json"),
            "base",
            "base/profiles.json",
            "profil",
            &mut profiles_vec,
            |p: &mut ProfileStatic| (&p.id, &mut p.source),
        )?;

        let equipment = load_embedded_equipment()?;

        let mut paths_vec = Vec::new();
        load_embedded_base_paths(&mut paths_vec)?;

        let tables: TablesStatic = serde_json::from_str(include_str!(
            "../../../src/data/base/tables.json"
        ))
        .map_err(|e| RuleError::DatabaseLoad(format!("Erreur parsing base/tables.json : {e}")))?;

        let mut deities_vec = Vec::new();
        parse_deities_slice(
            include_str!("../../../src/data/base/deities.json"),
            "base",
            "base/deities.json",
            &mut deities_vec,
        )?;

        let book_manifest: BookManifest = serde_json::from_str(include_str!(
            "../../../src/data/book-manifest.json"
        ))
        .map_err(|e| RuleError::DatabaseLoad(format!("Erreur parsing book-manifest.json : {e}")))?;

        let peoples_order = peoples_vec.iter().map(|p| p.id.clone()).collect();
        let profiles_order = profiles_vec.iter().map(|p| p.id.clone()).collect();
        let armors_order = equipment.armors.iter().map(|a| a.id.clone()).collect();
        let weapons_order = equipment.weapons.iter().map(|w| w.id.clone()).collect();
        let paths_order = paths_vec.iter().map(|p| p.id.clone()).collect();
        let deities_order = deities_vec.iter().map(|d| d.id.clone()).collect();
        let armor_hierarchy = if equipment.armor_hierarchy.is_empty() {
            vec![
                "tissus",
                "cuir-simple",
                "cuir-renforce",
                "chemise-mailles",
                "cotte-mailles",
                "plaques",
                "plaque-complete",
            ]
            .into_iter()
            .map(ToString::to_string)
            .collect()
        } else {
            equipment.armor_hierarchy
        };

        let (armor_rank, deity_aliases, deity_domain_paths, path_owner_profile) =
            build_compendium_indexes(&armor_hierarchy, &deities_vec, &paths_vec, &profiles_vec);
        let family_rules = build_family_rules_table(tables.profile_families)?;

        let peoples = collect_unique(peoples_vec, |p| &p.id, "peuple")?;
        let profiles = collect_unique(profiles_vec, |p| &p.id, "profil")?;
        let armors = collect_unique(equipment.armors, |a| &a.id, "armure")?;
        let weapons = collect_unique(equipment.weapons, |w| &w.id, "arme")?;
        let paths = collect_unique(paths_vec, |p| &p.id, "voie")?;
        let deities = collect_unique(deities_vec, |d| &d.id, "divinité")?;

        let mut loaded_books = HashSet::new();
        loaded_books.insert("base".to_string());

        Ok(Self {
            peoples,
            profiles,
            armors,
            weapons,
            paths,
            deities,
            peoples_order,
            profiles_order,
            armors_order,
            weapons_order,
            paths_order,
            deities_order,
            armor_hierarchy,
            armor_rank,
            deity_aliases,
            deity_domain_paths,
            path_owner_profile,
            starting_adventurer_kit: equipment.starting_adventurer_kit,
            characteristic_arrays: tables.characteristic_arrays,
            family_rules,
            loaded_books,
            book_manifest,
        })
    }

    /// Fusionne dynamiquement un pack d'extension dans la base (idempotent si déjà chargé).
    pub fn merge_pack(&mut self, book: &str, pack: BookPackPayload) -> Result<(), RuleError> {
        if self.loaded_books.contains(book) {
            return Ok(());
        }
        merge_opt_sourced_into(
            pack.peoples,
            book,
            "peuple",
            &mut self.peoples,
            &mut self.peoples_order,
            |p| (&p.id, &mut p.source),
        )?;
        let had_new_profiles = !pack.profiles.is_empty();
        merge_opt_sourced_into(
            pack.profiles,
            book,
            "profil",
            &mut self.profiles,
            &mut self.profiles_order,
            |p| (&p.id, &mut p.source),
        )?;
        merge_opt_sourced_into(
            pack.armors,
            book,
            "armure",
            &mut self.armors,
            &mut self.armors_order,
            |a| (&a.id, &mut a.source),
        )?;
        merge_opt_sourced_into(
            pack.weapons,
            book,
            "arme",
            &mut self.weapons,
            &mut self.weapons_order,
            |w| (&w.id, &mut w.source),
        )?;
        for mut path in pack.paths {
            let id = path.id.clone();
            validate_and_stamp_opt_source(&mut path.source, book, "voie", &id)?;
            if self.paths.contains_key(&id) {
                return Err(RuleError::DatabaseLoad(format!(
                    "Identifiant dupliqué pour voie : \"{id}\""
                )));
            }
            if path.path_type == Some(PathType::Domain) {
                if let Some(ref deity_name) = path.deity {
                    self.deity_domain_paths
                        .entry(deity_name.to_lowercase())
                        .or_insert_with(|| id.clone());
                }
            }
            self.paths_order.push(id.clone());
            self.paths.insert(id, path);
        }
        for mut deity in pack.deities {
            let id = deity.id.clone();
            validate_and_stamp_source(&mut deity.source, book, "divinité", &id)?;
            if self.deities.contains_key(&id) {
                return Err(RuleError::DatabaseLoad(format!(
                    "Identifiant dupliqué pour divinité : \"{id}\""
                )));
            }
            register_deity_aliases(&mut self.deity_aliases, &deity);
            self.deities_order.push(id.clone());
            self.deities.insert(id, deity);
        }
        if had_new_profiles {
            self.path_owner_profile =
                rebuild_path_owner_profile(&self.profiles_order, &self.profiles);
        }
        self.loaded_books.insert(book.to_string());
        Ok(())
    }

    /// Charge les données statiques complètes embarquées par packs (`base`, `compagnon`, `atlas`, `couronne`).
    #[cfg(feature = "embed-extensions")]
    pub fn load_embedded() -> Result<Self, RuleError> {
        let mut db = Self::load_embedded_base()?;
        db.merge_pack("compagnon", load_embedded_compagnon_pack()?)?;
        db.merge_pack("atlas", load_embedded_atlas_pack()?)?;
        db.merge_pack("couronne", load_embedded_couronne_pack()?)?;
        Ok(db)
    }
}

type CompendiumIndexes = (
    HashMap<String, usize>,
    HashMap<String, String>,
    HashMap<String, String>,
    HashMap<String, String>,
);

fn build_compendium_indexes(
    armor_hierarchy: &[String],
    deities_vec: &[DeityStatic],
    paths_vec: &[PathStatic],
    profiles_vec: &[ProfileStatic],
) -> CompendiumIndexes {
    let mut armor_rank = HashMap::with_capacity(armor_hierarchy.len());
    for (idx, id) in armor_hierarchy.iter().enumerate() {
        armor_rank.entry(id.clone()).or_insert(idx);
    }

    let mut deity_aliases = HashMap::with_capacity(deities_vec.len() * 3);
    for d in deities_vec {
        deity_aliases
            .entry(d.id.to_lowercase())
            .or_insert_with(|| d.id.clone());
        deity_aliases
            .entry(d.name.to_lowercase())
            .or_insert_with(|| d.id.clone());
        if let Some(ref dp) = d.domain_path_id {
            deity_aliases
                .entry(dp.to_lowercase())
                .or_insert_with(|| d.id.clone());
        }
    }

    let mut deity_domain_paths = HashMap::new();
    for p in paths_vec {
        if p.path_type == Some(PathType::Domain) {
            if let Some(ref deity_name) = p.deity {
                deity_domain_paths
                    .entry(deity_name.to_lowercase())
                    .or_insert_with(|| p.id.clone());
            }
        }
    }

    let mut path_owner_profile = HashMap::new();
    for p in profiles_vec {
        for path_id in &p.paths {
            path_owner_profile
                .entry(path_id.clone())
                .or_insert_with(|| p.id.clone());
        }
    }
    for p in profiles_vec {
        for path_id in &p.optional_paths {
            path_owner_profile
                .entry(path_id.clone())
                .or_insert_with(|| p.id.clone());
        }
    }

    (
        armor_rank,
        deity_aliases,
        deity_domain_paths,
        path_owner_profile,
    )
}

fn build_family_rules_table(
    mut profile_families: HashMap<ProfileFamily, ProfileFamilyRulesStatic>,
) -> Result<FamilyRulesTable, RuleError> {
    let mut take_family = |fam: ProfileFamily, name: &str| {
        profile_families.remove(&fam).ok_or_else(|| {
            RuleError::DatabaseLoad(format!(
                "Famille manquante dans tables.json (profileFamilies) : {name}"
            ))
        })
    };
    Ok(FamilyRulesTable {
        aventuriers: take_family(ProfileFamily::Aventuriers, "Aventuriers")?,
        combattants: take_family(ProfileFamily::Combattants, "Combattants")?,
        mages: take_family(ProfileFamily::Mages, "Mages")?,
        mystiques: take_family(ProfileFamily::Mystiques, "Mystiques")?,
    })
}

/// Manifeste déterministe associant chaque identifiant d'entité à son livre source (`src/data/book-manifest.json`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BookManifest {
    pub books: Vec<String>,
    pub peoples: BTreeMap<String, String>,
    pub profiles: BTreeMap<String, String>,
    pub paths: BTreeMap<String, String>,
    pub deities: BTreeMap<String, String>,
    #[serde(default, rename = "deityAliases")]
    pub deity_aliases: BTreeMap<String, String>,
    pub armors: BTreeMap<String, String>,
    pub weapons: BTreeMap<String, String>,
}

/// Charge utile d'un pack d'extension injecté dynamiquement via `RulesDatabase::merge_pack`.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct BookPackPayload {
    pub peoples: Vec<PeopleStatic>,
    pub profiles: Vec<ProfileStatic>,
    pub paths: Vec<PathStatic>,
    pub deities: Vec<DeityStatic>,
    pub armors: Vec<ArmorStatic>,
    pub weapons: Vec<WeaponStatic>,
}

fn register_deity_aliases(aliases: &mut HashMap<String, String>, deity: &DeityStatic) {
    aliases
        .entry(deity.id.to_lowercase())
        .or_insert_with(|| deity.id.clone());
    aliases
        .entry(deity.name.to_lowercase())
        .or_insert_with(|| deity.id.clone());
    if let Some(ref dp) = deity.domain_path_id {
        aliases
            .entry(dp.to_lowercase())
            .or_insert_with(|| deity.id.clone());
    }
}

fn rebuild_path_owner_profile(
    profiles_order: &[String],
    profiles: &HashMap<String, ProfileStatic>,
) -> HashMap<String, String> {
    let mut owner = HashMap::new();
    for id in profiles_order {
        if let Some(p) = profiles.get(id) {
            for path_id in &p.paths {
                owner.entry(path_id.clone()).or_insert_with(|| p.id.clone());
            }
        }
    }
    for id in profiles_order {
        if let Some(p) = profiles.get(id) {
            for path_id in &p.optional_paths {
                owner.entry(path_id.clone()).or_insert_with(|| p.id.clone());
            }
        }
    }
    owner
}

fn merge_opt_sourced_into<T>(
    items: Vec<T>,
    book: &str,
    kind: &str,
    map: &mut HashMap<String, T>,
    order: &mut Vec<String>,
    mut extract: impl FnMut(&mut T) -> (&str, &mut Option<String>),
) -> Result<(), RuleError> {
    for mut item in items {
        let id_owned = {
            let (id, source) = extract(&mut item);
            let id_str = id.to_string();
            validate_and_stamp_opt_source(source, book, kind, &id_str)?;
            id_str
        };
        if map.contains_key(&id_owned) {
            return Err(RuleError::DatabaseLoad(format!(
                "Identifiant dupliqué pour {kind} : \"{id_owned}\""
            )));
        }
        order.push(id_owned.clone());
        map.insert(id_owned, item);
    }
    Ok(())
}

fn validate_and_stamp_opt_source(
    source: &mut Option<String>,
    book: &str,
    kind: &str,
    id: &str,
) -> Result<(), RuleError> {
    match source.as_deref() {
        Some(existing) if !existing.is_empty() && existing != book => {
            Err(RuleError::DatabaseLoad(format!(
                "Source incohérente pour {kind} \"{id}\" : \"{existing}\" (attendu \"{book}\")"
            )))
        }
        Some(existing) if !existing.is_empty() => Ok(()),
        _ => {
            *source = Some(book.to_string());
            Ok(())
        }
    }
}

fn validate_and_stamp_source(
    source: &mut String,
    book: &str,
    kind: &str,
    id: &str,
) -> Result<(), RuleError> {
    if !source.is_empty() && source != book {
        return Err(RuleError::DatabaseLoad(format!(
            "Source incohérente pour {kind} \"{id}\" : \"{source}\" (attendu \"{book}\")"
        )));
    }
    if source.is_empty() {
        *source = book.to_string();
    }
    Ok(())
}

fn collect_unique<T>(
    items: Vec<T>,
    id_fn: impl Fn(&T) -> &str,
    kind: &str,
) -> Result<HashMap<String, T>, RuleError> {
    let mut map = HashMap::with_capacity(items.len());
    for item in items {
        let id = id_fn(&item).to_string();
        if map.insert(id.clone(), item).is_some() {
            return Err(RuleError::DatabaseLoad(format!(
                "Identifiant dupliqué pour {kind} : \"{id}\""
            )));
        }
    }
    Ok(map)
}

fn parse_opt_sourced_slice<T: for<'de> Deserialize<'de>>(
    raw: &str,
    book: &str,
    label: &str,
    kind: &str,
    out: &mut Vec<T>,
    mut extract: impl FnMut(&mut T) -> (&str, &mut Option<String>),
) -> Result<(), RuleError> {
    let mut items: Vec<T> = serde_json::from_str(raw)
        .map_err(|e| RuleError::DatabaseLoad(format!("Erreur parsing {label} : {e}")))?;
    for item in &mut items {
        let (id, source) = extract(item);
        let id_owned = id.to_string();
        validate_and_stamp_opt_source(source, book, kind, &id_owned)?;
    }
    out.extend(items);
    Ok(())
}

fn load_embedded_equipment() -> Result<EquipmentStatic, RuleError> {
    let mut equipment: EquipmentStatic = serde_json::from_str(include_str!(
        "../../../src/data/base/equipment.json"
    ))
    .map_err(|e| RuleError::DatabaseLoad(format!("Erreur parsing base/equipment.json : {e}")))?;
    for armor in &mut equipment.armors {
        validate_and_stamp_opt_source(&mut armor.source, "base", "armure", &armor.id)?;
    }
    for weapon in &mut equipment.weapons {
        validate_and_stamp_opt_source(&mut weapon.source, "base", "arme", &weapon.id)?;
    }
    Ok(equipment)
}

fn load_embedded_base_paths(out: &mut Vec<PathStatic>) -> Result<(), RuleError> {
    let packs = [
        (
            "base/paths/racial.json",
            include_str!("../../../src/data/base/paths/racial.json"),
        ),
        (
            "base/paths/profile.json",
            include_str!("../../../src/data/base/paths/profile.json"),
        ),
        (
            "base/paths/prestige.json",
            include_str!("../../../src/data/base/paths/prestige.json"),
        ),
        (
            "base/paths/mage.json",
            include_str!("../../../src/data/base/paths/mage.json"),
        ),
    ];
    for (label, raw) in packs {
        parse_opt_sourced_slice(raw, "base", label, "voie", out, |p| (&p.id, &mut p.source))?;
    }
    Ok(())
}

fn parse_deities_slice(
    raw: &str,
    book: &str,
    label: &str,
    out: &mut Vec<DeityStatic>,
) -> Result<(), RuleError> {
    let mut items: Vec<DeityStatic> = serde_json::from_str(raw)
        .map_err(|e| RuleError::DatabaseLoad(format!("Erreur parsing {label} : {e}")))?;
    for item in &mut items {
        validate_and_stamp_source(&mut item.source, book, "divinité", &item.id)?;
    }
    out.extend(items);
    Ok(())
}

#[cfg(feature = "embed-extensions")]
fn load_embedded_compagnon_pack() -> Result<BookPackPayload, RuleError> {
    let mut peoples = Vec::new();
    parse_opt_sourced_slice(
        include_str!("../../../src/data/compagnon/peoples.json"),
        "compagnon",
        "compagnon/peoples.json",
        "peuple",
        &mut peoples,
        |p: &mut PeopleStatic| (&p.id, &mut p.source),
    )?;
    let mut profiles = Vec::new();
    parse_opt_sourced_slice(
        include_str!("../../../src/data/compagnon/profiles.json"),
        "compagnon",
        "compagnon/profiles.json",
        "profil",
        &mut profiles,
        |p: &mut ProfileStatic| (&p.id, &mut p.source),
    )?;
    let mut paths = Vec::new();
    for (label, raw) in [
        (
            "compagnon/paths/racial.json",
            include_str!("../../../src/data/compagnon/paths/racial.json"),
        ),
        (
            "compagnon/paths/profile.json",
            include_str!("../../../src/data/compagnon/paths/profile.json"),
        ),
        (
            "compagnon/paths/prestige.json",
            include_str!("../../../src/data/compagnon/paths/prestige.json"),
        ),
        (
            "compagnon/paths/domain.json",
            include_str!("../../../src/data/compagnon/paths/domain.json"),
        ),
    ] {
        parse_opt_sourced_slice(
            raw,
            "compagnon",
            label,
            "voie",
            &mut paths,
            |p: &mut PathStatic| (&p.id, &mut p.source),
        )?;
    }
    Ok(BookPackPayload {
        peoples,
        profiles,
        paths,
        ..Default::default()
    })
}

#[cfg(feature = "embed-extensions")]
fn load_embedded_atlas_pack() -> Result<BookPackPayload, RuleError> {
    let mut deities = Vec::new();
    parse_deities_slice(
        include_str!("../../../src/data/atlas/deities.json"),
        "atlas",
        "atlas/deities.json",
        &mut deities,
    )?;
    let mut paths = Vec::new();
    for (label, raw) in [
        (
            "atlas/paths/profile.json",
            include_str!("../../../src/data/atlas/paths/profile.json"),
        ),
        (
            "atlas/paths/historical_geo.json",
            include_str!("../../../src/data/atlas/paths/historical_geo.json"),
        ),
        (
            "atlas/paths/historical_pro.json",
            include_str!("../../../src/data/atlas/paths/historical_pro.json"),
        ),
    ] {
        parse_opt_sourced_slice(
            raw,
            "atlas",
            label,
            "voie",
            &mut paths,
            |p: &mut PathStatic| (&p.id, &mut p.source),
        )?;
    }
    Ok(BookPackPayload {
        paths,
        deities,
        ..Default::default()
    })
}

#[cfg(feature = "embed-extensions")]
fn load_embedded_couronne_pack() -> Result<BookPackPayload, RuleError> {
    let mut peoples = Vec::new();
    parse_opt_sourced_slice(
        include_str!("../../../src/data/couronne/peoples.json"),
        "couronne",
        "couronne/peoples.json",
        "peuple",
        &mut peoples,
        |p: &mut PeopleStatic| (&p.id, &mut p.source),
    )?;
    let mut paths = Vec::new();
    parse_opt_sourced_slice(
        include_str!("../../../src/data/couronne/paths/racial.json"),
        "couronne",
        "couronne/paths/racial.json",
        "voie",
        &mut paths,
        |p: &mut PathStatic| (&p.id, &mut p.source),
    )?;
    Ok(BookPackPayload {
        peoples,
        paths,
        ..Default::default()
    })
}
