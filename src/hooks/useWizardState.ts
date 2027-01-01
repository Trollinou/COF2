import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { commands } from "@platform";
import { type AppOptions, isBookSourceEnabled } from "../config/sourceBooks";
import {
  ALL_STAT_CODES,
  PEOPLES,
  PROFILES,
  getPeopleById,
  getProfileById,
  getWeaponById,
  useCompendiumVersion,
} from "../engine/compendium";
import { computeSheetAsync } from "../engine/rustBridge";
import type { CharacterSheet, ProfileFamily, StatCode } from "../types/cof2";
import { computePeopleAgeBrackets } from "../utils/ageCategories";
import { createWeaponInstance } from "../utils/weaponFactory";
import { useComputedSheet } from "./useComputedSheet";
import {
  type StatPoolBadge,
  type StatSlotAssignments,
  areAllStatSlotsAssigned,
  assignmentsToBaseStats,
  createEmptyAssignments,
  getHumanLowestEligibleStats,
  hydrateAssignmentsFromBaseStats,
  isPointBuyBaseComplete,
  peopleHasHumanAnyLowestChoice,
  placeBadgeOnStat,
  removeBadgeFromStat,
  resolveRacialChoiceSelections,
  stripHumanRacialChoice,
  updateRacialChoiceAt,
} from "./wizard/statPoolHelpers";
import { useWizardValidation } from "./wizard/useWizardValidation";
import {
  type PeopleStatFilters,
  createZeroStats,
  filterPeoplesList,
  filterProfilesList,
  pickRandomPeopleName,
  rollRandomFlaw,
  rollRandomIdeal,
  rollStartingPursePa,
} from "./wizard/wizardHelpers";

