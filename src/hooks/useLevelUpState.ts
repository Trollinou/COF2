import { useCallback, useMemo, useRef, useState } from "react";
import {
  getProfileById,
  getSpecialistDivineAbilityInfo,
  PROFILES,
  useCompendiumVersion,
} from "../engine/compendium";
import { applyLevelUpAsync, rollbackLevelAsync } from "../engine/rustBridge";
import type {
  AbilityRef,
  CharacterSheet,
  ComputedCharacterStats,
  ProfileFamily,
} from "../types/cof2";
import {
  buildLevelUpConfirmPayload,
  computeAbilityToggle,
} from "./levelUp/levelUpHelpers";
import { useLevelUpContext } from "./levelUp/useLevelUpContext";
import { useLevelUpLanguages } from "./levelUp/useLevelUpLanguages";
import { useComputedSheet } from "./useComputedSheet";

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
  const compendiumVersion = useCompendiumVersion();
  const profile = useMemo(() => {
    void compendiumVersion;
    return getProfileById(character.profileId) || PROFILES[0];
  }, [character.profileId, compendiumVersion]);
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
  const [draftDivineReplacedPathId, setDraftDivineReplacedPathId] = useState<
    string | null
  >(character.divineAbilityReplacedPathId ?? null);
  const [pointsToSpend, setPointsToSpend] = useState<number>(2);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isConfirmingRollback, setIsConfirmingRollback] =
    useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const clearFeedback = useCallback(() => setFeedbackMessage(null), []);

  const priorAbilityKeys = useMemo(
    () =>
      new Set(character.acquiredAbilities.map((a) => `${a.pathId}:${a.rank}`)),
    [character.acquiredAbilities],
  );
  const specialistInfo = useMemo(() => {
    void compendiumVersion;
    return getSpecialistDivineAbilityInfo(character);
  }, [character, compendiumVersion]);
  const newlyAcquired = useMemo(
    () =>
      acquired.filter((a) => !priorAbilityKeys.has(`${a.pathId}:${a.rank}`)),
    [acquired, priorAbilityKeys],
  );
  const draftActivePathIds = useMemo(
    () =>
      new Set<string>([
        ...character.selectedPathIds,
        ...acquired.map((a) => a.pathId),
      ]),
    [character.selectedPathIds, acquired],
  );

  const projectedStatsRef = useRef<ComputedCharacterStats | null>(null);
  const {
    languagesLearned,
    talentsLearned,
    handleAddLanguage,
    handleRemoveLanguage,
    handleAddTalent,
    handleRemoveTalent,
  } = useLevelUpLanguages({ character, projectedStatsRef });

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
  projectedStatsRef.current = projectedStats;

  const ctx = useLevelUpContext({
    character,
    profile,
    newLevel,
    isOpen,
    isAtlasOptionalPathsEnabled,
    acquired,
    newlyAcquired,
    draftActivePathIds,
    setFeedbackMessage,
  });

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

  const effectiveFamily: ProfileFamily =
    (profile.isFamilySelectable ? character.profileFamily : profile.family) ??
    character.profileFamily ??
    "Mystiques";

  const toggleAbility = (pathId: string, rank: number) => {
    const result = computeAbilityToggle({
      pathId,
      rank,
      acquired,
      priorAbilityKeys,
      draftActivePathIds,
      newLevel,
      pointsToSpend,
      specialistInfo,
      characterDivineReplacedPathId: character.divineAbilityReplacedPathId,
      draftDivineReplacedPathId,
    });
    if (result.error) {
      setFeedbackMessage(result.error);
      return;
    }
    setFeedbackMessage(null);
    if (result.nextAcquired !== undefined) setAcquired(result.nextAcquired);
    if (result.nextPointsToSpend !== undefined)
      setPointsToSpend(result.nextPointsToSpend);
    if (result.nextDivineReplacedPathId !== undefined)
      setDraftDivineReplacedPathId(result.nextDivineReplacedPathId);
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    if (pointsToSpend > 0) {
      setFeedbackMessage(
        `Vous devez dépenser vos ${pointsToSpend} point(s) de capacité restant(s) avant de valider le niveau ${newLevel}.`,
      );
      return;
    }
    setIsSubmitting(true);
    setFeedbackMessage(null);
    try {
      const { baseCharForRust, step } = buildLevelUpConfirmPayload({
        character,
        profile,
        newLevel,
        acquired,
        newlyAcquired,
        modalPathIds: ctx.modalPathIds,
        prestigePathId: ctx.prestigePathId,
        draftPathRankChoices,
        draftExternalChoices,
        draftDivineReplacedPathId,
        languagesLearned,
        talentsLearned,
        levelUpHpResult: ctx.levelUpHpResult,
      });
      const updated = await applyLevelUpAsync(baseCharForRust, step);
      onApply(updated);
      onClose();
    } catch (err) {
      setFeedbackMessage(
        err instanceof Error && err.message
          ? err.message
          : "Erreur lors de la validation de la montée de niveau.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestRollback = useCallback(() => {
    if (character.level <= 1 || isSubmitting) return;
    setFeedbackMessage(null);
    setIsConfirmingRollback(true);
  }, [character.level, isSubmitting]);

  const cancelRollback = useCallback(() => setIsConfirmingRollback(false), []);

  const confirmRollback = async () => {
    if (character.level <= 1 || isSubmitting) return;
    setIsSubmitting(true);
    setFeedbackMessage(null);
    try {
      const updated = await rollbackLevelAsync(character, character.level - 1);
      setIsConfirmingRollback(false);
      onApply(updated);
      onClose();
    } catch (err) {
      setFeedbackMessage(
        err instanceof Error && err.message
          ? err.message
          : "Erreur lors de la rétrogradation du personnage.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    profile,
    newLevel,
    acquired,
    draftActivePathIds,
    draftDivineReplacedPathId,
    specialistInfo,
    draftCharacter,
    oldStats,
    projectedStats,
    showLanguageSection,
    modalPathIds: ctx.modalPathIds,
    selectedPrestigeId: ctx.selectedPrestigeId,
    setSelectedPrestigeId: ctx.setSelectedPrestigeId,
    selectedHybridProfileId: ctx.selectedHybridProfileId,
    setSelectedHybridProfileId: ctx.setSelectedHybridProfileId,
    selectedHybridPathId: ctx.selectedHybridPathId,
    setSelectedHybridPathId: ctx.setSelectedHybridPathId,
    expandedPaths: ctx.expandedPaths,
    pointsToSpend,
    effectiveFamily,
    hasPrestige: ctx.hasPrestige,
    levelUpHpResult: ctx.levelUpHpResult,
    hybridEligibility: ctx.hybridEligibility,
    nonRacialCount: ctx.nonRacialCount,
    languagesLearned,
    talentsLearned,
    allExpanded: ctx.allExpanded,
    availableHybridPaths: ctx.availableHybridPaths,
    feedbackMessage,
    clearFeedback,
    isConfirmingRollback,
    isSubmitting,
    setDraftPathRankChoices,
    setDraftExternalChoices,
    toggleExpand: ctx.toggleExpand,
    handleToggleExpandAll: ctx.handleToggleExpandAll,
    handleAddPrestigePath: ctx.handleAddPrestigePath,
    handleRemovePrestigePath: (pid: string) =>
      ctx.handleRemovePath(pid, "de prestige"),
    handleAddHybridPath: ctx.handleAddHybridPath,
    handleRemoveHybridPath: (pid: string) =>
      ctx.handleRemovePath(pid, "hybride"),
    toggleAbility,
    handleConfirm,
    requestRollback,
    cancelRollback,
    confirmRollback,
    handleAddLanguage,
    handleRemoveLanguage,
    handleAddTalent,
    handleRemoveTalent,
  };
}
