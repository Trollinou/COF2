import { useCallback, useEffect, useMemo, useState } from "react";
import { commands } from "@platform";
import type { LevelUpContext, LevelUpHpGainResult } from "../../bindings";
import {
  getPathById,
  getPathConflictReason,
  getProfileById,
  getProfileHpPerLevel,
  useCompendiumVersion,
} from "../../engine/compendium";
import type { CharacterSheet, ProfileData } from "../../types/cof2";
import { getAvailableHybridPathsForProfile } from "./levelUpHelpers";

interface UseLevelUpContextParams {
  character: CharacterSheet;
  profile: ProfileData;
  newLevel: number;
  isOpen: boolean;
  isAtlasOptionalPathsEnabled: boolean;
  acquired: Array<{ pathId: string; rank: number }>;
  newlyAcquired: Array<{ pathId: string; rank: number }>;
  draftActivePathIds: Set<string>;
  setFeedbackMessage: (msg: string | null) => void;
}

export function useLevelUpContext({
  character,
  profile,
  newLevel,
  isOpen,
  isAtlasOptionalPathsEnabled,
  acquired,
  newlyAcquired,
  draftActivePathIds,
  setFeedbackMessage,
}: UseLevelUpContextParams) {
  const [levelUpContext, setLevelUpContext] = useState<LevelUpContext | null>(
    null,
  );
  const [modalPathIds, setModalPathIds] = useState<string[]>(
    () => character.selectedPathIds,
  );
  const [selectedPrestigeId, setSelectedPrestigeId] = useState<string>("");
  const [selectedHybridProfileId, setSelectedHybridProfileId] =
    useState<string>("");
  const [selectedHybridPathId, setSelectedHybridPathId] = useState<string>("");
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>(
    {},
  );

  const optionalPathsSet = useMemo(
    () => new Set(profile.optionalPaths ?? []),
    [profile.optionalPaths],
  );
  const modalPathIdSet = useMemo(() => new Set(modalPathIds), [modalPathIds]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    commands
      .getLevelUpContextCharacter(character, newLevel)
      .then((ctx) => {
        if (cancelled) return;
        setLevelUpContext(ctx);
        const priorOwnedSet = new Set([
          ...character.selectedPathIds,
          ...character.acquiredAbilities.map((a) => a.pathId),
        ]);
        const filteredAccessible = isAtlasOptionalPathsEnabled
          ? ctx.accessiblePathIds
          : ctx.accessiblePathIds.filter(
              (pid) => !optionalPathsSet.has(pid) || priorOwnedSet.has(pid),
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
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedbackMessage(
            err instanceof Error && err.message
              ? err.message
              : "Impossible de charger le contexte de montée de niveau.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    character,
    isOpen,
    newLevel,
    isAtlasOptionalPathsEnabled,
    optionalPathsSet,
    setFeedbackMessage,
  ]);

  const defaultHp = getProfileHpPerLevel(profile, character.profileFamily);
  const [levelUpHpResult, setLevelUpHpResult] = useState<LevelUpHpGainResult>({
    hpGain: defaultHp,
    baseHp: defaultHp,
    conBonus: 0,
    newHalfHpPending: Boolean(character.halfHpPending),
    details: "",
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
        if (!cancelled && res.status === "ok") {
          setLevelUpHpResult(res.data);
        }
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error(
            "[useLevelUpContext] calculateLevelUpHpGainCharacter error:",
            err,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [character, isOpen, newlyAcquired]);

  const compendiumVersion = useCompendiumVersion();
  const prestigePathId = useMemo(() => {
    void compendiumVersion;
    return modalPathIds.find((pid) => getPathById(pid)?.type === "prestige");
  }, [modalPathIds, compendiumVersion]);

  const toggleExpand = useCallback((pathId: string) => {
    setExpandedPaths((prev) => ({ ...prev, [pathId]: !prev[pathId] }));
  }, []);

  const handleToggleExpandAll = useCallback(() => {
    setExpandedPaths((prev) => {
      const allExp = modalPathIds.every((id) => prev[id]);
      const nextState: Record<string, boolean> = {};
      for (const id of modalPathIds) {
        nextState[id] = !allExp;
      }
      return nextState;
    });
  }, [modalPathIds]);

  const handleAddPrestigePath = useCallback(() => {
    if (!selectedPrestigeId || modalPathIdSet.has(selectedPrestigeId)) return;
    setFeedbackMessage(null);
    setModalPathIds((prev) => [...prev, selectedPrestigeId]);
    setExpandedPaths((prev) => ({ ...prev, [selectedPrestigeId]: true }));
    setSelectedPrestigeId("");
  }, [modalPathIdSet, selectedPrestigeId, setFeedbackMessage]);

  const handleRemovePath = useCallback(
    (pid: string, label: string) => {
      if (acquired.some((a) => a.pathId === pid)) {
        setFeedbackMessage(
          `Vous devez désapprendre les capacités de cette voie ${label} avant de pouvoir la retirer.`,
        );
        return;
      }
      setFeedbackMessage(null);
      setModalPathIds((prev) => prev.filter((id) => id !== pid));
    },
    [acquired, setFeedbackMessage],
  );

  const handleAddHybridPath = useCallback(async () => {
    if (!selectedHybridPathId || modalPathIdSet.has(selectedHybridPathId))
      return;

    const conflictReason = !draftActivePathIds.has(selectedHybridPathId)
      ? getPathConflictReason(selectedHybridPathId, draftActivePathIds)
      : null;
    if (conflictReason) {
      setFeedbackMessage(conflictReason);
      return;
    }

    try {
      const check = await commands.checkHybridPathEligibility(
        character,
        selectedHybridPathId,
      );
      if (!check.eligible) {
        setFeedbackMessage(check.reason ?? "Hybridation non autorisée.");
        return;
      }
      setFeedbackMessage(null);
      setModalPathIds((prev) => [...prev, selectedHybridPathId]);
      setExpandedPaths((prev) => ({ ...prev, [selectedHybridPathId]: true }));
      setSelectedHybridPathId("");
    } catch (err) {
      setFeedbackMessage(
        err instanceof Error && err.message
          ? err.message
          : "Impossible de vérifier l'éligibilité de cette voie hybride.",
      );
    }
  }, [
    character,
    draftActivePathIds,
    modalPathIdSet,
    selectedHybridPathId,
    setFeedbackMessage,
  ]);

  const hybridProfileData = selectedHybridProfileId
    ? getProfileById(selectedHybridProfileId)
    : undefined;

  const availableHybridPaths = useMemo(
    () =>
      getAvailableHybridPathsForProfile({
        hybridProfileData,
        isAtlasOptionalPathsEnabled,
        draftActivePathIds,
        modalPathIdSet,
      }),
    [
      hybridProfileData,
      isAtlasOptionalPathsEnabled,
      draftActivePathIds,
      modalPathIdSet,
    ],
  );

  return {
    levelUpContext,
    modalPathIds,
    selectedPrestigeId,
    setSelectedPrestigeId,
    selectedHybridProfileId,
    setSelectedHybridProfileId,
    selectedHybridPathId,
    setSelectedHybridPathId,
    expandedPaths,
    prestigePathId,
    hasPrestige: Boolean(prestigePathId),
    levelUpHpResult,
    hybridEligibility: levelUpContext?.hybridEligibility
      ? {
          eligible: levelUpContext.hybridEligibility.eligible,
          reason: levelUpContext.hybridEligibility.reason ?? undefined,
        }
      : { eligible: true },
    nonRacialCount: levelUpContext?.nonRacialActivePathsCount ?? 0,
    allExpanded:
      modalPathIds.length > 0 && modalPathIds.every((id) => expandedPaths[id]),
    availableHybridPaths,
    toggleExpand,
    handleToggleExpandAll,
    handleAddPrestigePath,
    handleRemovePath,
    handleAddHybridPath,
  };
}
