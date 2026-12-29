import type { LevelUpHpGainResult } from "../../bindings";
import {
  getPathById,
  getPathConflictReason,
  getProfileAllPoolPathIds,
  isRacialReplacementPath,
  type SpecialistDivineAbilityInfo,
} from "../../engine/compendium";
import type {
  AbilityRef,
  CharacterSheet,
  LevelProgressionStep,
  PathData,
  ProfileData,
} from "../../types/cof2";
import {
  getPathRankLevelRequirement,
  getPathRankPointCost,
} from "../../utils/uiConstants";

export interface AbilityToggleResult {
  error?: string;
  nextAcquired?: Array<{ pathId: string; rank: number }>;
  nextPointsToSpend?: number;
  nextDivineReplacedPathId?: string | null;
}

export function computeAbilityToggle(params: {
  pathId: string;
  rank: number;
  acquired: Array<{ pathId: string; rank: number }>;
  priorAbilityKeys: Set<string>;
  draftActivePathIds: Set<string>;
  newLevel: number;
  pointsToSpend: number;
  specialistInfo: SpecialistDivineAbilityInfo | null;
  characterDivineReplacedPathId?: string | null;
  draftDivineReplacedPathId: string | null;
}): AbilityToggleResult {
  const {
    pathId,
    rank,
    acquired,
    priorAbilityKeys,
    draftActivePathIds,
    newLevel,
    pointsToSpend,
    specialistInfo,
    characterDivineReplacedPathId,
    draftDivineReplacedPathId,
  } = params;

  if (priorAbilityKeys.has(`${pathId}:${rank}`)) {
    return {};
  }

  const isNewlyAcquired = acquired.some(
    (a) => a.pathId === pathId && a.rank === rank,
  );
  const pathData = getPathById(pathId);
  const isPrestige = pathData?.type === "prestige";
  const minRank = isPrestige ? pathData?.ranks[0]?.rank || 4 : 1;
  const reqLevel = getPathRankLevelRequirement(pathId, rank);
  const cost = getPathRankPointCost(pathId, rank);

  if (isNewlyAcquired) {
    const toRemove = acquired.filter(
      (a) => a.pathId === pathId && a.rank >= rank,
    );
    let refundedPoints = 0;
    for (const a of toRemove) {
      refundedPoints += getPathRankPointCost(a.pathId, a.rank);
    }
    const nextDivine =
      specialistInfo &&
      !characterDivineReplacedPathId &&
      draftDivineReplacedPathId === pathId &&
      rank <= specialistInfo.rank
        ? null
        : draftDivineReplacedPathId;

    return {
      nextAcquired: acquired.filter(
        (a) => !(a.pathId === pathId && a.rank >= rank),
      ),
      nextPointsToSpend: pointsToSpend + refundedPoints,
      nextDivineReplacedPathId: nextDivine,
    };
  }

  const conflictReason = !draftActivePathIds.has(pathId)
    ? getPathConflictReason(pathId, draftActivePathIds)
    : null;
  if (conflictReason) {
    return { error: conflictReason };
  }

  const isNewNonRacial =
    !acquired.some((a) => a.pathId === pathId) &&
    pathData?.type !== "racial" &&
    !isRacialReplacementPath(pathId);
  if (isNewNonRacial) {
    const activeNonRacial = new Set(
      acquired
        .map((a) => a.pathId)
        .filter((pid) => {
          const p = getPathById(pid);
          return p && p.type !== "racial" && !isRacialReplacementPath(pid);
        }),
    );
    if (activeNonRacial.size >= 6) {
      return {
        error:
          "Plafond atteint : un personnage ne peut jamais posséder plus de 6 voies au total, plus la voie de peuple (Règles COF2, p. 622).",
      };
    }
  }

  if (newLevel < reqLevel) {
    return { error: `Le rang ${rank} requiert le niveau ${reqLevel} !` };
  }
  if (
    rank > minRank &&
    !acquired.some((a) => a.pathId === pathId && a.rank === rank - 1)
  ) {
    return {
      error: `Vous devez d'abord posséder le rang ${rank - 1} de cette voie !`,
    };
  }
  if (pointsToSpend < cost) {
    return {
      error: `Pas assez de points de capacité ! Ce rang coûte ${cost} point(s).`,
    };
  }

  const nextDivine =
    specialistInfo &&
    !draftDivineReplacedPathId &&
    pathData?.type === "profile" &&
    rank === specialistInfo.rank
      ? pathId
      : draftDivineReplacedPathId;

  return {
    nextAcquired: [...acquired, { pathId, rank }],
    nextPointsToSpend: pointsToSpend - cost,
    nextDivineReplacedPathId: nextDivine,
  };
}

