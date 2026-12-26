import type React from "react";
import { useMemo } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Plus,
  Sparkles,
} from "lucide-react";
import type { ResolvedExternalGrant } from "../../../bindings";
import {
  getEffectivePathRank,
  getMageCreationRank2Ability,
  getPathById,
  getPathConflictReason,
  getSpecialistDivineAbilityInfo,
  isHistoricalPath,
} from "../../../engine/compendium";
import type { CharacterSheet, PathData } from "../../../types/cof2";
import {
  getAgeCategoryLabel,
  getAgeCreationBonusPoints,
  getAgeCreationMaxRank,
} from "../../../utils/ageCategories";
import { getPathRankPointCost } from "../../../utils/uiConstants";
import { ActionBadges } from "../../sheet/ActionBadges";
import { ExternalAbilitySelector } from "../../shared/ExternalAbilitySelector";
import { HistoricalRankExtrasSelector } from "../../shared/HistoricalRankExtrasSelector";
import { RankChoiceSelector } from "../../shared/RankChoiceSelector";
import { SourceBadge } from "../../shared/SourceBadge";

interface AgeBonusCapabilitiesPanelProps {
  character: CharacterSheet;
  externalGrants?: ResolvedExternalGrant[];
  onChange: (updated: CharacterSheet) => void;
  eligiblePathIds: string[];
  baseSelectedProfilePaths: string[];
  currentThirdPathId: string;
  hasMageBonus: boolean;
  isHistoricalModeActive?: boolean;
  selectedGeoPathId?: string;
  selectedProPathId?: string;
  isCompagnonProfilesEnabled?: boolean;
  expandedPaths: Record<string, boolean>;
  togglePathPreview: (pathId: string) => void;
  handleRankChoice: (choiceKey: string, optionId: string) => void;
  handleUpdatePartial: (partial: Partial<CharacterSheet>) => void;
}

export const AgeBonusCapabilitiesPanel: React.FC<
  AgeBonusCapabilitiesPanelProps
