import type {
  ActionRank,
  ArmorItem,
  DeityData,
  PathData,
  PeopleData,
  PriestDeity,
  ProfileData,
  ProfileFamily,
  ProfileFamilyRules,
  StatCode,
  WeaponItem,
} from "../types/cof2";

import deitiesData from "../data/deities.json";
import peoplesData from "../data/peoples.json";
import profilesData from "../data/profiles.json";
import pathsData from "../data/paths.json";
import equipmentData from "../data/equipment.json";
import tablesData from "../data/tables.json";

export { equipmentData, tablesData };

export const PEOPLES = peoplesData as PeopleData[];
export const PROFILES = profilesData as ProfileData[];
export const PATHS = pathsData as PathData[];
export const ARMORS = equipmentData.armors as ArmorItem[];
export const WEAPONS = equipmentData.weapons as WeaponItem[];
export const ADVENTURER_KIT = equipmentData.startingAdventurerKit;
export const PROFILE_FAMILIES = tablesData.profileFamilies as Record<
  ProfileFamily,
  ProfileFamilyRules
>;

// O(1) Precomputed Maps
export const PEOPLES_MAP = new Map<string, PeopleData>(
  PEOPLES.map((p) => [p.id, p]),
);
export const PROFILES_MAP = new Map<string, ProfileData>(
  PROFILES.map((p) => [p.id, p]),
);
export const PATHS_MAP = new Map<string, PathData>(PATHS.map((p) => [p.id, p]));
export const ARMORS_MAP = new Map<string, ArmorItem>(
  ARMORS.map((a) => [a.id, a]),
);
export const WEAPONS_MAP = new Map<string, WeaponItem>(
  WEAPONS.map((w) => [w.id, w]),
);

export function getPeopleById(id: string): PeopleData | undefined {
  return PEOPLES_MAP.get(id);
}

export function getProfileById(id: string): ProfileData | undefined {
  return PROFILES_MAP.get(id);
}

export function getPathById(id: string): PathData | undefined {
  return PATHS_MAP.get(id);
}


export function getArmorById(id: string): ArmorItem | undefined {
  return ARMORS_MAP.get(id);
}

export function getWeaponById(id: string): WeaponItem | undefined {
  return WEAPONS_MAP.get(id);
}

// ---------------------------------------------------------
// Priest Deities, Domain Paths & Specialist Divine Abilities
// ---------------------------------------------------------
export const DEITIES = deitiesData as DeityData[];

export const PRIEST_DEITIES: PriestDeity[] = DEITIES.filter(
  (d): d is DeityData & { domainPathId: string } => Boolean(d.domainPathId),
).map((d) => ({
  name: d.name,
  domainTitle: d.domainTitle,
  symbolDesc: d.symbolDesc,
  sacredWeapon: d.sacredWeapon,
  sacredWeaponIds: d.sacredWeaponIds,
  domainPathId: d.domainPathId,
}));

export const DEITIES_MAP = new Map<string, DeityData>(
  DEITIES.map((d) => [d.name.toLowerCase(), d]),
);

export const DOMAIN_PATHS_MAP = new Map<string, DeityData>(
  DEITIES.filter((d) => Boolean(d.domainPathId)).map((d) => [
    d.domainPathId as string,
    d,
  ]),
);

export function isDomainPath(pathId: string): boolean {
  const p = getPathById(pathId);
  return p?.type === "domain" && pathId.startsWith("voie-du-domaine-");
}

export function getDomainPaths(): PathData[] {
  return PATHS.filter((p) => p.type === "domain");
}

export function getDeityByDomainPathId(
  pathId: string,
): DeityData | undefined {
  return DOMAIN_PATHS_MAP.get(pathId);
}

export function getDeityByName(name: string): DeityData | undefined {
  return DEITIES_MAP.get(name.trim().toLowerCase());
}

export function getDomainPathForDeity(deityName: string): PathData | undefined {
  const deity = getDeityByName(deityName);
  if (!deity?.domainPathId) return undefined;
  return getPathById(deity.domainPathId);
}

export function getAvailableDeities(options: {
  isCompagnonPriestDomainsEnabled: boolean;
  isEvilDeitiesEnabled: boolean;
  currentDeityName?: string | null;
}): { protective: DeityData[]; evil: DeityData[] } {
  const currentLower = options.currentDeityName?.trim().toLowerCase() ?? "";
  const protective = DEITIES.filter((d) => d.alignmentGroup === "protective");
  const evil = DEITIES.filter(
    (d) =>
      d.alignmentGroup === "evil" &&
      (options.isEvilDeitiesEnabled ||
        (options.isCompagnonPriestDomainsEnabled && Boolean(d.domainPathId)) ||
        (currentLower.length > 0 && d.name.toLowerCase() === currentLower)),
  );
  return { protective, evil };
}

export interface ResolvedDivineAbility {
  rank: number;
  rankData: ActionRank;
  sourcePathName: string;
  isCustom: boolean;
}

