import { useCallback, useMemo, useRef, useState } from "react";
import { commands } from "@platform";
import { type AppOptions, isBookSourceEnabled } from "../config/sourceBooks";
import {
  ALL_STAT_CODES,
  PEOPLES,
  PROFILES,
  getPeopleById,
  getProfileById,
  getWeaponById,
} from "../engine/compendium";
import { computeSheetAsync } from "../engine/rustBridge";
import type { CharacterSheet, ProfileFamily, StatCode } from "../types/cof2";
import { computePeopleAgeBrackets } from "../utils/ageCategories";
import { createWeaponInstance } from "../utils/weaponFactory";
import { useComputedSheet } from "./useComputedSheet";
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

  const enabledPeoples = useMemo(
    () =>
      PEOPLES.filter(
        (p) =>
          isBookSourceEnabled(p.source, appOptions.compagnonRules.peoples) ||
          p.id === character.peopleId,
      ),
    [appOptions.compagnonRules.peoples, character.peopleId],
  );
  const filteredPeoples = useMemo(
    () => filterPeoplesList(enabledPeoples, peopleSearch, peopleStatFilters),
    [enabledPeoples, peopleSearch, peopleStatFilters],
  );
  const enabledProfiles = useMemo(
    () =>
      PROFILES.filter(
        (p) =>
          isBookSourceEnabled(p.source, appOptions.compagnonRules.profiles) ||
          p.id === character.profileId,
      ),
    [appOptions.compagnonRules.profiles, character.profileId],
  );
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
  const availableHybridProfiles = useMemo(
    () =>
      PROFILES.filter(
        (p) =>
          p.id !== character.profileId &&
          (isBookSourceEnabled(p.source, appOptions.compagnonRules.profiles) ||
            p.id === character.secondaryProfileId),
      ),
    [
      appOptions.compagnonRules.profiles,
      character.profileId,
      character.secondaryProfileId,
    ],
  );

  const selectedPeople = useMemo(
    () => getPeopleById(character.peopleId),
    [character.peopleId],
  );
  const selectedProfile = useMemo(
    () => getProfileById(character.profileId),
    [character.profileId],
  );
  const computed = useComputedSheet(character, undefined, true, true);

  const { maxUnlockedStep, currentStepValidation } = useWizardValidation({
    character,
    currentStep,
    setCurrentStep,
    setArrayPreset,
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
      if (presetId === "achat") {
        update({ baseStats: createZeroStats(), statArrayPreset: "achat" });
      } else {
        void handleAutoAssignStats(presetId);
      }
    },
    [update, handleAutoAssignStats],
  );

  const handleResetPointBuy = useCallback(() => {
    setArrayPreset("achat");
    update({ baseStats: createZeroStats(), statArrayPreset: "achat" });
  }, [update]);

  const handleSetStatValue = useCallback(
    (targetStat: StatCode, newValue: number) => {
      const cur = latestCharacterRef.current;
      if (arrayPreset === "achat" || arrayPreset === "libre") {
        update({
          baseStats: { ...cur.baseStats, [targetStat]: newValue },
          statArrayPreset: "achat",
        });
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
      update({ baseStats: currentStats, statArrayPreset: arrayPreset });
    },
    [arrayPreset, update],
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
