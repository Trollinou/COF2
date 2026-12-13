import tablesData from '../../data/tables.json';
import type {
  CharacterSheet,
  PeopleData,
  ProfileData,
  ProfileFamily,
  StatCode,
} from '../../types/cof2';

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
  const isFem = (sex || '').toLowerCase().includes('f');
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

export function filterPeoplesList(
  peoples: PeopleData[],
  search: string,
): PeopleData[] {
  const trimmed = search.trim();
  if (!trimmed) return peoples;
  const q = trimmed.toLowerCase();
  return peoples.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q),
  );
}

export function filterProfilesList(
  profiles: ProfileData[],
  familyFilter: ProfileFamily | 'all',
  search: string,
): ProfileData[] {
  const trimmed = search.trim();
  const q = trimmed.toLowerCase();
  return profiles.filter((p) => {
    if (
      familyFilter !== 'all' &&
      !p.isFamilySelectable &&
      p.family !== familyFilter
    ) {
      return false;
    }
    if (trimmed) {
      return (
        p.name.toLowerCase().includes(q) || p.tagline.toLowerCase().includes(q)
      );
    }
    return true;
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
