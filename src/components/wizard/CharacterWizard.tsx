import { useLayoutEffect, useMemo, useRef } from "react";
import type React from "react";
import type { CharacterSheet } from "../../types/cof2";
import {
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Settings,
} from "lucide-react";
import {
  type AppOptions,
  type ExtensionBookId,
  formatActiveSourcesSummary,
  getExtensionBookLabel,
} from "../../config/sourceBooks";
import { useWizardState } from "../../hooks/useWizardState";
import { Step1Peoples } from "./steps/Step1Peoples";
import { Step2Profiles } from "./steps/Step2Profiles";
import { Step3Stats } from "./steps/Step3Stats";
import { Step4Paths } from "./steps/Step4Paths";
import { Step5Equipment } from "./steps/Step5Equipment";
import { Step6Identity } from "./steps/Step6Identity";
import { Step7Summary } from "./steps/Step7Summary";
import { WIZARD_STEPS } from "../../utils/uiConstants";

interface CharacterWizardProps {
  character: CharacterSheet;
  onChange: (updated: CharacterSheet) => void;
  onFinish: () => void;
  appOptions: AppOptions;
  onOpenOptions: () => void;
  isReadOnly?: boolean;
  missingBooks?: ExtensionBookId[];
  onUnlockBook?: (book: ExtensionBookId) => void;
}