export function useWizardState(
  character: CharacterSheet,
  onChange: (updated: CharacterSheet) => void,
  onFinish: () => void,
  appOptions: AppOptions,
) {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const totalSteps = 7;

  const latestCharacterRef = useRef(character);
  latestCharacterRef.current = character;
  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;
  const mutationRequestIdRef = useRef(0);

  const initialPreset = useMemo(() => {
    if (!character.statArrayPreset) return "";
    return character.statArrayPreset === "libre"
      ? "achat"
      : character.statArrayPreset;
  }, [character.statArrayPreset]);

  const [arrayPreset, setArrayPreset] = useState<string>(initialPreset);
  const arrayPresetRef = useRef<string>(initialPreset);
  arrayPresetRef.current = arrayPreset;

  const [statSlotAssignments, setStatSlotAssignments] =
    useState<StatSlotAssignments>(() =>
      initialPreset && initialPreset !== "achat"
        ? hydrateAssignmentsFromBaseStats(initialPreset, character.baseStats)
        : createEmptyAssignments(),
    );
  const statSlotAssignmentsRef =
    useRef<StatSlotAssignments>(statSlotAssignments);
  statSlotAssignmentsRef.current = statSlotAssignments;

  const [humanChoiceResetNotice, setHumanChoiceResetNotice] =
    useState<boolean>(false);
  const lastCharacterIdRef = useRef<string>(character.id);

  useEffect(() => {
    if (lastCharacterIdRef.current === character.id) return;
    lastCharacterIdRef.current = character.id;
    const rawPreset = latestCharacterRef.current.statArrayPreset;
    const normalized = rawPreset === "libre" ? "achat" : (rawPreset ?? "");
    setArrayPreset(normalized);
    setStatSlotAssignments(
      normalized && normalized !== "achat"
        ? hydrateAssignmentsFromBaseStats(
            normalized,
            latestCharacterRef.current.baseStats,
          )
        : createEmptyAssignments(),
    );
    setHumanChoiceResetNotice(false);
  }, [character.id]);

  const handleDetectedArrayPreset = useCallback((detected: string) => {
    const prev = arrayPresetRef.current;
    setArrayPreset(detected);
    if (detected !== prev) {
      setStatSlotAssignments(
        detected && detected !== "achat"
          ? hydrateAssignmentsFromBaseStats(
              detected,
              latestCharacterRef.current.baseStats,
            )
          : createEmptyAssignments(),
      );
    }
  }, []);
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>(
    {},
  );
  const [peopleSearch, setPeopleSearch] = useState<string>("");
  const [peopleStatFilters, setPeopleStatFilters] = useState<PeopleStatFilters>(
    {},
  );
  const [profileFamilyFilter, setProfileFamilyFilter] = useState<
    ProfileFamily | "all"
  >("all");
  const [profileSearch, setProfileSearch] = useState<string>("");
  const [profileStatFilters, setProfileStatFilters] = useState<StatCode[]>([]);

  const togglePeopleStatFilter = useCallback((stat: StatCode) => {
    setPeopleStatFilters((prev) => {
      const current = prev[stat];
      if (!current) {
        return { ...prev, [stat]: "bonus" };
      }
      if (current === "bonus") {
        return { ...prev, [stat]: "malus" };
      }
      const { [stat]: _, ...rest } = prev;
      return rest;
    });
  }, []);

  const clearPeopleStatFilters = useCallback(() => {
    setPeopleStatFilters({});
  }, []);

  const toggleProfileStatFilter = useCallback((stat: StatCode) => {
    setProfileStatFilters((prev) =>
      prev.includes(stat) ? prev.filter((s) => s !== stat) : [...prev, stat],
    );
  }, []);

  const clearProfileStatFilters = useCallback(() => {
    setProfileStatFilters([]);
  }, []);

  const compendiumVersion = useCompendiumVersion();
  const enabledPeoples = useMemo(() => {
    void compendiumVersion;
    const enabledBooks = {
      compagnon: appOptions.compagnonRules.peoples,
      couronne: appOptions.couronneRules.peoples,
    };
    return PEOPLES.filter((p) => {
      if (p.id === character.peopleId) return true;
      if (!isBookSourceEnabled(p.source, enabledBooks)) return false;
      if (
        p.supersededBy &&
        isBookSourceEnabled(p.supersededBy.book, enabledBooks)
      ) {
        return false;
      }
      return true;
    });
  }, [
    appOptions.compagnonRules.peoples,
    appOptions.couronneRules.peoples,
    character.peopleId,
    compendiumVersion,
  ]);
  const filteredPeoples = useMemo(
    () => filterPeoplesList(enabledPeoples, peopleSearch, peopleStatFilters),
    [enabledPeoples, peopleSearch, peopleStatFilters],
  );
  const enabledProfiles = useMemo(() => {
    void compendiumVersion;
    const enabledProfileBooks = {
      compagnon: appOptions.compagnonRules.profiles,
      couronne: appOptions.couronneRules.peoples,
    };
    return PROFILES.filter(
      (p) =>
        isBookSourceEnabled(p.source, enabledProfileBooks) ||
        p.id === character.profileId,
    );
  }, [
    appOptions.compagnonRules.profiles,
    appOptions.couronneRules.peoples,
    character.profileId,
    compendiumVersion,
  ]);
  const filteredProfiles = useMemo(
    () =>
      filterProfilesList(
        enabledProfiles,
        profileFamilyFilter,
        profileSearch,
        profileStatFilters,
      ),
    [enabledProfiles, profileFamilyFilter, profileSearch, profileStatFilters],
  );
  const availableHybridProfiles = useMemo(() => {
    void compendiumVersion;
    const enabledProfileBooks = {
      compagnon: appOptions.compagnonRules.profiles,
      couronne: appOptions.couronneRules.peoples,
    };
    return PROFILES.filter(
      (p) =>
        p.id !== character.profileId &&
        (isBookSourceEnabled(p.source, enabledProfileBooks) ||
          p.id === character.secondaryProfileId),
    );
  }, [
    appOptions.compagnonRules.profiles,
    appOptions.couronneRules.peoples,
    character.profileId,
    character.secondaryProfileId,
    compendiumVersion,
  ]);

  const selectedPeople = useMemo(() => {
    void compendiumVersion;
    return getPeopleById(character.peopleId);
  }, [character.peopleId, compendiumVersion]);
  const selectedProfile = useMemo(() => {
    void compendiumVersion;
    return getProfileById(character.profileId);
  }, [character.profileId, compendiumVersion]);
  const computed = useComputedSheet(character, undefined, true, true);

  const { maxUnlockedStep, currentStepValidation } = useWizardValidation({
    character,
    currentStep,
    setCurrentStep,
    setArrayPreset: handleDetectedArrayPreset,
    selectedPeople,
    selectedProfile,
    isHistoricalPathsEnabled: appOptions.atlasRules.historicalPaths,
    latestCharacterRef,
    latestOnChangeRef,
  });

  const togglePathPreview = useCallback((pathId: string) => {
    setExpandedPaths((prev) => ({ ...prev, [pathId]: !prev[pathId] }));
  }, []);

  const update = useCallback((partial: Partial<CharacterSheet>) => {
    latestOnChangeRef.current({
      ...latestCharacterRef.current,
      ...partial,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const suggestRandomName = useCallback(() => {
    const randomName = pickRandomPeopleName(
      selectedPeople,
      latestCharacterRef.current.sex,
    );
    if (randomName) update({ name: randomName });
  }, [selectedPeople, update]);

  const rollIdeal = useCallback(() => {
    const ideal = rollRandomIdeal();
    if (ideal) update({ ideal });
  }, [update]);

  const rollFlaw = useCallback(() => {
    const flaw = rollRandomFlaw();
    if (flaw) update({ flaw });
  }, [update]);

  const rollPurse = useCallback(() => {
    update({
      coins: { ...latestCharacterRef.current.coins, pa: rollStartingPursePa() },
    });
  }, [update]);

  const handleSelectProfile = useCallback(
    async (profileId: string) => {
      const reqId = ++mutationRequestIdRef.current;
      try {
        const updated = await commands.selectProfileWithDefaultsCharacter(
          {
            ...latestCharacterRef.current,
            useHistoricalPaths: appOptions.atlasRules.historicalPaths,
          },
          profileId,
        );
        if (reqId === mutationRequestIdRef.current) {
          latestOnChangeRef.current(updated);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error("[useWizardState] handleSelectProfile error:", err);
        }
      }
    },
    [appOptions.atlasRules.historicalPaths],
  );

  const handleFinishWizard = useCallback(async () => {
    const reqId = ++mutationRequestIdRef.current;
    try {
      const cur = latestCharacterRef.current;
      const finalComputed = await computeSheetAsync(cur);
      if (reqId !== mutationRequestIdRef.current) return;
      latestOnChangeRef.current({
        ...cur,
        creationCompleted: true,
        currentHp: finalComputed.maxHp,
        currentDr: finalComputed.maxDr,
        currentPc: finalComputed.maxPc,
        currentPm: finalComputed.maxPm,
        updatedAt: new Date().toISOString(),
      });
      onFinish();
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("[useWizardState] handleFinishWizard error:", err);
      }
    }
  }, [onFinish]);

  const handleAddWeapon = useCallback(
    async (weaponRefId: string) => {
      const w = getWeaponById(weaponRefId);
      if (!w) return;
      try {
        const eqOpts = await commands.getEquipmentOptionsCharacter(
          latestCharacterRef.current,
        );
        const allowedOption = eqOpts.allowedWeapons.find(
          (item) => item.weaponId === w.id,
        );
        if (!allowedOption) return;
        const newWeapon = createWeaponInstance(
          w,
          allowedOption.requiresTwoHands,
        );
        update({
          weapons: [...(latestCharacterRef.current.weapons ?? []), newWeapon],
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error("[useWizardState] handleAddWeapon error:", err);
        }
      }
    },
    [update],
  );

  const handleRemoveWeapon = useCallback(
    (weaponId: string) => {
      update({
        weapons: (latestCharacterRef.current.weapons ?? []).filter(
          (w) => w.id !== weaponId,
        ),
      });
    },
    [update],
  );

  const handleSelectPeople = useCallback(
    async (peopleId: string) => {
      const reqId = ++mutationRequestIdRef.current;
      try {
        const updatedRecord = await commands.applyRacialDefaultsCharacter(
          {
            ...latestCharacterRef.current,
            useHistoricalPaths: appOptions.atlasRules.historicalPaths,
          },
          peopleId,
          null,
          true,
        );
        if (reqId !== mutationRequestIdRef.current) return;
        if (updatedRecord.startingAgeCategory) {
          const nextPeople = getPeopleById(peopleId);
          if (nextPeople) {
            const bracket = computePeopleAgeBrackets(nextPeople).find(
              (b) => b.id === updatedRecord.startingAgeCategory,
            );
            if (bracket) {
              updatedRecord.age = bracket.suggestedAge;
            }
          }
        }
        setHumanChoiceResetNotice(false);
        latestOnChangeRef.current(updatedRecord);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error("[useWizardState] handleSelectPeople error:", err);
        }
      }
    },
    [appOptions.atlasRules.historicalPaths],
  );

  const handleAutoAssignStats = useCallback(
    async (presetId: string = arrayPreset) => {
      if (!presetId) return;
      setArrayPreset(presetId);
      const reqId = ++mutationRequestIdRef.current;
      try {
        const updated = await commands.autoAssignStatArrayCharacter(
          latestCharacterRef.current,
          presetId,
        );
        if (reqId === mutationRequestIdRef.current) {
          latestOnChangeRef.current(updated);
          setHumanChoiceResetNotice(false);
          setStatSlotAssignments(
            presetId !== "achat"
              ? hydrateAssignmentsFromBaseStats(presetId, updated.baseStats)
              : createEmptyAssignments(),
          );
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error("[useWizardState] handleAutoAssignStats error:", err);
        }
      }
    },
    [arrayPreset],
  );

  const handleSelectArrayPreset = useCallback(
    (presetId: string) => {
      setArrayPreset(presetId);
      setStatSlotAssignments(createEmptyAssignments());
      const cur = latestCharacterRef.current;
      const { nextChoices, didReset } = stripHumanRacialChoice(
        selectedPeople,
        cur.racialStatChoices,
      );
      setHumanChoiceResetNotice(didReset);
      update({
        baseStats: createZeroStats(),
        statArrayPreset: presetId,
        ...(didReset ? { racialStatChoices: nextChoices } : {}),
      });
    },
    [selectedPeople, update],
  );

  const handleResetPointBuy = useCallback(() => {
    setArrayPreset("achat");
    setStatSlotAssignments(createEmptyAssignments());
    const cur = latestCharacterRef.current;
    const { nextChoices, didReset } = stripHumanRacialChoice(
      selectedPeople,
      cur.racialStatChoices,
    );
    setHumanChoiceResetNotice(didReset);
    update({
      baseStats: createZeroStats(),
      statArrayPreset: "achat",
      ...(didReset ? { racialStatChoices: nextChoices } : {}),
    });
  }, [selectedPeople, update]);

  const handlePlaceStatBadge = useCallback(
    (badge: StatPoolBadge, targetStat: StatCode) => {
      const nextAssignments = placeBadgeOnStat(
        statSlotAssignmentsRef.current,
        badge,
        targetStat,
      );
      setStatSlotAssignments(nextAssignments);

      const allAssigned = areAllStatSlotsAssigned(nextAssignments);
      const nextBaseStats = allAssigned
        ? assignmentsToBaseStats(nextAssignments)
        : createZeroStats();
      const cur = latestCharacterRef.current;
      const activePreset = arrayPresetRef.current;

      if (peopleHasHumanAnyLowestChoice(selectedPeople) && selectedPeople) {
        const resolved = resolveRacialChoiceSelections(
          selectedPeople,
          cur.racialStatChoices,
        );
        const humanChoiceIdx =
          selectedPeople.statChoices?.findIndex((c) =>
            c.options.includes("ANY_LOWEST"),
          ) ?? -1;
        const chosenHuman =
          humanChoiceIdx >= 0 ? resolved[humanChoiceIdx] : null;
        if (chosenHuman) {
          const stillValid =
            allAssigned &&
            getHumanLowestEligibleStats(nextBaseStats).includes(chosenHuman);
          if (!stillValid) {
            const { nextChoices } = stripHumanRacialChoice(
              selectedPeople,
              cur.racialStatChoices,
            );
            setHumanChoiceResetNotice(true);
            update({
              baseStats: nextBaseStats,
              statArrayPreset: activePreset,
              racialStatChoices: nextChoices,
            });
            return;
          }
          setHumanChoiceResetNotice(false);
        }
      }

      update({ baseStats: nextBaseStats, statArrayPreset: activePreset });
    },
    [selectedPeople, update],
  );

  const handleRemoveStatBadge = useCallback(
    (stat: StatCode) => {
      const nextAssignments = removeBadgeFromStat(
        statSlotAssignmentsRef.current,
        stat,
      );
      setStatSlotAssignments(nextAssignments);
      const cur = latestCharacterRef.current;
      const { nextChoices, didReset } = stripHumanRacialChoice(
        selectedPeople,
        cur.racialStatChoices,
      );
      if (didReset) {
        setHumanChoiceResetNotice(true);
      }
      update({
        baseStats: createZeroStats(),
        statArrayPreset: arrayPresetRef.current,
        ...(didReset ? { racialStatChoices: nextChoices } : {}),
      });
    },
    [selectedPeople, update],
  );

  const handleClearStatPool = useCallback(() => {
    setStatSlotAssignments(createEmptyAssignments());
    const cur = latestCharacterRef.current;
    const { nextChoices, didReset } = stripHumanRacialChoice(
      selectedPeople,
      cur.racialStatChoices,
    );
    if (didReset) {
      setHumanChoiceResetNotice(true);
    }
    update({
      baseStats: createZeroStats(),
      statArrayPreset: arrayPresetRef.current,
      ...(didReset ? { racialStatChoices: nextChoices } : {}),
    });
  }, [selectedPeople, update]);

  const handleSelectRacialStatChoice = useCallback(
    (choiceIndex: number, stat: StatCode | null) => {
      if (!selectedPeople) return;
      const nextChoices = updateRacialChoiceAt(
        selectedPeople,
        latestCharacterRef.current.racialStatChoices,
        choiceIndex,
        stat,
      );
      setHumanChoiceResetNotice(false);
      update({ racialStatChoices: nextChoices });
    },
    [selectedPeople, update],
  );

  const handleSetStatValue = useCallback(
    (targetStat: StatCode, newValue: number) => {
      const cur = latestCharacterRef.current;
      const activePreset = arrayPresetRef.current;
      if (activePreset === "achat" || activePreset === "libre") {
        const nextBaseStats = { ...cur.baseStats, [targetStat]: newValue };
        if (peopleHasHumanAnyLowestChoice(selectedPeople) && selectedPeople) {
          const resolved = resolveRacialChoiceSelections(
            selectedPeople,
            cur.racialStatChoices,
          );
          const humanChoiceIdx =
            selectedPeople.statChoices?.findIndex((c) =>
              c.options.includes("ANY_LOWEST"),
            ) ?? -1;
          const chosenHuman =
            humanChoiceIdx >= 0 ? resolved[humanChoiceIdx] : null;
          if (chosenHuman) {
            const stillValid =
              isPointBuyBaseComplete(nextBaseStats) &&
              getHumanLowestEligibleStats(nextBaseStats).includes(chosenHuman);
            if (!stillValid) {
              const { nextChoices } = stripHumanRacialChoice(
                selectedPeople,
                cur.racialStatChoices,
              );
              setHumanChoiceResetNotice(true);
              update({
                baseStats: nextBaseStats,
                statArrayPreset: "achat",
                racialStatChoices: nextChoices,
              });
              return;
            }
          }
        }
        update({ baseStats: nextBaseStats, statArrayPreset: "achat" });
        return;
      }
      const currentStats = { ...cur.baseStats };
      const oldValue = currentStats[targetStat];
      if (oldValue === newValue) return;

      const swapStat = ALL_STAT_CODES.find(
        (s) => s !== targetStat && currentStats[s] === newValue,
      );
      if (swapStat) currentStats[swapStat] = oldValue;
      currentStats[targetStat] = newValue;
      update({ baseStats: currentStats, statArrayPreset: activePreset });
    },
    [selectedPeople, update],
  );

  const toggleProfilePath = useCallback(async (pathId: string) => {
    const reqId = ++mutationRequestIdRef.current;
    try {
      const updated = await commands.toggleWizardProfilePathCharacter(
        latestCharacterRef.current,
        pathId,
      );
      if (reqId === mutationRequestIdRef.current) {
        latestOnChangeRef.current(updated);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("[useWizardState] toggleProfilePath error:", err);
      }
    }
  }, []);

  return {
    currentStep,
    setCurrentStep,
    totalSteps,
    arrayPreset,
    setArrayPreset,
    expandedPaths,
    togglePathPreview,
    peopleSearch,
    setPeopleSearch,
    peopleStatFilters,
    togglePeopleStatFilter,
    clearPeopleStatFilters,
    profileFamilyFilter,
    setProfileFamilyFilter,
    profileSearch,
    setProfileSearch,
    profileStatFilters,
    toggleProfileStatFilter,
    clearProfileStatFilters,
    filteredPeoples,
    filteredProfiles,
    enabledProfilesCount: enabledProfiles.length,
    availableHybridProfiles,
    selectedPeople,
    selectedProfile,
    computed,
    update,
    handleSelectPeople,
    handleSelectProfile,
    handleAutoAssignStats,
    handleSetStatValue,
    handleSelectArrayPreset,
    handleResetPointBuy,
    statSlotAssignments,
    humanChoiceResetNotice,
    handlePlaceStatBadge,
    handleRemoveStatBadge,
    handleClearStatPool,
    handleSelectRacialStatChoice,
    handleAddWeapon,
    handleRemoveWeapon,
    rollPurse,
    suggestRandomName,
    rollIdeal,
    rollFlaw,
    handleFinishWizard,
    toggleProfilePath,
    maxUnlockedStep,
    currentStepValidation,
  };
}