> = ({
  character,
  externalGrants,
  onChange,
  eligiblePathIds,
  baseSelectedProfilePaths,
  currentThirdPathId,
  hasMageBonus,
  isHistoricalModeActive = false,
  selectedGeoPathId = "",
  selectedProPathId = "",
  isCompagnonProfilesEnabled = false,
  expandedPaths,
  togglePathPreview,
  handleRankChoice,
  handleUpdatePartial,
}) => {
  const ageBonusPoints = getAgeCreationBonusPoints(
    character.startingAgeCategory,
  );
  const maxRank = getAgeCreationMaxRank(character.startingAgeCategory);
  const mageRank2 = getMageCreationRank2Ability(character);
  const specialistInfo = getSpecialistDivineAbilityInfo(character);

  const budget = useMemo(() => {
    const hasDomainOrMageR1 = character.acquiredAbilities.some(
      (a) =>
        a.rank === 1 &&
        (a.pathId === "voie-du-mage" ||
          getPathById(a.pathId)?.type === "domain"),
    );
    const hasRacialR1 = character.acquiredAbilities.some(
      (a) => a.rank === 1 && getPathById(a.pathId)?.type === "racial",
    );
    const baseFreeRank1 = isHistoricalModeActive
      ? hasDomainOrMageR1 && hasRacialR1
        ? 5
        : 4
      : hasDomainOrMageR1 && hasRacialR1
        ? 4
        : 3;
    const mageFree = hasMageBonus ? 1 : 0;
    const totalExpected = baseFreeRank1 + mageFree + ageBonusPoints;
    const totalSpent = character.acquiredAbilities.reduce(
      (sum, a) => sum + getPathRankPointCost(a.pathId, a.rank),
      0,
    );
    const reqProfileCount = isHistoricalModeActive ? 1 : 2;
    const missingProfileR1 = Math.max(
      0,
      reqProfileCount - baseSelectedProfilePaths.length,
    );
    const missingThirdR1 = currentThirdPathId ? 0 : 1;
    const missingGeoR1 = isHistoricalModeActive && !selectedGeoPathId ? 1 : 0;
    const missingProR1 = isHistoricalModeActive && !selectedProPathId ? 1 : 0;
    const missingMageR2 = hasMageBonus && !mageRank2 ? 1 : 0;
    const remaining =
      totalExpected -
      totalSpent -
      missingProfileR1 -
      missingThirdR1 -
      missingGeoR1 -
      missingProR1 -
      missingMageR2;
    const ageSpent = ageBonusPoints - remaining;
    return { totalExpected, totalSpent, remaining, ageSpent };
  }, [
    character.acquiredAbilities,
    hasMageBonus,
    mageRank2,
    baseSelectedProfilePaths.length,
    currentThirdPathId,
    ageBonusPoints,
    isHistoricalModeActive,
    selectedGeoPathId,
    selectedProPathId,
  ]);

  if (ageBonusPoints <= 0) {
    return null;
  }

  const eligiblePaths = eligiblePathIds
    .map((id) => getPathById(id))
    .filter((p): p is PathData => Boolean(p));

  const handleToggleRank = (pathId: string, rank: number) => {
    const isAcquired = character.acquiredAbilities.some(
      (a) => a.pathId === pathId && a.rank === rank,
    );
    const isFixedBaseRank1 =
      rank === 1 &&
      (baseSelectedProfilePaths.includes(pathId) ||
        pathId === currentThirdPathId ||
        (isHistoricalModeActive &&
          (pathId === selectedGeoPathId || pathId === selectedProPathId)));
    const isMageFixedRank2 = rank === 2 && mageRank2?.pathId === pathId;

    if (isFixedBaseRank1 || isMageFixedRank2) {
      return;
    }

    if (isAcquired) {
      const nextAcquired = character.acquiredAbilities.filter(
        (a) => !(a.pathId === pathId && a.rank >= rank),
      );
      const nextSelectedPaths =
        rank === 1
          ? character.selectedPathIds.filter((id) => id !== pathId)
          : character.selectedPathIds;
      const shouldClearDivineReplaced =
        specialistInfo &&
        character.divineAbilityReplacedPathId === pathId &&
        rank <= specialistInfo.rank;
      onChange({
        ...character,
        divineAbilityReplacedPathId: shouldClearDivineReplaced
          ? undefined
          : character.divineAbilityReplacedPathId,
        selectedPathIds: nextSelectedPaths,
        acquiredAbilities: nextAcquired,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const cost = getPathRankPointCost(pathId, rank);
    if (budget.remaining < cost) return;
    const activeIds = new Set([
      ...character.selectedPathIds,
      ...character.acquiredAbilities.map((a) => a.pathId),
    ]);
    if (!activeIds.has(pathId) && getPathConflictReason(pathId, activeIds)) {
      return;
    }
    if (
      rank > 1 &&
      !character.acquiredAbilities.some(
        (a) => a.pathId === pathId && a.rank === rank - 1,
      )
    ) {
      return;
    }

    const nextSelectedPaths = character.selectedPathIds.includes(pathId)
      ? character.selectedPathIds
      : [...character.selectedPathIds, pathId];

    const pathObj = getPathById(pathId);
    const shouldAssignDivineReplaced =
      specialistInfo &&
      !character.divineAbilityReplacedPathId &&
      pathObj?.type === "profile" &&
      rank === specialistInfo.rank;

    onChange({
      ...character,
      divineAbilityReplacedPathId: shouldAssignDivineReplaced
        ? pathId
        : character.divineAbilityReplacedPathId,
      selectedPathIds: nextSelectedPaths,
      acquiredAbilities: [...character.acquiredAbilities, { pathId, rank }],
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="bg-stone-950/80 p-4 rounded-xl border border-sky-800/70 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-800">
        <div className="flex items-center gap-2 flex-wrap">
          <Clock className="w-4 h-4 text-sky-400" />
          <h4 className="font-serif font-bold text-sm text-sky-200">
            Points de Capacité Bonus — Âge{" "}
            {getAgeCategoryLabel(character.startingAgeCategory)}
          </h4>
          <SourceBadge source="atlas" size="md" />
        </div>
        <span
          className={`font-mono text-xs px-2.5 py-0.5 rounded-sm font-bold border ${
            budget.remaining === 0
              ? "bg-emerald-950/80 text-emerald-300 border-emerald-700"
              : budget.remaining > 0
                ? "bg-amber-950/80 text-amber-300 border-amber-700"
                : "bg-red-950/80 text-red-300 border-red-700"
          }`}
        >
          {budget.ageSpent} / {ageBonusPoints} pts dépensés • Rang {maxRank} max
        </span>
      </div>

      <p className="text-xs text-stone-300 leading-relaxed">
        Dépensez vos <strong>+{ageBonusPoints} points de capacité</strong> au
        barème standard (1 pt pour rang 1–2, 2 pts pour rang 3
        {isHistoricalModeActive
          ? ", ou 1 pt quel que soit le rang jusqu’au rang 5 dans vos voies d’historique"
          : ""}
        ) dans vos voies ou pour ouvrir une voie supplémentaire du profil.
        {maxRank >= 3 && (
          <span className="text-sky-300">
            {" "}
            Les capacités de rang 3 restent accessibles dès la création (mais
            toute nouvelle capacité de rang 3 lors des montées de niveau
            attendra le niveau 3).
          </span>
        )}
      </p>

      <div className="space-y-2.5">
        {eligiblePaths.map((pathData) => {
          const isOpened = character.selectedPathIds.includes(pathData.id);
          const isThird = pathData.id === currentThirdPathId;
          const isHistPath = isHistoricalPath(pathData);
          const pathMaxRank = isHistPath ? 5 : maxRank;
          const isExpanded = expandedPaths[`age_${pathData.id}`] ?? false;

          return (
            <div
              key={pathData.id}
              className={`rounded-xl border p-3 transition space-y-2.5 ${
                isOpened
                  ? "bg-stone-900/90 border-sky-800/70"
                  : "bg-stone-900/40 border-stone-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-serif font-bold text-sm text-stone-100">
                    {pathData.name}
                  </span>
                  {isThird ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-950/80 text-amber-300 border border-amber-800 font-mono">
                      3e voie
                    </span>
                  ) : isOpened ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-sky-950/80 text-sky-300 border border-sky-800 font-mono">
                      Ouverte
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-stone-800 text-stone-400 border border-stone-700 font-mono">
                      Non ouverte
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => togglePathPreview(`age_${pathData.id}`)}
                  className="text-[11px] text-stone-400 hover:text-sky-300 flex items-center gap-1 transition"
                >
                  <span>
                    {isExpanded
                      ? "Masquer détails"
                      : `Voir rangs 1–${pathMaxRank}`}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div
                className={`grid grid-cols-1 ${pathMaxRank >= 5 ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-3"} gap-2`}
              >
                {Array.from({ length: pathMaxRank }, (_, i) => i + 1).map(
                  (rank) => {
                    const effective = getEffectivePathRank(
                      character,
                      pathData.id,
                      rank,
                    );
                    const rankObj = effective.rankData;
                    if (!rankObj) return null;

                    const isAcquired = character.acquiredAbilities.some(
                      (a) => a.pathId === pathData.id && a.rank === rank,
                    );
                    const isFixedBase =
                      rank === 1 &&
                      (baseSelectedProfilePaths.includes(pathData.id) ||
                        isThird ||
                        (isHistoricalModeActive &&
                          (pathData.id === selectedGeoPathId ||
                            pathData.id === selectedProPathId)));
                    const isMageFixed =
                      rank === 2 && mageRank2?.pathId === pathData.id;
                    const willAutoDivine =
                      !isAcquired &&
                      Boolean(
                        specialistInfo &&
                          !character.divineAbilityReplacedPathId &&
                          pathData.type === "profile" &&
                          rank === specialistInfo.rank,
                      );
                    const hasPrev =
                      rank === 1 ||
                      character.acquiredAbilities.some(
                        (a) => a.pathId === pathData.id && a.rank === rank - 1,
                      );
                    const cost = getPathRankPointCost(pathData.id, rank);
                    const canAdd =
                      !isAcquired && hasPrev && budget.remaining >= cost;
                    const locked = isFixedBase || isMageFixed;

                    return (
                      <button
                        key={rank}
                        type="button"
                        disabled={locked || (!isAcquired && !canAdd)}
                        onClick={() => handleToggleRank(pathData.id, rank)}
                        className={`p-2.5 rounded-lg border text-left text-xs transition flex flex-col justify-between gap-1 ${
                          isAcquired
                            ? isMageFixed
                              ? "bg-cyan-950/40 border-cyan-500/70 text-cyan-100"
                              : "bg-sky-950/60 border-sky-500 text-sky-100 shadow-xs"
                            : canAdd
                              ? "bg-stone-950/80 border-stone-700 hover:border-sky-500/80 text-stone-200"
                              : "bg-stone-950/40 border-stone-800/70 text-stone-500 opacity-55 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-[11px]">
                            Rang {rank} ({cost} pt{cost > 1 ? "s" : ""})
                          </span>
                          {isFixedBase ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300 font-semibold">
                              <Lock className="w-2.5 h-2.5" />
                              Base
                            </span>
                          ) : isMageFixed ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-cyan-300 font-semibold">
                              <Sparkles className="w-2.5 h-2.5" />
                              Mage
                            </span>
                          ) : effective.isDivineAbility ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300 font-semibold">
                              <Sparkles className="w-2.5 h-2.5" />
                              Divin
                            </span>
                          ) : isAcquired ? (
                            <span className="text-[10px] text-sky-300 font-bold">
                              Acquis ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-stone-400">
                              <Plus className="w-2.5 h-2.5" />
                              {rank === 1 ? "Ouvrir" : "Prendre"}
                            </span>
                          )}
                        </div>
                        <div className="font-medium truncate text-[11px]">
                          {willAutoDivine && specialistInfo
                            ? `${specialistInfo.rankData.title} (Cap. divine)`
                            : rankObj.title}
                        </div>
                      </button>
                    );
                  },
                )}
              </div>

              {/* Choice / External Ability selectors for newly acquired rank >= 2 */}
              {pathData.ranks
                .filter(
                  (r) =>
                    r.rank >= 2 &&
                    r.rank <= pathMaxRank &&
                    character.acquiredAbilities.some(
                      (a) => a.pathId === pathData.id && a.rank === r.rank,
                    ),
                )
                .map((r) => {
                  const effectiveRank =
                    getEffectivePathRank(character, pathData.id, r.rank)
                      .rankData ?? r;
                  const disabledOpts =
                    pathData.id === "voie-de-l-erudit" && r.rank === 3
                      ? [
                          character.pathRankChoices?.["voie-de-l-erudit_1"],
                        ].filter((x): x is string => Boolean(x))
                      : [];
                  return (
                    <div key={`sel_${r.rank}`} className="space-y-2">
                      <ExternalAbilitySelector
                        character={character}
                        pathId={pathData.id}
                        rank={effectiveRank}
                        externalGrants={externalGrants}
                        updateCharacter={handleUpdatePartial}
                        isCompagnonProfilesEnabled={isCompagnonProfilesEnabled}
                      />
                      <RankChoiceSelector
                        character={character}
                        pathId={pathData.id}
                        rank={effectiveRank}
                        onChangeChoice={handleRankChoice}
                        requireExplicitChoice
                        disabledOptionIds={disabledOpts}
                      />
                      <HistoricalRankExtrasSelector
                        character={character}
                        pathId={pathData.id}
                        rankNumber={r.rank}
                        onChangeSpecialTalent={(val) =>
                          handleUpdatePartial({ expertSpecialTalent: val })
                        }
                        onChangeChoice={handleRankChoice}
                      />
                    </div>
                  );
                })}

              {isExpanded && (
                <div className="space-y-1.5 pt-2 border-t border-stone-800/80">
                  {pathData.ranks
                    .filter((r) => r.rank <= pathMaxRank)
                    .map((r) => {
                      const effective = getEffectivePathRank(
                        character,
                        pathData.id,
                        r.rank,
                      );
                      const effRank = effective.rankData ?? r;
                      return (
                        <div
                          key={r.rank}
                          className="p-2 rounded-sm bg-stone-950/60 border border-stone-800/60 text-xs"
                        >
                          <div className="flex items-center gap-2 font-semibold text-stone-200 mb-0.5">
                            <span className="text-sky-300 font-mono">
                              R{r.rank}
                            </span>
                            <span>{effRank.title}</span>
                            {effective.isDivineAbility && (
                              <span className="text-[10px] text-amber-300 font-normal">
                                (Capacité divine)
                              </span>
                            )}
                            <ActionBadges rank={effRank} />
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            {effRank.description}
                          </p>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
