import { useEffect, useMemo, useState } from 'react';
import {
  commands,
  type LevelUpContext,
  type LevelUpHpGainResult,
} from '../bindings';
import {
  getPathById,
  getPathConflictReason,
  getProfileAllPoolPathIds,
  getProfileById,
  getProfileHpPerLevel,
  getSpecialistDivineAbilityInfo,
  isRacialReplacementPath,
  PROFILES,
} from '../engine/compendium';
import { applyLevelUpAsync, rollbackLevelAsync } from '../engine/rustBridge';
import type {
  AbilityRef,
  CharacterSheet,
  LevelProgressionStep,
  PathData,
  ProfileFamily,
} from '../types/cof2';
import {
  getPathRankLevelRequirement,
  getPathRankPointCost,
  isSameLanguage,
} from '../utils/uiConstants';
import { useComputedSheet } from './useComputedSheet';

interface UseLevelUpStateParams {
  character: CharacterSheet;
  isOpen: boolean;
  isAtlasOptionalPathsEnabled?: boolean;
  onClose: () => void;
  onApply: (updated: CharacterSheet) => void;
}

export function useLevelUpState({
  character,
  isOpen,
  isAtlasOptionalPathsEnabled = false,
  onClose,
  onApply,
}: UseLevelUpStateParams) {
  const profile = useMemo(
    () => getProfileById(character.profileId) || PROFILES[0],
    [character.profileId],
  );
  const oldStats = useComputedSheet(character);
  const newLevel = (character.level || 1) + 1;

  const [acquired, setAcquired] = useState<
    Array<{ pathId: string; rank: number }>
  >(character.acquiredAbilities || []);
  const [draftPathRankChoices, setDraftPathRankChoices] = useState<
    Partial<Record<string, string>>
  >(character.pathRankChoices || {});
  const [draftExternalChoices, setDraftExternalChoices] = useState<
    Partial<Record<string, AbilityRef>>
  >(character.externalAbilityChoices || {});
  const [languagesLearned, setLanguagesLearned] = useState<string[]>([]);
  const [talentsLearned, setTalentsLearned] = useState<string[]>([]);
  const [draftDivineReplacedPathId, setDraftDivineReplacedPathId] = useState<
    string | null
  >(character.divineAbilityReplacedPathId ?? null);

  const specialistInfo = useMemo(
    () => getSpecialistDivineAbilityInfo(character),
    [character],
  );

  const draftCharacter = useMemo<CharacterSheet>(
    () => ({
      ...character,
      level: newLevel,
      divineAbilityReplacedPathId:
        draftDivineReplacedPathId ?? character.divineAbilityReplacedPathId,
      acquiredAbilities: acquired,
      pathRankChoices: draftPathRankChoices,
      externalAbilityChoices: draftExternalChoices,
      languages: [...(character.languages || []), ...languagesLearned],
      secondaryTalents: [
        ...(character.secondaryTalents || []),
        ...talentsLearned,
      ],
    }),
    [
      character,
      newLevel,
      draftDivineReplacedPathId,
      acquired,
      draftPathRankChoices,
      draftExternalChoices,
      languagesLearned,
      talentsLearned,
    ],
  );

  const projectedStats = useComputedSheet(draftCharacter);

  const showLanguageSection =
    Boolean(
      projectedStats &&
        oldStats &&
        (projectedStats.languagesInfo.bonusLanguageSlots >
          projectedStats.languagesInfo.usedBonusSlots ||
          projectedStats.languagesInfo.automaticLanguages.length >
            oldStats.languagesInfo.automaticLanguages.length ||
          projectedStats.languagesInfo.literacy !==
            oldStats.languagesInfo.literacy),
    ) ||
    languagesLearned.length > 0 ||
    talentsLearned.length > 0;

  const [levelUpContext, setLevelUpContext] = useState<LevelUpContext | null>(
    null,
  );
  const [modalPathIds, setModalPathIds] = useState<string[]>(
    () => character.selectedPathIds,
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    commands
      .getLevelUpContextCharacter(character, newLevel)
      .then((ctx) => {
        if (cancelled) return;
        setLevelUpContext(ctx);
        const optionalSet = new Set(profile.optionalPaths ?? []);
        const priorOwnedSet = new Set([
          ...character.selectedPathIds,
          ...character.acquiredAbilities.map((a) => a.pathId),
        ]);
        const filteredAccessible = isAtlasOptionalPathsEnabled
          ? ctx.accessiblePathIds
          : ctx.accessiblePathIds.filter(
              (pid) => !optionalSet.has(pid) || priorOwnedSet.has(pid),
            );
        setModalPathIds((prev) =>
          Array.from(
            new Set([
              ...character.selectedPathIds,
              ...filteredAccessible,
              ...prev,
            ]),
          ),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [
    character,
    isOpen,
    newLevel,
    isAtlasOptionalPathsEnabled,
    profile.optionalPaths,
  ]);

  const [selectedPrestigeId, setSelectedPrestigeId] = useState<string>('');
  const [selectedHybridProfileId, setSelectedHybridProfileId] =
    useState<string>('');
  const [selectedHybridPathId, setSelectedHybridPathId] = useState<string>('');
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>(
    {},
  );
  const [pointsToSpend, setPointsToSpend] = useState<number>(2);

  const effectiveFamily: ProfileFamily =
    (profile.isFamilySelectable ? character.profileFamily : profile.family) ??
    character.profileFamily ??
    'Mystiques';

  const prestigePathId = modalPathIds.find(
    (pid) => getPathById(pid)?.type === 'prestige',
  );
  const hasPrestige = Boolean(prestigePathId);

  const newlyAcquired = useMemo(
    () =>
      acquired.filter(
        (a) =>
          !character.acquiredAbilities.some(
            (old) => old.pathId === a.pathId && old.rank === a.rank,
          ),
      ),
    [acquired, character.acquiredAbilities],
  );

  const defaultHp = getProfileHpPerLevel(profile, character.profileFamily);
  const [levelUpHpResult, setLevelUpHpResult] = useState<LevelUpHpGainResult>({
    hpGain: defaultHp,
    baseHp: defaultHp,
    conBonus: 0,
    newHalfHpPending: Boolean(character.halfHpPending),
    details: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    commands
      .calculateLevelUpHpGainCharacter(
        character,
        newlyAcquired,
        Boolean(character.halfHpPending),
      )
      .then((res) => {
        if (!cancelled && res.status === 'ok') {
          setLevelUpHpResult(res.data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [character, isOpen, newlyAcquired]);

  const hybridEligibility = levelUpContext?.hybridEligibility
    ? {
        eligible: levelUpContext.hybridEligibility.eligible,
        reason: levelUpContext.hybridEligibility.reason ?? undefined,
      }
    : { eligible: true };
  const nonRacialCount = levelUpContext?.nonRacialActivePathsCount ?? 0;

  const toggleExpand = (pathId: string) => {
    setExpandedPaths((prev) => ({
      ...prev,
      [pathId]: !prev[pathId],
    }));
  };

  const handleToggleExpandAll = () => {
    const allExp = modalPathIds.every((id) => expandedPaths[id]);
    const nextState: Record<string, boolean> = {};
    for (const id of modalPathIds) {
      nextState[id] = !allExp;
    }
    setExpandedPaths(nextState);
  };

  const handleAddPrestigePath = () => {
    if (!selectedPrestigeId || modalPathIds.includes(selectedPrestigeId)) return;
    setModalPathIds((prev) => [...prev, selectedPrestigeId]);
    setExpandedPaths((prev) => ({ ...prev, [selectedPrestigeId]: true }));
    setSelectedPrestigeId('');
  };

  const handleRemovePrestigePath = (pid: string) => {
    if (acquired.some((a) => a.pathId === pid)) {
      alert(
        'Vous devez désapprendre les capacités de cette voie de prestige avant de pouvoir la retirer.',
      );
      return;
    }
    setModalPathIds((prev) => prev.filter((id) => id !== pid));
  };

  const draftActivePathIds = useMemo(
    () =>
      new Set<string>([
        ...character.selectedPathIds,
        ...acquired.map((a) => a.pathId),
      ]),
    [character.selectedPathIds, acquired],
  );

  const handleAddHybridPath = async () => {
    if (!selectedHybridPathId || modalPathIds.includes(selectedHybridPathId))
      return;

    const conflictReason = !draftActivePathIds.has(selectedHybridPathId)
      ? getPathConflictReason(selectedHybridPathId, draftActivePathIds)
      : null;
    if (conflictReason) {
      alert(conflictReason);
      return;
    }

    const check = await commands.checkHybridPathEligibility(
      character,
      selectedHybridPathId,
    );
    if (!check.eligible) {
      alert(check.reason ?? 'Hybridation non autorisée.');
      return;
    }

    setModalPathIds((prev) => [...prev, selectedHybridPathId]);
    setExpandedPaths((prev) => ({ ...prev, [selectedHybridPathId]: true }));
    setSelectedHybridPathId('');
  };

  const handleRemoveHybridPath = (pid: string) => {
    if (acquired.some((a) => a.pathId === pid)) {
      alert(
        'Vous devez désapprendre les capacités de cette voie hybride avant de pouvoir la retirer.',
      );
      return;
    }
    setModalPathIds((prev) => prev.filter((id) => id !== pid));
  };

  const toggleAbility = (pathId: string, rank: number) => {
    const isAlreadyAcquiredBefore = character.acquiredAbilities.some(
      (a) => a.pathId === pathId && a.rank === rank,
    );
    if (isAlreadyAcquiredBefore) return;

    const isNewlyAcquired = acquired.some(
      (a) => a.pathId === pathId && a.rank === rank,
    );
    const pathData = getPathById(pathId);
    const isPrestige = pathData?.type === 'prestige';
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
      setAcquired((prev) =>
        prev.filter((a) => !(a.pathId === pathId && a.rank >= rank)),
      );
      setPointsToSpend((prev) => prev + refundedPoints);
      if (
        specialistInfo &&
        !character.divineAbilityReplacedPathId &&
        draftDivineReplacedPathId === pathId &&
        rank <= specialistInfo.rank
      ) {
        setDraftDivineReplacedPathId(null);
      }
    } else {
      const conflictReason = !draftActivePathIds.has(pathId)
        ? getPathConflictReason(pathId, draftActivePathIds)
        : null;
      if (conflictReason) {
        alert(conflictReason);
        return;
      }
      const isNewNonRacial =
        !acquired.some((a) => a.pathId === pathId) &&
        pathData?.type !== 'racial' &&
        !isRacialReplacementPath(pathId);
      if (isNewNonRacial) {
        const activeNonRacial = new Set(
          acquired
            .map((a) => a.pathId)
            .filter((pid) => {
              const p = getPathById(pid);
              return p && p.type !== 'racial' && !isRacialReplacementPath(pid);
            }),
        );
        if (activeNonRacial.size >= 6) {
          alert(
            'Plafond atteint : un personnage ne peut jamais posséder plus de 6 voies au total, plus la voie de peuple (Règles COF2, p. 622).',
          );
          return;
        }
      }
      if (newLevel < reqLevel) {
        alert(`Le rang ${rank} requiert le niveau ${reqLevel} !`);
        return;
      }
      if (
        rank > minRank &&
        !acquired.some((a) => a.pathId === pathId && a.rank === rank - 1)
      ) {
        alert(
          `Vous devez d'abord posséder le rang ${rank - 1} de cette voie !`,
        );
        return;
      }
      if (pointsToSpend < cost) {
        alert(
          `Pas assez de points de capacité ! Ce rang coûte ${cost} point(s).`,
        );
        return;
      }
      setAcquired((prev) => [...prev, { pathId, rank }]);
      setPointsToSpend((prev) => prev - cost);
      if (
        specialistInfo &&
        !draftDivineReplacedPathId &&
        pathData?.type === 'profile' &&
        rank === specialistInfo.rank
      ) {
        setDraftDivineReplacedPathId(pathId);
      }
    }
  };

  const handleConfirm = async () => {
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
        pth.type === 'profile' &&
        !profile.paths.includes(a.pathId) &&
        !(profile.optionalPaths || []).includes(a.pathId)
      );
    });

    const newlyAssignedDivinePathId =
      !character.divineAbilityReplacedPathId && draftDivineReplacedPathId
        ? draftDivineReplacedPathId
        : null;

    const newExternalChoices: Partial<Record<string, AbilityRef>> = {};
    for (const [k, v] of Object.entries(draftExternalChoices)) {
      if (!v) continue;
      const old = character.externalAbilityChoices?.[k];
      if (!old || old.pathId !== v.pathId || old.rank !== v.rank) {
        newExternalChoices[k] = v;
      }
    }

    const step: LevelProgressionStep = {
      level: newLevel,
      hpGain: levelUpHpResult.hpGain,
      abilitiesLearned: newlyAcquired,
      selectedPathIds: nextSelectedPathIds,
      pathRankChoices: draftPathRankChoices,
      languagesLearned,
      secondaryTalentsLearned: talentsLearned,
      divineAbilityReplacedPathId: newlyAssignedDivinePathId,
      externalAbilityChoices: newExternalChoices,
      previousHalfHpPending: Boolean(character.halfHpPending),
      timestamp: new Date().toISOString(),
    };

    const baseCharForRust: CharacterSheet = {
      ...character,
      isHybrid: character.isHybrid || hasHybridAbility,
      halfHpPending: levelUpHpResult.newHalfHpPending,
      externalAbilityChoices: draftExternalChoices,
      updatedAt: new Date().toISOString(),
    };

    const updated = await applyLevelUpAsync(baseCharForRust, step);
    onApply(updated);
    onClose();
  };

  const handleRollback = async () => {
    if (character.level <= 1) return;
    const targetLevel = character.level - 1;
    if (
      !window.confirm(
        `Voulez-vous vraiment revenir en arrière et rétrograder ce personnage au niveau ${targetLevel} ? Les capacités et gains du niveau ${character.level} seront révoqués.`,
      )
    ) {
      return;
    }
    const updated = await rollbackLevelAsync(character, targetLevel);
    onApply(updated);
    onClose();
  };

  const handleAddLanguage = (lang: string) => {
    if (!projectedStats) return;
    const existing = [...(character.languages || []), ...languagesLearned];
    if (existing.some((l) => isSameLanguage(l, lang))) return;
    if (
      projectedStats.languagesInfo.automaticLanguages.some((l) =>
        isSameLanguage(l, lang),
      )
    )
      return;
    setLanguagesLearned((prev) => [...prev, lang]);
  };

  const handleRemoveLanguage = (lang: string) => {
    if (languagesLearned.some((l) => isSameLanguage(l, lang))) {
      setLanguagesLearned((prev) =>
        prev.filter((l) => !isSameLanguage(l, lang)),
      );
    }
  };

  const handleAddTalent = (talent: string) => {
    const existing = [...(character.secondaryTalents || []), ...talentsLearned];
    if (existing.some((t) => t.toLowerCase() === talent.toLowerCase())) return;
    setTalentsLearned((prev) => [...prev, talent]);
  };

  const handleRemoveTalent = (talent: string) => {
    if (
      talentsLearned.some((t) => t.toLowerCase() === talent.toLowerCase())
    ) {
      setTalentsLearned((prev) =>
        prev.filter((t) => t.toLowerCase() !== talent.toLowerCase()),
      );
    }
  };

  const allExpanded =
    modalPathIds.length > 0 && modalPathIds.every((id) => expandedPaths[id]);

  const hybridProfileData = selectedHybridProfileId
    ? getProfileById(selectedHybridProfileId)
    : undefined;
  const availableHybridPaths = hybridProfileData
    ? getProfileAllPoolPathIds(hybridProfileData)
        .filter(
          (pid) =>
            isAtlasOptionalPathsEnabled ||
            !(hybridProfileData.optionalPaths ?? []).includes(pid),
        )
        .filter(
          (pid) =>
            draftActivePathIds.has(pid) ||
            getPathConflictReason(pid, draftActivePathIds) === null,
        )
        .map((pid) => getPathById(pid))
        .filter(
          (p): p is PathData => p !== undefined && !modalPathIds.includes(p.id),
        )
    : [];

  return {
    profile,
    newLevel,
    acquired,
    draftActivePathIds,
    draftDivineReplacedPathId,
    specialistInfo,
    draftCharacter,
    projectedStats,
    showLanguageSection,
    modalPathIds,
    selectedPrestigeId,
    setSelectedPrestigeId,
    selectedHybridProfileId,
    setSelectedHybridProfileId,
    selectedHybridPathId,
    setSelectedHybridPathId,
    expandedPaths,
    pointsToSpend,
    effectiveFamily,
    hasPrestige,
    levelUpHpResult,
    hybridEligibility,
    nonRacialCount,
    languagesLearned,
    talentsLearned,
    allExpanded,
    availableHybridPaths,
    setDraftPathRankChoices,
    setDraftExternalChoices,
    toggleExpand,
    handleToggleExpandAll,
    handleAddPrestigePath,
    handleRemovePrestigePath,
    handleAddHybridPath,
    handleRemoveHybridPath,
    toggleAbility,
    handleConfirm,
    handleRollback,
    handleAddLanguage,
    handleRemoveLanguage,
    handleAddTalent,
    handleRemoveTalent,
  };
}
