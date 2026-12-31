import type {
  ProfileData,
  ProfileFamily,
  ProfileFamilyRules,
} from "../../types/cof2";
import {
  PROFILE_FAMILIES,
  getPathById,
  getPeopleById,
  getProfileById,
  isDomainPath,
} from "./data";

export function getRacialPathId(
  peopleId: string,
  chosenPathId?: string,
): string {
  if (chosenPathId) return chosenPathId;
  const people = getPeopleById(peopleId);
  if (people?.racialPathId) return people.racialPathId;
  if (
    people?.selectableRacialPaths &&
    people.selectableRacialPaths.length > 0
  ) {
    return people.selectableRacialPaths[0];
  }
  return peopleId === "humain" ? "voie-de-l-humain" : `voie-du-${peopleId}`;
}

export function isRacialReplacementPath(pathId: string): boolean {
  return isDomainPath(pathId) || getPathById(pathId)?.type === "mage";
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
  if (!path?.ranks || path.ranks.length === 0) return null;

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
  "voie-des-soins": "voie-de-la-corruption",
  "voie-de-la-corruption": "voie-des-soins",
};

const CONFLICT_REASON_LABELS: Record<string, string> = {
  "voie-des-soins": "Incompatible avec la Voie des soins",
  "voie-de-la-corruption": "Incompatible avec la Voie de la corruption",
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
      return CONFLICT_REASON_LABELS[conflictingId] ?? "Voie incompatible";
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
  const allProfilePathIds = new Set<string>([
    ...getProfileAllPoolPathIds(profile),
    ...getProfileAllPoolPathIds(secondaryProfile),
  ]);
  const allowVoieDuMage = canUseVoieDuMage(char);
  const eligiblePathIds = new Set(
    (char.selectedPathIds || []).filter(
      (id) =>
        allProfilePathIds.has(id) || (id === "voie-du-mage" && allowVoieDuMage),
    ),
  );
  return (
    (char.acquiredAbilities || []).find(
      (a) => a.rank === 2 && eligiblePathIds.has(a.pathId),
    ) || null
  );
}