export function buildLevelUpConfirmPayload(params: {
  character: CharacterSheet;
  profile: ProfileData;
  newLevel: number;
  acquired: Array<{ pathId: string; rank: number }>;
  newlyAcquired: Array<{ pathId: string; rank: number }>;
  modalPathIds: string[];
  prestigePathId: string | undefined;
  draftPathRankChoices: Partial<Record<string, string>>;
  draftExternalChoices: Partial<Record<string, AbilityRef>>;
  draftDivineReplacedPathId: string | null;
  languagesLearned: string[];
  talentsLearned: string[];
  levelUpHpResult: LevelUpHpGainResult;
}): { baseCharForRust: CharacterSheet; step: LevelProgressionStep } {
  const {
    character,
    profile,
    newLevel,
    acquired,
    newlyAcquired,
    modalPathIds,
    prestigePathId,
    draftPathRankChoices,
    draftExternalChoices,
    draftDivineReplacedPathId,
    languagesLearned,
    talentsLearned,
    levelUpHpResult,
  } = params;

  const nextSelectedPathIds = Array.from(
    new Set([
      ...character.selectedPathIds,
      ...modalPathIds.filter((pid) => acquired.some((a) => a.pathId === pid)),
      ...(prestigePathId ? [prestigePathId] : []),
    ]),
  );

  const hasHybridAbility = acquired.some((a) => {
    const pth = getPathById(a.pathId);
    return (
      pth &&
      pth.type === "profile" &&
      !profile.paths.includes(a.pathId) &&
      !(profile.optionalPaths || []).includes(a.pathId)
    );
  });

  const newlyAssignedDivinePathId =
    !character.divineAbilityReplacedPathId && draftDivineReplacedPathId
      ? draftDivineReplacedPathId
      : null;

  const newPathRankChoices: Partial<Record<string, string>> = {};
  for (const [k, v] of Object.entries(draftPathRankChoices)) {
    if (!v) continue;
    if (character.pathRankChoices?.[k] !== v) {
      newPathRankChoices[k] = v;
    }
  }

  const newExternalChoices: Partial<Record<string, AbilityRef>> = {};
  for (const [k, v] of Object.entries(draftExternalChoices)) {
    if (!v) continue;
    const old = character.externalAbilityChoices?.[k];
    if (!old || old.pathId !== v.pathId || old.rank !== v.rank) {
      newExternalChoices[k] = v;
    }
  }

  const nowIso = new Date().toISOString();
  const step: LevelProgressionStep = {
    level: newLevel,
    hpGain: levelUpHpResult.baseHp,
    abilitiesLearned: newlyAcquired,
    selectedPathIds: nextSelectedPathIds,
    pathRankChoices: newPathRankChoices,
    languagesLearned,
    secondaryTalentsLearned: talentsLearned,
    divineAbilityReplacedPathId: newlyAssignedDivinePathId,
    externalAbilityChoices: newExternalChoices,
    previousHalfHpPending: Boolean(character.halfHpPending),
    timestamp: nowIso,
  };

  const baseCharForRust: CharacterSheet = {
    ...character,
    isHybrid: character.isHybrid || hasHybridAbility,
    halfHpPending: levelUpHpResult.newHalfHpPending,
    externalAbilityChoices: draftExternalChoices,
    updatedAt: nowIso,
  };

  return { baseCharForRust, step };
}

export function getAvailableHybridPathsForProfile(params: {
  hybridProfileData: ProfileData | undefined;
  isAtlasOptionalPathsEnabled: boolean;
  draftActivePathIds: Set<string>;
  modalPathIdSet: Set<string>;
}): PathData[] {
  const {
    hybridProfileData,
    isAtlasOptionalPathsEnabled,
    draftActivePathIds,
    modalPathIdSet,
  } = params;
  if (!hybridProfileData) return [];
  const hybridOptionalSet = new Set(hybridProfileData.optionalPaths ?? []);
  return getProfileAllPoolPathIds(hybridProfileData)
    .filter((pid) => isAtlasOptionalPathsEnabled || !hybridOptionalSet.has(pid))
    .filter(
      (pid) =>
        draftActivePathIds.has(pid) ||
        getPathConflictReason(pid, draftActivePathIds) === null,
    )
    .map((pid) => getPathById(pid))
    .filter((p): p is PathData => p !== undefined && !modalPathIdSet.has(p.id));
}
