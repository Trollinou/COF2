import type React from "react";
import { useEffect, useState } from "react";
import { AlertTriangle, Shuffle } from "lucide-react";
import {
  canUseVoieDuMage,
  getDeityByDomainPathId,
  getDeityByName,
  getDomainPathForDeity,
  getPathById,
  getPathConflictReason,
  getProfileAllPoolPathIds,
  getProfileById,
  getRacialPathId,
  getSelectedGeoPathId,
  getSelectedProPathId,
  getSpecialistDivineAbilityInfo,
  hasMageCreationBonus,
  isDomainPath,
  isHistoricalGeoPath,
  isHistoricalMode,
  isHistoricalPath,
  isHistoricalProPath,
} from "../../../engine/compendium";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  HumanDiversityChoice,
  PeopleData,
  ProfileData,
} from "../../../types/cof2";
import { SourceBadge } from "../../shared/SourceBadge";
import { AgeBonusCapabilitiesPanel } from "./AgeBonusCapabilitiesPanel";
import { MageBonusRank2Panel } from "./MageBonusRank2Panel";
import { Step4HistoricalSection } from "./Step4HistoricalSection";
import { Step4ReplacementSection } from "./Step4ReplacementSection";
import { WizardProfilePathCard } from "./WizardProfilePathCard";

interface Step4PathsProps {
  character: CharacterSheet;
  computed?: ComputedCharacterStats | null;
  onChange: (updated: CharacterSheet) => void;
  selectedProfile: ProfileData;
  selectedPeople: PeopleData;
  expandedPaths: Record<string, boolean>;
  togglePathPreview: (pathId: string) => void;
  toggleProfilePath: (pathId: string) => void;
  isCompagnonPeoplesEnabled?: boolean;
  isCouronnePeoplesEnabled?: boolean;
  isCompagnonProfilesEnabled?: boolean;
  isCompagnonPriestDomainsEnabled?: boolean;
  isAtlasOptionalPathsEnabled?: boolean;
  isAtlasEvilDeitiesEnabled?: boolean;
  isHistoricalPathsEnabled?: boolean;
  onOpenOptions?: () => void;
}

