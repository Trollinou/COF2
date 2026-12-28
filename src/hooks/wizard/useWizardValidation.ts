import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { commands } from "@platform";
import type { StepValidationResult } from "../../bindings";
import { ALL_STAT_CODES } from "../../engine/compendium";
import type { CharacterSheet, PeopleData, ProfileData } from "../../types/cof2";
import {
  buildWizardValidationKey,
  sameAcquiredAbilities,
  sameStringArray,
} from "./wizardHelpers";

interface UseWizardValidationParams {
  character: CharacterSheet;
  currentStep: number;
  setCurrentStep: (step: number) => void;
  setArrayPreset: (preset: string) => void;
  selectedPeople: PeopleData | undefined;
  selectedProfile: ProfileData | undefined;
  isHistoricalPathsEnabled: boolean;
  latestCharacterRef: RefObject<CharacterSheet>;
  latestOnChangeRef: RefObject<(updated: CharacterSheet) => void>;
}

export function useWizardValidation({
  character,
  currentStep,
  setCurrentStep,
  setArrayPreset,
  selectedPeople,
  selectedProfile,
  isHistoricalPathsEnabled,
  latestCharacterRef,
  latestOnChangeRef,
}: UseWizardValidationParams) {
  const hasInitializedStepRef = useRef(false);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<number>(1);
  const [currentStepValidation, setCurrentStepValidation] =
    useState<StepValidationResult>({ valid: false, reason: null });

  // Detect stat array preset when missing from imported/legacy character
  useEffect(() => {
    if (character.statArrayPreset) {
      setArrayPreset(
        character.statArrayPreset === "libre"
          ? "achat"
          : character.statArrayPreset,
      );
      return;
    }

    const hasNonZeroStat = ALL_STAT_CODES.some(
      (code) => character.baseStats[code] !== 0,
    );
    if (!hasNonZeroStat) {
      setArrayPreset("");
      return;
    }

    let cancelled = false;
    commands
      .detectStatArrayPreset(character.baseStats)
      .then((detected) => {
        if (!cancelled) setArrayPreset(detected);
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error(
            "[useWizardValidation] detectStatArrayPreset error:",
            err,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [character.statArrayPreset, character.baseStats, setArrayPreset]);

  // Synchronize Atlas historical paths option & path coherence with Rust engine
  useEffect(() => {
    if (!selectedProfile || !selectedPeople) return;
    const cur = latestCharacterRef.current;
    if (cur.level > 1) return;
    const nextChar: CharacterSheet =
      Boolean(cur.useHistoricalPaths) !== isHistoricalPathsEnabled
        ? {
            ...cur,
            useHistoricalPaths: isHistoricalPathsEnabled,
            updatedAt: new Date().toISOString(),
          }
        : cur;

    let cancelled = false;
    commands
      .sanitizeWizardPathsCharacter(nextChar)
      .then((sanitized) => {
        if (cancelled) return;
        const latest = latestCharacterRef.current;
        if (latest.level > 1) return;
        const changed =
          Boolean(sanitized.useHistoricalPaths) !==
            Boolean(latest.useHistoricalPaths) ||
          !sameStringArray(sanitized.selectedPathIds, latest.selectedPathIds) ||
          !sameAcquiredAbilities(
            sanitized.acquiredAbilities,
            latest.acquiredAbilities,
          ) ||
          sanitized.deity !== latest.deity;
        if (changed) {
          latestOnChangeRef.current(sanitized);
        }
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error(
            "[useWizardValidation] sanitizeWizardPathsCharacter error:",
            err,
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isHistoricalPathsEnabled,
    selectedProfile,
    selectedPeople,
    latestCharacterRef,
    latestOnChangeRef,
  ]);

  const validationKey = useMemo(
    () => buildWizardValidationKey(character, currentStep),
    [character, currentStep],
  );

  // Debounced validation against Rust engine
  useEffect(() => {
    void validationKey;
    let cancelled = false;
    const isInitialResumed =
      !hasInitializedStepRef.current &&
      latestCharacterRef.current.creationCompleted === false;
    const stepToValidate = isInitialResumed ? 1 : currentStep;

    const timer = setTimeout(
      () => {
        commands
          .validateWizardStateCharacter(
            latestCharacterRef.current,
            stepToValidate,
          )
          .then((res) => {
            if (cancelled) return;
            setMaxUnlockedStep(res.maxUnlockedStep);
            setCurrentStepValidation(res.stepResult);
            if (isInitialResumed) {
              hasInitializedStepRef.current = true;
              const resumedStep = Math.min(6, res.maxUnlockedStep);
              if (resumedStep !== currentStep) {
                setCurrentStep(resumedStep);
              }
            }
          })
          .catch((err) => {
            if (import.meta.env.DEV) {
              console.error(
                "[useWizardValidation] validateWizardStateCharacter error:",
                err,
              );
            }
          });
      },
      isInitialResumed ? 0 : 80,
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [validationKey, currentStep, latestCharacterRef, setCurrentStep]);

  return { maxUnlockedStep, currentStepValidation };
}
