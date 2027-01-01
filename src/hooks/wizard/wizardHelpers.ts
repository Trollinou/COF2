import tablesData from "../../data/base/tables.json";
import type {
  CharacterSheet,
  PeopleData,
  ProfileData,
  ProfileFamily,
  StatCode,
} from "../../types/cof2";

export function createZeroStats(): Record<StatCode, number> {
  return {
    FOR: 0,
    AGI: 0,
    CON: 0,
    PER: 0,
    INT: 0,
    VOL: 0,
    CHA: 0,
  };
}

export function sameStringArray(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function sameAcquiredAbilities(
  a: ReadonlyArray<{ pathId: string; rank: number }>,
  b: ReadonlyArray<{ pathId: string; rank: number }>,
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].pathId !== b[i].pathId || a[i].rank !== b[i].rank) return false;
  }
  return true;
}

export function pickRandomPeopleName(
  people: PeopleData | undefined,
  sex?: string,
): string | null {
  if (!people?.names) return null;
  const isFem = (sex || "").toLowerCase().includes("f");
  const pool =
    isFem && people.names.feminine.length > 0
      ? people.names.feminine
      : people.names.masculine;
  if (!pool || pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function rollRandomIdeal(): string | null {
  const roll = Math.floor(Math.random() * 20) + 1;
  return tablesData.idealsAndFlaws.find((i) => i.roll === roll)?.ideal ?? null;
}

export function rollRandomFlaw(): string | null {
  const roll = Math.floor(Math.random() * 20) + 1;
  return tablesData.idealsAndFlaws.find((i) => i.roll === roll)?.flaw ?? null;
}

export function rollStartingPursePa(): number {
  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  return d1 + d2;
}

export type PeopleStatFilterMode = "bonus" | "malus";
export type PeopleStatFilters = Partial<Record<StatCode, PeopleStatFilterMode>>;

const STAT_CODE_BY_LOWER: Readonly<Record<string, StatCode>> = {
  for: "FOR",
  agi: "AGI",
  con: "CON",
  per: "PER",
  int: "INT",
  vol: "VOL",
  cha: "CHA",
};

function matchesModifierSign(
  value: number,
  mode?: PeopleStatFilterMode,
): boolean {
  if (!mode) return value !== 0;
  return mode === "bonus" ? value > 0 : value < 0;
}

export function peopleHasStatModifier(
  people: PeopleData,
  stat: StatCode,
  mode?: PeopleStatFilterMode,
): boolean {
  const fixedVal = people.stats?.[stat];
  if (typeof fixedVal === "number" && matchesModifierSign(fixedVal, mode)) {
    return true;
  }

  for (const choice of people.statChoices ?? []) {
    if (
      choice.options.includes(stat) &&
      matchesModifierSign(choice.value, mode)
    ) {
      return true;
    }
  }

  return false;
}

function peopleHasAnyLowestChoice(
  people: PeopleData,
  mode: PeopleStatFilterMode,
): boolean {
  return (people.statChoices ?? []).some(
    (choice) =>
      choice.options.includes("ANY_LOWEST") &&
      matchesModifierSign(choice.value, mode),
  );
}

const SIGNED_STAT_TOKEN_RE = /^([+-])(for|agi|con|per|int|vol|cha)$/i;
const SIGNED_CHOIX_TOKEN_RE = /^([+-])choix$/i;

export function filterPeoplesList(
  peoples: PeopleData[],
  search: string,
  statFilters: PeopleStatFilters = {},
): PeopleData[] {
  const activeChipFilters: Array<{
    stat: StatCode;
    mode: PeopleStatFilterMode;
  }> = [];
  for (const [key, mode] of Object.entries(statFilters)) {
    const stat = STAT_CODE_BY_LOWER[key.toLowerCase()];
    if (stat && mode) {
      activeChipFilters.push({ stat, mode });
    }
  }

  const normalized = search.trim().replace(/\u2212/g, "-");
  const signedStatPredicates: Array<{
    stat: StatCode;
    mode: PeopleStatFilterMode;
  }> = [...activeChipFilters];
  const anyLowestPredicates: PeopleStatFilterMode[] = [];
  const textTokens: string[] = [];

  if (normalized) {
    for (const token of normalized.split(/\s+/)) {
      const statMatch = SIGNED_STAT_TOKEN_RE.exec(token);
      if (statMatch) {
        const mode: PeopleStatFilterMode =
          statMatch[1] === "+" ? "bonus" : "malus";
        const stat = STAT_CODE_BY_LOWER[statMatch[2].toLowerCase()];
        if (stat) {
          signedStatPredicates.push({ stat, mode });
          continue;
        }
      }
      const choixMatch = SIGNED_CHOIX_TOKEN_RE.exec(token);
      if (choixMatch) {
        anyLowestPredicates.push(choixMatch[1] === "+" ? "bonus" : "malus");
        continue;
      }
      textTokens.push(token.toLowerCase());
    }
  }

  if (
    signedStatPredicates.length === 0 &&
    anyLowestPredicates.length === 0 &&
    textTokens.length === 0
  ) {
    return peoples;
  }

  const remainingText = textTokens.join(" ");
  const singleStatCode =
    textTokens.length === 1 ? STAT_CODE_BY_LOWER[remainingText] : undefined;
  const allTextTokensAreStats =
    textTokens.length > 1 &&
    textTokens.every((token) => STAT_CODE_BY_LOWER[token] !== undefined);

  return peoples.filter((p) => {
    for (const pred of signedStatPredicates) {
      if (!peopleHasStatModifier(p, pred.stat, pred.mode)) {
        return false;
      }
    }
    for (const mode of anyLowestPredicates) {
      if (!peopleHasAnyLowestChoice(p, mode)) {
        return false;
      }
    }
    if (!remainingText) {
      return true;
    }
    if (singleStatCode) {
      return (
        peopleHasStatModifier(p, singleStatCode) ||
        p.name.toLowerCase().includes(remainingText)
      );
    }
    if (allTextTokensAreStats) {
      return textTokens.every((token) =>
        peopleHasStatModifier(p, STAT_CODE_BY_LOWER[token]),
      );
    }
    return (
      p.name.toLowerCase().includes(remainingText) ||
      p.description.toLowerCase().includes(remainingText)
    );
  });
}

export function filterProfilesList(
  profiles: ProfileData[],
  familyFilter: ProfileFamily | "all",
  search: string,
  statFilters: readonly StatCode[] = [],
): ProfileData[] {
  const normalized = search.trim();
  const signedStatRequirements: StatCode[] = [...statFilters];
  const textTokens: string[] = [];

  if (normalized) {
    for (const token of normalized.split(/\s+/)) {
      const match = /^\+(for|agi|con|per|int|vol|cha)$/i.exec(token);
      if (match) {
        const stat = STAT_CODE_BY_LOWER[match[1].toLowerCase()];
        if (stat) {
          signedStatRequirements.push(stat);
          continue;
        }
      }
      textTokens.push(token.toLowerCase());
    }
  }

  const remainingText = textTokens.join(" ");
  const singleStatCode =
    textTokens.length === 1 ? STAT_CODE_BY_LOWER[remainingText] : undefined;
  const allTextTokensAreStats =
    textTokens.length > 1 &&
    textTokens.every((token) => STAT_CODE_BY_LOWER[token] !== undefined);

  return profiles.filter((p) => {
    if (
      familyFilter !== "all" &&
      !p.isFamilySelectable &&
      p.family !== familyFilter
    ) {
      return false;
    }
    if (
      !signedStatRequirements.every((stat) => p.primaryStats.includes(stat))
    ) {
      return false;
    }
    if (!remainingText) {
      return true;
    }
    if (singleStatCode) {
      return (
        p.primaryStats.includes(singleStatCode) ||
        p.name.toLowerCase().includes(remainingText)
      );
    }
    if (allTextTokensAreStats) {
      return textTokens.every((token) =>
        p.primaryStats.includes(STAT_CODE_BY_LOWER[token]),
      );
    }
    return (
      p.name.toLowerCase().includes(remainingText) ||
      p.tagline.toLowerCase().includes(remainingText)
    );
  });
}

export function buildWizardValidationKey(
  character: CharacterSheet,
  currentStep: number,
): string {
  return JSON.stringify({
    currentStep,
    creationCompleted: character.creationCompleted ?? null,
    level: character.level,
    peopleId: character.peopleId,
    profileId: character.profileId,
    profileFamily: character.profileFamily ?? null,
    isHybrid: Boolean(character.isHybrid),
    secondaryProfileId: character.secondaryProfileId ?? null,
    baseStats: character.baseStats,
    statArrayPreset: character.statArrayPreset ?? null,
    racialStatChoices: character.racialStatChoices,
    selectedPathIds: character.selectedPathIds,
    acquiredAbilities: character.acquiredAbilities,
    pathRankChoices: character.pathRankChoices,
    externalAbilityChoices: character.externalAbilityChoices,
    humanDiversity: character.humanDiversity ?? null,
    deity: character.deity ?? null,
    divineAbilityReplacedPathId: character.divineAbilityReplacedPathId ?? null,
    useHistoricalPaths: Boolean(character.useHistoricalPaths),
    expertProfession: character.expertProfession ?? null,
    expertSpecialTalent: character.expertSpecialTalent ?? null,
    startingAgeCategory: character.startingAgeCategory ?? null,
    veryYoungBonus: character.veryYoungBonus ?? null,
    equippedArmorId: character.equippedArmorId ?? null,
    equippedShieldId: character.equippedShieldId ?? null,
    weapons: character.weapons,
    name: character.name,
    playerName: character.playerName,
    sex: character.sex,
    age: character.age,
    height: character.height,
    weight: character.weight,
    languages: character.languages,
    secondaryTalents: character.secondaryTalents,
  });
}