export const CharacterWizard: React.FC<CharacterWizardProps> = ({
  character,
  onChange,
  onFinish,
  appOptions,
  onOpenOptions,
  isReadOnly = false,
  missingBooks = [],
  onUnlockBook,
}) => {
  const {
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
    enabledProfilesCount,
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
  } = useWizardState(character, onChange, onFinish, appOptions);

  const activeSourcesSummary = useMemo(
    () => formatActiveSourcesSummary(appOptions),
    [appOptions],
  );

  const wizardTopRef = useRef<HTMLDivElement>(null);
  const previousStepRef = useRef<number>(currentStep);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (previousStepRef.current !== currentStep) {
      previousStepRef.current = currentStep;
      wizardTopRef.current?.focus({ preventScroll: true });
    }
  }, [currentStep]);

  return (
    <div
      ref={wizardTopRef}
      tabIndex={-1}
      className="max-w-6xl xl:max-w-7xl 2xl:max-w-[1800px] mx-auto px-4 py-8 space-y-6 focus:outline-none"
    >
      {/* Wizard Progress Stepper */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="font-serif font-bold text-amber-200 text-sm">
            Assistant de Création de Héros (COF2)
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenOptions}
              title="Configurer les extensions et règles optionnelles"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-950 hover:bg-stone-800 border border-stone-700 hover:border-amber-600/70 text-[11px] text-stone-300 hover:text-amber-200 transition"
            >
              <Settings className="w-3 h-3 text-amber-400" />
              <span>Sources : {activeSourcesSummary}</span>
            </button>
            <span className="text-xs font-mono text-stone-400">
              Étape {currentStep} sur {totalSteps}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {WIZARD_STEPS.map((s) => {
            const isLocked = s.step > maxUnlockedStep;
            return (
              <button
                key={s.step}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  if (!isLocked) setCurrentStep(s.step);
                }}
                title={
                  isLocked
                    ? "Complétez les étapes précédentes pour débloquer"
                    : undefined
                }
                className={`py-1.5 px-2 rounded-sm text-center text-xs font-medium transition flex items-center justify-center gap-1 ${
                  currentStep === s.step
                    ? "bg-amber-600 text-stone-950 font-bold shadow-sm"
                    : isLocked
                      ? "bg-stone-950 text-stone-600 border border-stone-800/70 opacity-50 cursor-not-allowed"
                      : currentStep > s.step
                        ? "bg-amber-950/40 text-amber-300 border border-amber-800/40 hover:bg-amber-950/60"
                        : "bg-stone-950 text-stone-300 border border-stone-700 hover:border-amber-600/60"
                }`}
              >
                {isLocked && <Lock className="w-3 h-3 shrink-0" />}
                <span>
                  {s.step}. {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {isReadOnly && (
        <div
          role="status"
          className="no-print bg-amber-950/50 border border-amber-600/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-serif font-bold text-sm text-amber-200">
                Personnage en lecture seule — ouvrage(s) requis :{" "}
                {missingBooks.map(getExtensionBookLabel).join(", ")}
              </p>
              <p className="text-xs text-stone-300">
                Déverrouillez l&apos;ouvrage correspondant pour poursuivre la
                création ou modifier ce personnage.
              </p>
            </div>
          </div>
          {onUnlockBook && (
            <div className="flex flex-wrap items-center gap-2">
              {missingBooks.map((book) => (
                <button
                  key={book}
                  type="button"
                  onClick={() => onUnlockBook(book)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition shadow-sm"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Déverrouiller {getExtensionBookLabel(book)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 1: Peoples */}
      <fieldset
        disabled={isReadOnly}
        className="min-w-0 border-0 p-0 m-0 space-y-6"
      >
        {currentStep === 1 && (
          <Step1Peoples
            character={character}
            update={update}
            onChange={onChange}
            selectedPeople={selectedPeople}
            handleSelectPeople={handleSelectPeople}
            isCompagnonPeoplesEnabled={appOptions.compagnonRules.peoples}
            isCouronnePeoplesEnabled={appOptions.couronneRules.peoples}
            isVariableAgeEnabled={appOptions.atlasRules.variableStartingAge}
            onOpenOptions={onOpenOptions}
            peopleSearch={peopleSearch}
            setPeopleSearch={setPeopleSearch}
            peopleStatFilters={peopleStatFilters}
            togglePeopleStatFilter={togglePeopleStatFilter}
            clearPeopleStatFilters={clearPeopleStatFilters}
            filteredPeoples={filteredPeoples}
          />
        )}

        {/* Step 2: Profiles */}
        {currentStep === 2 && (
          <Step2Profiles
            character={character}
            update={update}
            selectedProfile={selectedProfile}
            handleSelectProfile={handleSelectProfile}
            profileFamilyFilter={profileFamilyFilter}
            setProfileFamilyFilter={setProfileFamilyFilter}
            profileSearch={profileSearch}
            setProfileSearch={setProfileSearch}
            profileStatFilters={profileStatFilters}
            toggleProfileStatFilter={toggleProfileStatFilter}
            clearProfileStatFilters={clearProfileStatFilters}
            filteredProfiles={filteredProfiles}
            isCompagnonProfilesEnabled={appOptions.compagnonRules.profiles}
            isHistoricalPathsEnabled={appOptions.atlasRules.historicalPaths}
            enabledProfilesCount={enabledProfilesCount}
            availableHybridProfiles={availableHybridProfiles}
            onOpenOptions={onOpenOptions}
          />
        )}

        {/* Step 3: Stats */}
        {currentStep === 3 &&
          selectedPeople &&
          selectedProfile &&
          (computed ? (
            <Step3Stats
              character={character}
              selectedProfile={selectedProfile}
              selectedPeople={selectedPeople}
              computed={computed}
              arrayPreset={arrayPreset}
              setArrayPreset={setArrayPreset}
              handleAutoAssignStats={handleAutoAssignStats}
              handleSetStatValue={handleSetStatValue}
              handleSelectArrayPreset={handleSelectArrayPreset}
              handleResetPointBuy={handleResetPointBuy}
              statSlotAssignments={statSlotAssignments}
              humanChoiceResetNotice={humanChoiceResetNotice}
              handlePlaceStatBadge={handlePlaceStatBadge}
              handleRemoveStatBadge={handleRemoveStatBadge}
              handleClearStatPool={handleClearStatPool}
              handleSelectRacialStatChoice={handleSelectRacialStatChoice}
              isPointBuyEnabled={appOptions.atlasRules.pointBuy}
              onOpenOptions={onOpenOptions}
            />
          ) : (
            <div className="p-8 text-center text-stone-400 text-sm">
              Calcul des caractéristiques...
            </div>
          ))}

        {/* Step 4: Paths */}
        {currentStep === 4 && selectedPeople && selectedProfile && (
          <Step4Paths
            character={character}
            computed={computed}
            onChange={onChange}
            selectedProfile={selectedProfile}
            selectedPeople={selectedPeople}
            expandedPaths={expandedPaths}
            togglePathPreview={togglePathPreview}
            toggleProfilePath={toggleProfilePath}
            isCompagnonPeoplesEnabled={appOptions.compagnonRules.peoples}
            isCouronnePeoplesEnabled={appOptions.couronneRules.peoples}
            isCompagnonProfilesEnabled={appOptions.compagnonRules.profiles}
            isCompagnonPriestDomainsEnabled={
              appOptions.compagnonRules.priestDomains
            }
            isAtlasOptionalPathsEnabled={appOptions.atlasRules.optionalPaths}
            isAtlasEvilDeitiesEnabled={appOptions.atlasRules.evilDeities}
            isHistoricalPathsEnabled={appOptions.atlasRules.historicalPaths}
            onOpenOptions={onOpenOptions}
          />
        )}

        {/* Step 5: Equipment */}
        {currentStep === 5 && selectedPeople && selectedProfile && (
          <Step5Equipment
            character={character}
            computed={computed}
            update={update}
            selectedProfile={selectedProfile}
            selectedPeople={selectedPeople}
            handleAddWeapon={handleAddWeapon}
            handleRemoveWeapon={handleRemoveWeapon}
            rollPurse={rollPurse}
          />
        )}

        {/* Step 6: Identity & Languages */}
        {currentStep === 6 &&
          selectedPeople &&
          (computed ? (
            <Step6Identity
              character={character}
              computed={computed}
              update={update}
              selectedPeople={selectedPeople}
              isVariableAgeEnabled={appOptions.atlasRules.variableStartingAge}
              suggestRandomName={suggestRandomName}
              rollIdeal={rollIdeal}
              rollFlaw={rollFlaw}
            />
          ) : (
            <div className="p-8 text-center text-stone-400 text-sm">
              Calcul de l&apos;identité et des langues...
            </div>
          ))}

        {/* Step 7: Summary (Read-only) */}
        {currentStep === 7 &&
          (computed ? (
            <Step7Summary
              character={character}
              computed={computed}
              selectedPeople={selectedPeople}
              selectedProfile={selectedProfile}
              handleFinishWizard={handleFinishWizard}
            />
          ) : (
            <div className="p-8 text-center text-stone-400 text-sm">
              Génération du bilan...
            </div>
          ))}

        {/* Stepper Navigation Buttons */}
        <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
          <button
            type="button"
            disabled={currentStep === 1}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="flex items-center space-x-1 bg-stone-800 hover:bg-stone-700 disabled:opacity-30 text-stone-300 px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Précédent</span>
          </button>

          <div className="flex items-center gap-3">
            {currentStep < totalSteps &&
              !currentStepValidation.valid &&
              currentStepValidation.reason && (
                <span className="text-xs text-amber-300 bg-amber-950/50 border border-amber-800/60 px-3 py-1.5 rounded-lg">
                  {currentStepValidation.reason}
                </span>
              )}

            {currentStep < totalSteps ? (
              <button
                type="button"
                disabled={!currentStepValidation.valid}
                onClick={() =>
                  setCurrentStep((prev) => Math.min(totalSteps, prev + 1))
                }
                className="flex items-center space-x-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-stone-950 px-4 py-2 rounded-lg text-sm font-bold transition shadow-sm"
                title={currentStepValidation.reason ?? undefined}
              >
                <span>Suivant</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinishWizard}
                className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm font-bold transition shadow-sm"
              >
                <span>Ouvrir la Fiche</span>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </fieldset>
    </div>
  );
};