export function resolveDeityDivineAbility(
  deity: DeityData,
): ResolvedDivineAbility | null {
  if (deity.divineAbility.customRank) {
    return {
      rank: deity.divineAbility.rank,
      rankData: deity.divineAbility.customRank,
      sourcePathName: `Spécial (${deity.name})`,
      isCustom: true,
    };
  }
  if (!deity.divineAbility.sourcePathId) return null;
  const sourcePath = getPathById(deity.divineAbility.sourcePathId);
  const rankData = sourcePath?.ranks.find(
    (r) => r.rank === deity.divineAbility.rank,
  );
  if (!sourcePath || !rankData) return null;
  return {
    rank: deity.divineAbility.rank,
    rankData,
    sourcePathName: sourcePath.name,
    isCustom: false,
  };
}

export interface SpecialistDivineAbilityInfo {
  deity: DeityData;
  rank: number;
  rankData: ActionRank;
  sourcePathName: string;
  isCustom: boolean;
  replacedPathId: string | null;
}

export function isPriestCharacter(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
}): boolean {
  return (
    char.profileId === "pretre" ||
    (Boolean(char.isHybrid) && char.secondaryProfileId === "pretre")
  );
}

export function getSpecialistDivineAbilityInfo(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  deity?: string | null;
  divineAbilityReplacedPathId?: string | null;
  selectedPathIds?: string[];
}): SpecialistDivineAbilityInfo | null {
  if (!isPriestCharacter(char) || !char.deity) return null;
  if ((char.selectedPathIds || []).some((id) => isDomainPath(id))) return null;
  const deity = getDeityByName(char.deity);
  if (!deity) return null;
  const resolved = resolveDeityDivineAbility(deity);
  if (!resolved) return null;
  return {
    deity,
    rank: resolved.rank,
    rankData: resolved.rankData,
    sourcePathName: resolved.sourcePathName,
    isCustom: resolved.isCustom,
    replacedPathId: char.divineAbilityReplacedPathId ?? null,
  };
}

export interface EffectivePathRank {
  rankData: ActionRank | undefined;
  isDivineAbility: boolean;
  divineDeityName?: string;
  divineSourcePathName?: string;
  replacedOriginalTitle?: string;
}

export function getEffectivePathRank(
  char: {
    profileId: string;
    isHybrid?: boolean | null;
    secondaryProfileId?: string | null;
    deity?: string | null;
    divineAbilityReplacedPathId?: string | null;
    selectedPathIds?: string[];
  },
  pathId: string,
  rankNumber: number,
): EffectivePathRank {
  const path = getPathById(pathId);
  const originalRank = path?.ranks.find((r) => r.rank === rankNumber);
  const divineInfo = getSpecialistDivineAbilityInfo(char);
  if (
    divineInfo &&
    divineInfo.replacedPathId === pathId &&
    divineInfo.rank === rankNumber
  ) {
    return {
      rankData: divineInfo.rankData,
      isDivineAbility: true,
      divineDeityName: divineInfo.deity.name,
      divineSourcePathName: divineInfo.sourcePathName,
      replacedOriginalTitle: originalRank?.title,
    };
  }
  return {
    rankData: originalRank,
    isDivineAbility: false,
  };
}


export const STAT_NAMES: Record<StatCode, string> = {
  FOR: "Force",
  AGI: "Agilité",
  CON: "Constitution",
  PER: "Perception",
  INT: "Intelligence",
  VOL: "Volonté",
  CHA: "Charisme",
};

export const ALL_STAT_CODES: StatCode[] = [
  "FOR",
  "AGI",
  "CON",
  "PER",
  "INT",
  "VOL",
  "CHA",
];

export function getRacialPathId(
  peopleId: string,
  chosenPathId?: string,
): string {
  if (chosenPathId) return chosenPathId;
  const people = getPeopleById(peopleId);
  if (people?.racialPathId) return people.racialPathId;
  if (people?.selectableRacialPaths && people.selectableRacialPaths.length > 0) {
    return people.selectableRacialPaths[0];
  }
  return peopleId === "humain" ? "voie-de-l-humain" : `voie-du-${peopleId}`;
}

export function isRacialReplacementPath(pathId: string): boolean {
  return isDomainPath(pathId) || pathId === "voie-du-mage";
}

export function getReplacedRacialPath(char: {
  peopleId: string;
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}) {
  const replacementPathId = char.selectedPathIds?.find((id) =>
    isRacialReplacementPath(id),
  );
  if (!replacementPathId) return null;

  const racialAcq = char.acquiredAbilities?.find((a) => {
    const p = getPathById(a.pathId);
    return p?.type === "racial" && a.rank === 1;
  });

  const racialPathId = racialAcq?.pathId || getRacialPathId(char.peopleId);
  const path = getPathById(racialPathId);
  if (!path || !path.ranks || path.ranks.length === 0) return null;

  return {
    path,
    rank1: path.ranks[0],
  };
}

export function getProfileAllPoolPathIds(profile?: ProfileData): string[] {
  if (!profile) return [];
  return Array.from(
    new Set([...profile.paths, ...(profile.optionalPaths || [])]),
  );
}