export const Step4Paths: React.FC<Step4PathsProps> = ({
  character,
  computed,
  onChange,
  selectedProfile,
  selectedPeople,
  expandedPaths,
  togglePathPreview,
  toggleProfilePath,
  isCompagnonPeoplesEnabled = false,
  isCouronnePeoplesEnabled = false,
  isCompagnonProfilesEnabled = false,
  isCompagnonPriestDomainsEnabled = false,
  isAtlasOptionalPathsEnabled = false,
  isAtlasEvilDeitiesEnabled = false,
  isHistoricalPathsEnabled = false,
  onOpenOptions,
}) => {
  const isHist = isHistoricalPathsEnabled || isHistoricalMode(character);
  const requiredProfilePaths = isHist ? 1 : 2;
  const secondaryProfile =
    character.isHybrid && character.secondaryProfileId
      ? getProfileById(character.secondaryProfileId)
      : undefined;
  const isHybrid = Boolean(character.isHybrid && secondaryProfile);
  const allProfilePathIds =
    isHybrid && secondaryProfile
      ? [
          ...getProfileAllPoolPathIds(selectedProfile),
          ...getProfileAllPoolPathIds(secondaryProfile),
        ]
      : getProfileAllPoolPathIds(selectedProfile);

  const selectedProfilePaths = character.selectedPathIds.filter((id) =>
    allProfilePathIds.includes(id),
  );
  const isPriest =
    selectedProfile.id === "pretre" || secondaryProfile?.id === "pretre";
  const isMage = canUseVoieDuMage(character);
  const hasMageBonus = hasMageCreationBonus(character);
  const defaultRacialPathId = getRacialPathId(character.peopleId);
  const defaultRacialPath = getPathById(defaultRacialPathId);

  const rawOptionalPaths = selectedProfile.optionalPaths ?? [];
  const visibleOptionalPaths = isAtlasOptionalPathsEnabled
    ? rawOptionalPaths
    : rawOptionalPaths.filter((pid) => character.selectedPathIds.includes(pid));
  const visibleSecondaryPaths =
    isHybrid && secondaryProfile
      ? getProfileAllPoolPathIds(secondaryProfile).filter((pid) => {
          const isOptionalSecondary =
            secondaryProfile.optionalPaths?.includes(pid) ?? false;
          if (!isOptionalSecondary) return true;
          return (
            isAtlasOptionalPathsEnabled ||
            character.selectedPathIds.includes(pid)
          );
        })
      : [];

  const handleUpdatePartial = (partial: Partial<CharacterSheet>) => {
    onChange({ ...character, ...partial });
  };

  const handleRankChoice = (choiceKey: string, optionId: string) => {
    handleUpdatePartial({
      pathRankChoices: {
        ...character.pathRankChoices,
        [choiceKey]: optionId,
      },
    });
  };

  const handleHumanDiversityChange = (humanDiversity: HumanDiversityChoice) => {
    handleUpdatePartial({ humanDiversity });
  };

  const allowedRacialPathIds =
    selectedPeople.selectableRacialPaths &&
    selectedPeople.selectableRacialPaths.length > 0
      ? selectedPeople.selectableRacialPaths
      : defaultRacialPathId
        ? [defaultRacialPathId]
        : [];
  const isValidThirdPathId = (id: string): boolean =>
    allowedRacialPathIds.includes(id) ||
    (isPriest && isDomainPath(id)) ||
    (isMage && id === "voie-du-mage");

  const explicitThirdPathId =
    character.selectedPathIds.find(isValidThirdPathId) || "";
  const selectedGeoPathId = getSelectedGeoPathId(character) || "";
  const selectedProPathId = getSelectedProPathId(character) || "";
  const preservedHistoricalIds = character.selectedPathIds.filter((id) =>
    isHistoricalPath(id),
  );
  const currentThirdPathId = explicitThirdPathId;
  const isDomainActive = isDomainPath(currentThirdPathId);
  const isVoieDuMageActive = currentThirdPathId === "voie-du-mage";
  const isRacialActive = Boolean(
    currentThirdPathId && !isDomainActive && !isVoieDuMageActive,
  );
  const isReplacementActive = isDomainActive || isVoieDuMageActive;
  const currentThirdPath = currentThirdPathId
    ? getPathById(currentThirdPathId)
    : undefined;
  const currentDeityInfo = currentThirdPathId
    ? getDeityByDomainPathId(currentThirdPathId)
    : character.deity
      ? getDeityByName(character.deity)
      : undefined;
  const specialistInfo = getSpecialistDivineAbilityInfo(character);

  const [domainPending, setDomainPending] = useState(false);

  useEffect(() => {
    if (
      isPriest &&
      !isCompagnonPriestDomainsEnabled &&
      !isMage &&
      !currentThirdPathId &&
      !domainPending &&
      !character.deity &&
      defaultRacialPathId &&
      !selectedPeople.selectableRacialPaths?.length
    ) {
      handleSelectRacial(defaultRacialPathId);
    }
  });

  const handleSelectDomain = (deityName: string) => {
    if (!deityName) return;
    const dPath = getDomainPathForDeity(deityName);
    if (!dPath) return;

    const nextSelected = [
      ...selectedProfilePaths,
      dPath.id,
      ...preservedHistoricalIds,
    ];
    const nextAcquired = character.acquiredAbilities.filter(
      (a) =>
        selectedProfilePaths.includes(a.pathId) ||
        isHistoricalPath(a.pathId) ||
        a.pathId === defaultRacialPathId,
    );
    if (
      defaultRacialPathId &&
      !nextAcquired.some(
        (a) => a.pathId === defaultRacialPathId && a.rank === 1,
      )
    ) {
      nextAcquired.push({ pathId: defaultRacialPathId, rank: 1 });
    }
    if (!nextAcquired.some((a) => a.pathId === dPath.id && a.rank === 1)) {
      nextAcquired.push({ pathId: dPath.id, rank: 1 });
    }

    setDomainPending(false);
    onChange({
      ...character,
      deity: deityName,
      divineAbilityReplacedPathId: undefined,
      selectedPathIds: nextSelected,
      acquiredAbilities: nextAcquired,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectDeity = (deityName: string) => {
    if (!deityName) return;
    const deity = getDeityByName(deityName);
    if (!deity) return;

    if (isCompagnonPriestDomainsEnabled && deity.domainPathId) {
      handleSelectDomain(deity.name);
      return;
    }

    const rId =
      isRacialActive && currentThirdPathId
        ? currentThirdPathId
        : !selectedPeople.selectableRacialPaths?.length
          ? defaultRacialPathId
          : "";

    const nextSelected = rId
      ? [...selectedProfilePaths, rId, ...preservedHistoricalIds]
      : [...selectedProfilePaths, ...preservedHistoricalIds];
    const nextAcquired = character.acquiredAbilities.filter(
      (a) =>
        selectedProfilePaths.includes(a.pathId) ||
        isHistoricalPath(a.pathId) ||
        (rId && a.pathId === rId),
    );
    if (rId && !nextAcquired.some((a) => a.pathId === rId && a.rank === 1)) {
      nextAcquired.push({ pathId: rId, rank: 1 });
    }

    const divineRank = deity.divineAbility.rank;
    let nextReplaced: string | undefined;
    if (divineRank === 1) {
      if (
        character.divineAbilityReplacedPathId &&
        selectedProfilePaths.includes(character.divineAbilityReplacedPathId)
      ) {
        nextReplaced = character.divineAbilityReplacedPathId;
      }
    } else {
      const matchingRankProfilePath = nextAcquired.find(
        (a) => a.rank === divineRank && selectedProfilePaths.includes(a.pathId),
      )?.pathId;
      nextReplaced = matchingRankProfilePath;
    }

    setDomainPending(false);
    onChange({
      ...character,
      deity: deity.name,
      divineAbilityReplacedPathId: nextReplaced,
      selectedPathIds: nextSelected,
      acquiredAbilities: nextAcquired,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectDivineReplacedPath = (pathId: string) => {
    onChange({
      ...character,
      divineAbilityReplacedPathId: pathId,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectVoieDuMage = () => {
    setDomainPending(false);
    const nextSelected = [
      ...selectedProfilePaths,
      "voie-du-mage",
      ...preservedHistoricalIds,
    ];
    const nextAcquired = character.acquiredAbilities.filter(
      (a) =>
        selectedProfilePaths.includes(a.pathId) ||
        isHistoricalPath(a.pathId) ||
        a.pathId === defaultRacialPathId,
    );
    if (
      defaultRacialPathId &&
      !nextAcquired.some(
        (a) => a.pathId === defaultRacialPathId && a.rank === 1,
      )
    ) {
      nextAcquired.push({ pathId: defaultRacialPathId, rank: 1 });
    }
    if (
      !nextAcquired.some((a) => a.pathId === "voie-du-mage" && a.rank === 1)
    ) {
      nextAcquired.push({ pathId: "voie-du-mage", rank: 1 });
    }

    onChange({
      ...character,
      selectedPathIds: nextSelected,
      acquiredAbilities: nextAcquired,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectRacial = (targetRacialId?: string) => {
    setDomainPending(false);
    const rId = targetRacialId || defaultRacialPathId;
    if (!rId) return;

    const nextSelected = [
      ...selectedProfilePaths,
      rId,
      ...preservedHistoricalIds,
    ];
    const nextAcquired = character.acquiredAbilities.filter(
      (a) =>
        selectedProfilePaths.includes(a.pathId) ||
        isHistoricalPath(a.pathId) ||
        a.pathId === rId,
    );
    if (!nextAcquired.some((a) => a.pathId === rId && a.rank === 1)) {
      nextAcquired.push({ pathId: rId, rank: 1 });
    }

    onChange({
      ...character,
      deity: undefined,
      divineAbilityReplacedPathId: undefined,
      selectedPathIds: nextSelected,
      acquiredAbilities: nextAcquired,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectHistoricalPath = (pathId: string, kind: "geo" | "pro") => {
    const isSameKind =
      kind === "geo" ? isHistoricalGeoPath : isHistoricalProPath;
    const oldIds = character.selectedPathIds.filter((id) => isSameKind(id));
    const nextSelected = [
      ...character.selectedPathIds.filter((id) => !isSameKind(id)),
      pathId,
    ];
    const nextAcquired = character.acquiredAbilities.filter(
      (a) => !isSameKind(a.pathId),
    );
    nextAcquired.push({ pathId, rank: 1 });

    const nextChoices = { ...character.pathRankChoices };
    for (const oldId of oldIds) {
      for (const k of Object.keys(nextChoices)) {
        if (k.startsWith(`${oldId}_`)) {
          delete nextChoices[k];
        }
      }
    }

    onChange({
      ...character,
      selectedPathIds: nextSelected,
      acquiredAbilities: nextAcquired,
      pathRankChoices: nextChoices,
      expertProfession:
        kind === "pro" && pathId !== "voie-de-l-expert-professionnel"
          ? undefined
          : character.expertProfession,
      expertSpecialTalent:
        kind === "pro" && pathId !== "voie-de-l-expert-professionnel"
          ? undefined
          : character.expertSpecialTalent,
      updatedAt: new Date().toISOString(),
    });
  };

  const activePathIds = new Set<string>([
    ...character.selectedPathIds,
    ...character.acquiredAbilities.map((a) => a.pathId),
  ]);

  const renderPathCard = (
    pathId: string,
    options?: { isOptional?: boolean; variant?: "amber" | "purple" },
  ) => {
    const pathData = getPathById(pathId);
    if (!pathData) return null;

    const isSelected = selectedProfilePaths.includes(pathId);
    const lockedReason = !isSelected
      ? getPathConflictReason(pathId, activePathIds)
      : null;
    const divineReplacement =
      isSelected &&
      specialistInfo &&
      specialistInfo.rank === 1 &&
      specialistInfo.replacedPathId === pathId
        ? {
            deityName: specialistInfo.deity.name,
            rankData: specialistInfo.rankData,
            sourcePathName: specialistInfo.sourcePathName,
          }
        : null;

    return (
      <WizardProfilePathCard
        key={pathId}
        pathData={pathData}
        character={character}
        externalGrants={computed?.externalGrants}
        isSelected={isSelected}
        isExpanded={expandedPaths[pathId] ?? false}
        isOptional={options?.isOptional}
        lockedReason={lockedReason}
        divineReplacement={divineReplacement}
        variant={options?.variant}
        togglePathPreview={togglePathPreview}
        toggleProfilePath={toggleProfilePath}
        handleUpdatePartial={handleUpdatePartial}
        handleRankChoice={handleRankChoice}
      />
    );
  };

  const baseSelectedProfilePaths = selectedProfilePaths.slice(
    0,
    requiredProfilePaths,
  );
  const ageBonusExtraPathsCount = Math.max(
    0,
    selectedProfilePaths.length - requiredProfilePaths,
  );
  const ageEligiblePathIds = Array.from(
    new Set([
      ...selectedProfile.paths,
      ...visibleOptionalPaths,
      ...visibleSecondaryPaths,
      ...(selectedGeoPathId ? [selectedGeoPathId] : []),
      ...(selectedProPathId ? [selectedProPathId] : []),
      ...(currentThirdPathId ? [currentThirdPathId] : []),
    ]),
  ).filter(
    (pid) =>
      activePathIds.has(pid) ||
      getPathConflictReason(pid, activePathIds) === null,
  );

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-6 shadow-sm space-y-6">
      <div className="border-b border-stone-800 pb-4">
        <h3 className="font-serif font-bold text-lg text-amber-200">
          Étape 4 : Voies & Capacités de Départ (Niveau 1)
        </h3>
        <p className="text-xs text-stone-400">
          {isHist ? (
            <>
              En mode <strong>Voies d&apos;historique (Atlas)</strong>, votre
              héros démarre au rang 1 avec sa voie de peuple,{" "}
              <strong>1 voie d&apos;origine géographique</strong>,{" "}
              <strong>1 voie professionnelle</strong> et{" "}
              <strong>1 voie de profil</strong>.
            </>
          ) : (
            <>
              Consultez le contenu détaillé des 5 voies de votre profil et
              choisissez les <strong>2 voies de départ</strong> pour votre
              héros. Le rang 1 de chaque voie choisie ainsi que votre voie de
              peuple sont immédiatement acquis !
            </>
          )}
        </p>
      </div>

      {/* Racial / Domain / Voie du Mage Path Section (Top of Step 4 for all profiles) */}
      <Step4ReplacementSection
        character={character}
        externalGrants={computed?.externalGrants}
        onChange={onChange}
        selectedPeople={selectedPeople}
        isPriest={isPriest}
        isMage={isMage}
        isRacialActive={isRacialActive}
        isDomainActive={isDomainActive}
        isVoieDuMageActive={isVoieDuMageActive}
        isReplacementActive={isReplacementActive}
        domainPending={domainPending}
        setDomainPending={setDomainPending}
        currentThirdPath={currentThirdPath}
        currentThirdPathId={currentThirdPathId}
        defaultRacialPath={defaultRacialPath}
        currentDeityInfo={currentDeityInfo}
        specialistInfo={specialistInfo}
        expandedPaths={expandedPaths}
        togglePathPreview={togglePathPreview}
        handleSelectRacial={handleSelectRacial}
        handleSelectDeity={handleSelectDeity}
        handleSelectDivineReplacedPath={handleSelectDivineReplacedPath}
        handleSelectVoieDuMage={handleSelectVoieDuMage}
        handleRankChoice={handleRankChoice}
        handleHumanDiversityChange={handleHumanDiversityChange}
        selectedProfilePaths={selectedProfilePaths}
        handleUpdatePartial={handleUpdatePartial}
        isCompagnonPeoplesEnabled={isCompagnonPeoplesEnabled}
        isCouronnePeoplesEnabled={isCouronnePeoplesEnabled}
        isCompagnonPriestDomainsEnabled={isCompagnonPriestDomainsEnabled}
        isAtlasEvilDeitiesEnabled={isAtlasEvilDeitiesEnabled}
        onOpenOptions={onOpenOptions}
      />

      {/* Historical Paths Section (Atlas) */}
      {isHist && (
        <Step4HistoricalSection
          character={character}
          selectedGeoPathId={selectedGeoPathId}
          selectedProPathId={selectedProPathId}
          expandedPaths={expandedPaths}
          togglePathPreview={togglePathPreview}
          onSelectGeoPath={(id) => handleSelectHistoricalPath(id, "geo")}
          onSelectProPath={(id) => handleSelectHistoricalPath(id, "pro")}
          handleRankChoice={handleRankChoice}
          handleUpdatePartial={handleUpdatePartial}
        />
      )}

      {/* Counter Bar */}
      <div className="flex items-center justify-between bg-stone-950 p-3.5 rounded-xl border border-stone-800">
        <div className="flex items-center space-x-3 text-xs text-stone-300">
          <span>Voies de profil sélectionnées :</span>
          <strong
            className={`font-mono text-sm px-2 py-0.5 rounded-sm ${
              selectedProfilePaths.length >= requiredProfilePaths
                ? "bg-amber-950/80 text-amber-300 border border-amber-800/80"
                : "bg-stone-800 text-stone-300 border border-stone-700"
            }`}
          >
            {Math.min(selectedProfilePaths.length, requiredProfilePaths)} /{" "}
            {requiredProfilePaths}
          </strong>
          {ageBonusExtraPathsCount > 0 && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-sky-950/80 text-sky-300 border border-sky-800">
              +{ageBonusExtraPathsCount} via Âge
            </span>
          )}
          {selectedProfilePaths.length < requiredProfilePaths && (
            <span className="text-amber-400 font-medium">
              (Choisissez encore{" "}
              {requiredProfilePaths - selectedProfilePaths.length} voie
              {requiredProfilePaths - selectedProfilePaths.length > 1
                ? "s"
                : ""}
              )
            </span>
          )}
        </div>
        <div className="text-xs text-stone-400">
          Cliquez sur une carte pour lire tous ses rangs et faire votre choix.
        </div>
      </div>

      {/* The 5 Profile Paths as Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-serif font-semibold text-sm text-amber-300 uppercase tracking-wider">
            {isHybrid
              ? `Voies du profil principal (${selectedProfile.name}) :`
              : `Les 5 Voies du profil ${selectedProfile.name} :`}
          </h4>
          {isHybrid && (
            <span className="text-[10px] bg-amber-950/80 text-amber-300 px-2 py-0.5 rounded-sm border border-amber-800 uppercase font-semibold">
              Profil Principal
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {selectedProfile.paths.map((pathId) => renderPathCard(pathId))}
        </div>

        {visibleOptionalPaths.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-stone-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h4 className="font-serif font-semibold text-sm text-sky-300 uppercase tracking-wider">
                  Voies supplémentaires — {selectedProfile.name} :
                </h4>
                <SourceBadge source="atlas" size="md" />
              </div>
              <span className="text-[11px] text-stone-400">
                {selectedProfile.id === "pretre"
                  ? "Prêtre maléfique : remplace la Voie des soins dès le niveau 1."
                  : "Peut remplacer une des 5 voies habituelles dès le niveau 1."}
              </span>
            </div>
            {!isAtlasOptionalPathsEnabled && (
              <div className="bg-sky-950/30 border border-sky-700/60 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 text-sky-200">
                  <AlertTriangle className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    Cette règle optionnelle (Atlas) est désactivée dans les
                    Options, mais votre sélection existante est conservée.
                  </span>
                </span>
                {onOpenOptions && (
                  <button
                    type="button"
                    onClick={onOpenOptions}
                    className="px-2.5 py-1 rounded-sm bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] transition shrink-0"
                  >
                    Ouvrir Options
                  </button>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {visibleOptionalPaths.map((pathId) =>
                renderPathCard(pathId, { isOptional: true }),
              )}
            </div>
          </div>
        )}
      </div>

      {/* Secondary Profile Paths for Hybrid Characters */}
      {isHybrid && secondaryProfile && (
        <div className="space-y-4 pt-4 border-t border-stone-800">
          <div className="flex items-center justify-between">
            <h4 className="font-serif font-semibold text-sm text-purple-300 uppercase tracking-wider flex items-center space-x-2">
              <Shuffle className="w-4 h-4 text-purple-400" />
              <span>
                Voies du profil secondaire ({secondaryProfile.name}) :
              </span>
            </h4>
            <span className="text-[10px] bg-purple-950/80 text-purple-300 px-2 py-0.5 rounded-sm border border-purple-800 uppercase font-semibold">
              Profil Secondaire
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {visibleSecondaryPaths.map((pathId) =>
              renderPathCard(pathId, {
                variant: "purple",
                isOptional: secondaryProfile.optionalPaths?.includes(pathId),
              }),
            )}
          </div>
        </div>
      )}

      {/* Mage Family Bonus Rank 2 Capability at Level 1 */}
      {hasMageBonus && (
        <MageBonusRank2Panel
          character={character}
          onChange={onChange}
          selectedProfilePaths={baseSelectedProfilePaths}
          isVoieDuMageActive={isVoieDuMageActive}
        />
      )}

      {/* Variable Starting Age Bonus Capability Points (Atlas) */}
      <AgeBonusCapabilitiesPanel
        character={character}
        externalGrants={computed?.externalGrants}
        onChange={onChange}
        eligiblePathIds={ageEligiblePathIds}
        baseSelectedProfilePaths={baseSelectedProfilePaths}
        currentThirdPathId={currentThirdPathId}
        hasMageBonus={hasMageBonus}
        isHistoricalModeActive={isHist}
        selectedGeoPathId={selectedGeoPathId}
        selectedProPathId={selectedProPathId}
        isCompagnonProfilesEnabled={isCompagnonProfilesEnabled}
        expandedPaths={expandedPaths}
        togglePathPreview={togglePathPreview}
        handleRankChoice={handleRankChoice}
        handleUpdatePartial={handleUpdatePartial}
      />
    </div>
  );
};
