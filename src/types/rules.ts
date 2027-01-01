import type {
  AcquiredAbility,
  ProfileFamily,
  StatCode,
  WeaponCategory,
  WeaponModifierRule,
} from "../bindings";

export type {
  AcquiredAbility,
  ProfileFamily,
  StatCode,
  WeaponCategory,
  WeaponModifierRule,
};

export type AbilityRef = AcquiredAbility;

export type BookSource = "base" | "compagnon" | "atlas" | "couronne";

export type PathSource = BookSource;

export type WeaponTag =
  | "legere"
  | "lancer"
  | "allonge"
  | "deux-mains"
  | "polyvalente"
  | "epee"
  | "sabre"
  | "hache"
  | "marteau"
  | "masse"
  | "lance"
  | "baton"
  | "arc"
  | "arbalete"
  | "poudre"
  | "fronde"
  | "mains-nues"
  | "escrime"
  | "duelliste"
  | "danseur"
  | "outil";

export type StatSubstitutionTarget =
  "attackContact" | "attackDistance" | "defense";
export type WeaponFilterCategory =
  | "bareHands"
  | "lightWeapons"
  | "oneHanded"
  | "sabres"
  | "duellisteWeapons"
  | "danseurWeapons"
  | "projectiles"
  | "any";

export interface StatSubstitutionRule {
  target: StatSubstitutionTarget;
  replacementStat: StatCode;
  baseStat: StatCode;
  weaponFilter?: WeaponFilterCategory;
  conditionNote?: string;
  sourceName?: string;
  fallbackDefenseBonus?: {
    flat: number;
    atRank?: Record<string, number>;
  };
}

export type BonusTarget =
  | "defense"
  | "hp"
  | "initiative"
  | "pc"
  | "dr"
  | "pm"
  | "damageReduction"
  | "atkContact"
  | "atkDistance"
  | "atkMagic"
  | "dmContact"
  | "dmDistance"
  | "dmMagic"
  | "critRange"
  | "scalingDieStep";

export interface ScalingBonusRule {
  target: BonusTarget;
  flat?: number;
  stat?: StatCode;
  perRank?: number;
  perLevel?: number;
  perProfileRank3?: number;
  perProfileRank4?: number;
  perProfileRank5?: number;
  atRank?: Record<string, number>;
  atLevel?: Record<string, number>;
  cap?: "rank" | number;
  condition?: "noArmor" | "noShield" | "lightArmor" | "heavyArmor";
  nonStackingGroup?: string;
  note?: string;
}

export interface ExternalAbilityGrantRule {
  allowedProfiles?: string[] | "any";
  allowedFamilies?: ProfileFamily[] | "All";
  maxRank: number;
  alternativeMaxRankNoArmor?: number;
  ignoreArmorPenalty?: boolean;
  maxFreeSpellArmorId?: string;
  count?: number;
  label?: string;
  defaultAbility?: AbilityRef;
  replacementAbilities?: AbilityRef[];
  /** False when a granted spell adds no PM (default: true). */
  grantsMana?: boolean;
}

export interface RankChoiceOption {
  id: string;
  label: string;
  modifiers?: RankModifiers;
}

export interface DynamicEffectRule {
  label: string;
  valuePrefix?: string;
  unit: string;
  suffix?: string;
  base?: number;
  atRank?: Record<string, number>;
  perRank?: number;
  perLevel?: number;
  perProfileRank3?: number;
  perProfileRank4?: number;
  perProfileRank5?: number;
  excludeSelfPath?: boolean;
  extraCountedPaths?: string[];
  stat?: StatCode;
  maxValue?: number;
  maxStat?: StatCode;
  dicePrefix?: string;
  bonusStat?: StatCode;
  bonusLevel?: boolean;
  durationStat?: StatCode;
  durationUnit?: string;
  hideIfZero?: boolean;
}

export interface RankModifiers {
  // Permanent characteristic bonuses (+1 FOR, etc.).
  stats?: Partial<Record<StatCode, number>>;

  // Declarative scaling & conditional bonuses (DEF, HP, Init, PC, DR, PM, RD, Attacks, Damage, Crit).
  bonuses?: ScalingBonusRule[];

  // Dynamic effect badges calculated by Rust (spells, temporary buffs, narrative counters).
  dynamicEffects?: DynamicEffectRule[];

  // Stat substitutions (e.g. AGI instead of FOR for contact attack, CON instead of AGI for DEF).
  statSubstitutions?: StatSubstitutionRule[];

  // Weapon-specific bonuses & proficiencies (e.g. Nain axes/hammers, Elfe sylvain bows, Gnome crossbows/powder).
  weaponModifiers?: WeaponModifierRule[];

  // Stat replacements for derived resources (PC & PM).
  luckStatReplacement?: StatCode;
  manaStatReplacement?: StatCode;

  // Grants an external ability from another profile (e.g. Touche-à-tout, Talent pour la magie).
  grantExternalAbility?: ExternalAbilityGrantRule;

  // Player choice options (e.g. +1 INT or +1 CHA).
  choiceOptions?: RankChoiceOption[];

  // Situational notes / tactical reminders.
  situationalNotes?: string[];
}