export function isPathInProfilePool(
  profile: ProfileData | undefined,
  pathId: string,
): boolean {
  if (!profile) return false;
  return (
    profile.paths.includes(pathId) ||
    Boolean(profile.optionalPaths?.includes(pathId))
  );
}

const MUTUALLY_EXCLUSIVE_PATHS: Record<string, string> = {
  'voie-des-soins': 'voie-de-la-corruption',
  'voie-de-la-corruption': 'voie-des-soins',
};

const CONFLICT_REASON_LABELS: Record<string, string> = {
  'voie-des-soins': 'Incompatible avec la Voie des soins',
  'voie-de-la-corruption': 'Incompatible avec la Voie de la corruption',
};

export function getConflictingPathId(pathId: string): string | null {
  return MUTUALLY_EXCLUSIVE_PATHS[pathId] ?? null;
}

export function getPathConflictReason(
  pathId: string,
  activePathIds: Iterable<string>,
): string | null {
  const conflictingId = getConflictingPathId(pathId);
  if (!conflictingId) return null;
  for (const id of activePathIds) {
    if (id === conflictingId) {
      return CONFLICT_REASON_LABELS[conflictingId] ?? 'Voie incompatible';
    }
  }
  return null;
}

export function getFamilyRules(family: ProfileFamily): ProfileFamilyRules {
  return PROFILE_FAMILIES[family];
}

export function getProfileEffectiveFamily(
  profile: ProfileData,
  chosenFamily?: ProfileFamily | null,
): ProfileFamily | null {
  if (profile.isFamilySelectable) {
    return chosenFamily ?? null;
  }
  return profile.family ?? chosenFamily ?? null;
}

export function getProfileHpPerLevel(
  profile: ProfileData,
  chosenFamily?: ProfileFamily | null,
): number {
  if (profile.hpPerLevel !== undefined) return profile.hpPerLevel;
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].hpPerLevel : 4;
}

export function getProfileHd(
  profile: ProfileData,
  chosenFamily?: ProfileFamily | null,
): string | null {
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].hd : null;
}

export function getProfileBonusPC(
  profile: ProfileData,
  chosenFamily?: ProfileFamily | null,
): number {
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].bonusPC : 0;
}

export function getProfileBonusDR(
  profile: ProfileData,
  chosenFamily?: ProfileFamily | null,
): number {
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].bonusDR : 0;
}

function profileHasMageBonus(
  profile: ProfileData | undefined,
  chosenFamily?: ProfileFamily | null,
): boolean {
  if (!profile) return false;
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].hasMageBonus : false;
}

function profileCanUseVoieDuMage(
  profile: ProfileData | undefined,
  chosenFamily?: ProfileFamily | null,
): boolean {
  if (!profile) return false;
  if (profile.canUseVoieDuMage !== undefined) {
    return profile.canUseVoieDuMage;
  }
  const eff = getProfileEffectiveFamily(profile, chosenFamily);
  return eff ? PROFILE_FAMILIES[eff].canUseVoieDuMage : false;
}

export function hasMageCreationBonus(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  profileFamily?: ProfileFamily | null;
}): boolean {
  const profile = getProfileById(char.profileId);
  const secondaryProfile =
    char.isHybrid && char.secondaryProfileId
      ? getProfileById(char.secondaryProfileId)
      : undefined;
  return (
    profileHasMageBonus(profile, char.profileFamily) ||
    profileHasMageBonus(secondaryProfile, char.profileFamily)
  );
}

export function canUseVoieDuMage(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  profileFamily?: ProfileFamily | null;
}): boolean {
  const profile = getProfileById(char.profileId);
  const secondaryProfile =
    char.isHybrid && char.secondaryProfileId
      ? getProfileById(char.secondaryProfileId)
      : undefined;
  return (
    profileCanUseVoieDuMage(profile, char.profileFamily) ||
    profileCanUseVoieDuMage(secondaryProfile, char.profileFamily)
  );
}

export function getMageCreationRank2Ability(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  profileFamily?: ProfileFamily | null;
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}): { pathId: string; rank: number } | null {
  if (!hasMageCreationBonus(char)) return null;
  const profile = getProfileById(char.profileId);
  const secondaryProfile =
    char.isHybrid && char.secondaryProfileId
      ? getProfileById(char.secondaryProfileId)
      : undefined;
  const allProfilePathIds = [
    ...getProfileAllPoolPathIds(profile),
    ...getProfileAllPoolPathIds(secondaryProfile),
  ];
  const eligiblePathIds = new Set(
    (char.selectedPathIds || []).filter(
      (id) =>
        allProfilePathIds.includes(id) ||
        (id === "voie-du-mage" && canUseVoieDuMage(char)),
    ),
  );
  return (
    (char.acquiredAbilities || []).find(
      (a) => a.rank === 2 && eligiblePathIds.has(a.pathId),
    ) || null
  );
}

function createEmptyStatRecord(): Record<StatCode, number> {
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

