import type React from "react";
import type { ResolvedExternalGrant } from "../../bindings";
import {
  getEffectivePathRank,
  isHistoricalGeoPath,
  isHistoricalProPath,
  type SpecialistDivineAbilityInfo,
} from "../../engine/compendium";
import type {
  ActionRank,
  CharacterSheet,
  PathData,
  ScalingDieInfo,
} from "../../types/cof2";
import {
  getPathRankLevelRequirement,
  getPathRankPointCost,
} from "../../utils/uiConstants";
import {
  ChevronDown,
  ChevronUp,
  Check,
  Lock,
  Trash2,
  Sparkles,
} from "lucide-react";
import { ActionBadges } from "../sheet/ActionBadges";
import { CompanionCard } from "../sheet/CompanionCard";
import { ExternalAbilitySelector } from "../shared/ExternalAbilitySelector";
import { HistoricalRankExtrasSelector } from "../shared/HistoricalRankExtrasSelector";
import { RankChoiceSelector } from "../shared/RankChoiceSelector";
import { ScalingDiceText } from "../shared/ScalingDiceText";

interface LevelUpPathCardProps {
  pathData: PathData;
  character: CharacterSheet;
  draftCharacter?: CharacterSheet;
  externalGrants?: ResolvedExternalGrant[];
  scalingDie?: ScalingDieInfo | null;
  acquired: Array<{ pathId: string; rank: number }>;
  newLevel: number;
  pointsToSpend: number;
  lockedReason?: string | null;
  draftDivineReplacedPathId?: string | null;
  specialistInfo?: SpecialistDivineAbilityInfo | null;
  onToggleAbility: (pathId: string, rank: number) => void;
  onChangeRankChoice?: (choiceKey: string, optionId: string) => void;
  onUpdateExternalChoices?: (partial: Partial<CharacterSheet>) => void;
  isPrestige?: boolean;
  onRemovePrestige?: (pathId: string) => void;
  canRemovePrestige?: boolean;
  isHybrid?: boolean;
  onRemoveHybrid?: (pathId: string) => void;
  canRemoveHybrid?: boolean;
  isCompagnonProfilesEnabled?: boolean;
  replacedRacial?: { path: PathData; rank1: ActionRank } | null;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

export const LevelUpPathCard: React.FC<LevelUpPathCardProps> = ({
  pathData,
  character,
  draftCharacter,
  externalGrants,
  scalingDie,
  acquired,
  newLevel,
  pointsToSpend,
  lockedReason = null,
  draftDivineReplacedPathId = null,
  specialistInfo = null,
  onToggleAbility,
  onChangeRankChoice,
  onUpdateExternalChoices,
  isPrestige = false,
  onRemovePrestige,
  canRemovePrestige = false,
  isHybrid = false,
  onRemoveHybrid,
  canRemoveHybrid = false,
  isCompagnonProfilesEnabled = false,
  replacedRacial,
  expanded = false,
  onToggleExpand,
}) => {
  const minRank = pathData.ranks[0]?.rank || 1;
  const acquiredCount = pathData.ranks.filter((r) =>
    acquired.some((a) => a.pathId === pathData.id && a.rank === r.rank),
  ).length;
  const isLocked = Boolean(lockedReason) && acquiredCount === 0;

  return (
    <div
      className={`rounded-xl border transition overflow-hidden shadow-xs ${
        isPrestige
          ? "bg-purple-950/20 border-purple-800/60"
          : isLocked
            ? "bg-stone-950/35 border-stone-800/60 opacity-65"
            : acquiredCount > 0
              ? "bg-stone-950/80 border-amber-900/40"
              : "bg-stone-950/40 border-stone-800 hover:border-stone-700"
      }`}
    >
      {/* Path Header */}
      <div className="p-3 bg-stone-900/60 border-b border-stone-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="flex items-center space-x-2 flex-wrap gap-y-1 cursor-pointer flex-1 text-left"
        >
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
          )}

          <span
            className={`font-serif font-bold text-sm ${
              isPrestige ? "text-purple-200" : "text-amber-200"
            }`}
          >
            {pathData.name}
          </span>

          <span
            className={`text-[10px] uppercase px-1.5 py-0.5 rounded-sm font-medium ${
              isPrestige
                ? "bg-purple-900/70 text-purple-200 border border-purple-700/60"
                : isHybrid
                  ? "bg-indigo-950 text-indigo-300 border border-indigo-800"
                  : pathData.id === "voie-du-mage"
                    ? "bg-cyan-950 text-cyan-300 border border-cyan-800"
                    : isHistoricalGeoPath(pathData)
                      ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                      : isHistoricalProPath(pathData)
                        ? "bg-indigo-950 text-indigo-300 border border-indigo-800"
                        : pathData.type === "domain"
                          ? "bg-amber-950 text-amber-300 border border-amber-800"
                          : pathData.type === "racial"
                            ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                            : "bg-stone-800 text-stone-400"
            }`}
          >
            {isPrestige
              ? "Voie de Prestige"
              : isHybrid
                ? "Voie Hybride"
                : pathData.id === "voie-du-mage"
                  ? "Voie du Mage"
                  : isHistoricalGeoPath(pathData)
                    ? "Origine Géographique"
                    : isHistoricalProPath(pathData)
                      ? "Voie Professionnelle"
                      : pathData.type === "domain"
                        ? "Voie de Domaine"
                        : pathData.type === "racial"
                          ? "Voie de Peuple"
                          : "Voie de Profil"}
          </span>

          <span
            className={`text-[10px] px-2 py-0.5 rounded-sm ${
              acquiredCount > 0
                ? isPrestige
                  ? "bg-purple-950 text-purple-300 border border-purple-800"
                  : "bg-amber-950 text-amber-300 border border-amber-800"
                : "bg-stone-900 text-stone-500 border border-stone-800"
            }`}
          >
            {acquiredCount > 0
              ? `${acquiredCount} rang(s) acquis`
              : "Non ouverte (0 rang)"}
          </span>

          {isLocked && (
            <span className="inline-flex items-center gap-1 text-[10px] bg-rose-950/70 text-rose-300 border border-rose-800/70 px-1.5 py-0.5 rounded-sm font-semibold uppercase">
              <Lock className="w-3 h-3" />
              Incompatible
            </span>
          )}
        </button>

        <div className="flex items-center space-x-2">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="text-xs text-stone-400 hover:text-amber-300 px-2.5 py-1 rounded-sm bg-stone-900 hover:bg-stone-800 border border-stone-700 transition"
            >
              {expanded ? "Masquer détails" : "Détails des rangs"}
            </button>
          )}

          {((canRemovePrestige && onRemovePrestige) ||
            (canRemoveHybrid && onRemoveHybrid)) && (
            <button
              type="button"
              onClick={() =>
                (canRemovePrestige ? onRemovePrestige : onRemoveHybrid)?.(
                  pathData.id,
                )
              }
              className="text-stone-400 hover:text-rose-400 p-1.5 rounded-sm hover:bg-stone-800 transition"
              title={
                canRemovePrestige
                  ? "Retirer cette voie de prestige"
                  : "Retirer cette voie hybride"
              }
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Replaced racial path reminder for Domain or Voie du Mage */}
      {replacedRacial && (
        <div className="mx-3 mt-2 text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-1.5 rounded-lg flex items-center space-x-1.5">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="flex items-center space-x-1.5 flex-wrap">
            <span>
              Rappel : <strong>{replacedRacial.path.name}</strong> •{" "}
              <em>« {replacedRacial.rank1.title} »</em>
            </span>
            <ActionBadges rank={replacedRacial.rank1} compact />
          </span>
        </div>
      )}

      {isLocked && lockedReason && (
        <div className="mx-3 mt-2 text-[11px] text-rose-300 bg-rose-950/40 border border-rose-800/50 px-2.5 py-1.5 rounded-lg flex items-center space-x-1.5">
          <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>{lockedReason}</span>
        </div>
      )}

      {/* Quick Rank Selector Buttons */}
      <div className="p-3">
        <div className="grid grid-cols-5 gap-2">
          {pathData.ranks.map((r) => {
            const isPrior = character.acquiredAbilities.some(
              (a) => a.pathId === pathData.id && a.rank === r.rank,
            );
            const isSelectedNow = acquired.some(
              (a) => a.pathId === pathData.id && a.rank === r.rank,
            );
            const cost = getPathRankPointCost(pathData.id, r.rank);
            const reqLevel = getPathRankLevelRequirement(pathData.id, r.rank);
            const levelBlocked = newLevel < reqLevel;
            const prevMissing =
              r.rank > minRank &&
              !acquired.some(
                (a) => a.pathId === pathData.id && a.rank === r.rank - 1,
              );
            const notEnoughPoints = !isSelectedNow && pointsToSpend < cost;
            const activeChar = draftCharacter || character;
            const effective = getEffectivePathRank(
              activeChar,
              pathData.id,
              r.rank,
            );
            const effRank = effective.rankData ?? r;
            const willAutoDivine =
              !isPrior &&
              !isSelectedNow &&
              Boolean(
                specialistInfo &&
                  !draftDivineReplacedPathId &&
                  pathData.type === "profile" &&
                  r.rank === specialistInfo.rank,
              );
            const displayTitle =
              willAutoDivine && specialistInfo
                ? specialistInfo.rankData.title
                : effRank.title;

            return (
              <button
                type="button"
                key={r.rank}
                disabled={
                  isLocked ||
                  isPrior ||
                  levelBlocked ||
                  prevMissing ||
                  notEnoughPoints
                }
                onClick={() => onToggleAbility(pathData.id, r.rank)}
                className={`p-2 rounded-lg border text-center transition flex flex-col items-center justify-between min-h-[64px] ${
                  isPrior
                    ? "bg-stone-900/60 border-stone-800 text-stone-500 cursor-not-allowed"
                    : isLocked
                      ? "bg-stone-950/40 border-stone-800/60 text-stone-600 cursor-not-allowed opacity-60"
                      : isSelectedNow
                        ? isPrestige
                          ? "bg-purple-600 border-purple-500 text-white font-bold shadow-md ring-1 ring-purple-400"
                          : "bg-amber-600 border-amber-500 text-stone-950 font-bold shadow-md ring-1 ring-amber-400"
                        : levelBlocked
                          ? "bg-stone-950/40 border-stone-800/60 text-stone-600 cursor-not-allowed opacity-60"
                          : prevMissing
                            ? "bg-stone-950/50 border-stone-800 text-stone-600 cursor-not-allowed opacity-75"
                            : notEnoughPoints
                              ? "bg-stone-900/80 border-stone-800 text-stone-500 cursor-not-allowed opacity-75"
                              : isPrestige
                                ? "bg-stone-900 border-purple-800/60 text-purple-200 hover:border-purple-500 hover:bg-stone-800"
                                : "bg-stone-900 border-stone-800 text-stone-300 hover:border-amber-600 hover:bg-stone-800"
                }`}
                title={
                  isPrior
                    ? "Déjà acquis"
                    : isLocked && lockedReason
                      ? lockedReason
                      : isSelectedNow
                        ? "Cliquer pour désapprendre et récupérer les points"
                        : levelBlocked
                          ? `Niveau ${reqLevel} requis`
                          : prevMissing
                            ? `Nécessite le rang ${r.rank - 1}`
                            : notEnoughPoints
                              ? `Coûte ${cost} pt (${pointsToSpend} disponible)`
                              : willAutoDivine && specialistInfo
                                ? `Capacité divine (${specialistInfo.deity.name}) : remplacera « ${r.title} »`
                                : `Cliquer pour acquérir le rang ${r.rank} (${cost} pt)`
                }
              >
                <span className="font-mono text-xs font-bold flex items-center space-x-1">
                  <span>Rang {r.rank}</span>
                  {(isPrior || isSelectedNow) && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </span>
                <span className="text-[10px] font-medium line-clamp-1 px-1">
                  {displayTitle}
                </span>
                <span className="text-[9px] opacity-80 font-mono">
                  {isPrior
                    ? effective.isDivineAbility
                      ? "Divin ✓"
                      : "Acquis"
                    : isLocked
                      ? "Verrouillée"
                      : isSelectedNow
                        ? effective.isDivineAbility
                          ? "Divin ✓"
                          : "Choisi ✓"
                        : willAutoDivine
                          ? `Divin • ${cost} pt`
                          : levelBlocked
                            ? `Niv. ${reqLevel}`
                            : prevMissing
                              ? `R.${r.rank - 1} req.`
                              : `${cost} pt`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expanded Detailed Ranks List (Matches Wizard Step 5) */}
      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-stone-800/80 space-y-2 bg-stone-900/40">
          {pathData.ranks.map((r) => {
            const isPrior = character.acquiredAbilities.some(
              (a) => a.pathId === pathData.id && a.rank === r.rank,
            );
            const isSelectedNow = acquired.some(
              (a) => a.pathId === pathData.id && a.rank === r.rank,
            );
            const cost = getPathRankPointCost(pathData.id, r.rank);
            const reqLevel = getPathRankLevelRequirement(pathData.id, r.rank);
            const levelBlocked = newLevel < reqLevel;
            const prevMissing =
              r.rank > minRank &&
              !acquired.some(
                (a) => a.pathId === pathData.id && a.rank === r.rank - 1,
              );
            const notEnoughPoints = !isSelectedNow && pointsToSpend < cost;
            const activeChar = draftCharacter || character;
            const effective = getEffectivePathRank(
              activeChar,
              pathData.id,
              r.rank,
            );
            const willAutoDivine =
              !isPrior &&
              !isSelectedNow &&
              Boolean(
                specialistInfo &&
                  !draftDivineReplacedPathId &&
                  pathData.type === "profile" &&
                  r.rank === specialistInfo.rank,
              );
            const displayRank =
              willAutoDivine && specialistInfo
                ? specialistInfo.rankData
                : (effective.rankData ?? r);

            return (
              <div
                key={r.rank}
                className={`p-3 rounded-lg border text-xs space-y-1.5 transition ${
                  isPrior
                    ? "bg-stone-900/40 border-stone-800/60 opacity-80"
                    : isSelectedNow
                      ? isPrestige
                        ? "bg-purple-950/40 border-purple-700/80 shadow-sm"
                        : "bg-amber-950/40 border-amber-700/80 shadow-sm"
                      : "bg-stone-900/60 border-stone-800/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                    <span
                      className={`w-5 h-5 rounded-full text-xs font-mono font-bold flex items-center justify-center ${
                        isPrior
                          ? "bg-stone-800 text-stone-400"
                          : isSelectedNow
                            ? isPrestige
                              ? "bg-purple-500 text-stone-950"
                              : "bg-amber-500 text-stone-950"
                            : "bg-stone-800 text-stone-300"
                      }`}
                    >
                      {r.rank}
                    </span>
                    <span className="font-semibold text-stone-100 text-sm">
                      {displayRank.title}
                    </span>
                    {(effective.isDivineAbility || willAutoDivine) &&
                      specialistInfo && (
                        <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-700/70 px-1.5 py-0.5 rounded-sm font-semibold">
                          {effective.isDivineAbility
                            ? `Capacité divine (${specialistInfo.deity.name})`
                            : `Sera remplacé par Capacité divine (${specialistInfo.deity.name})`}
                        </span>
                      )}
                    <ActionBadges rank={displayRank} />
                  </div>

                  {/* Actions & Status inside detail row */}
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] font-mono text-stone-400">
                      Niv. {reqLevel} • Coût: {cost} pt
                    </span>

                    {isPrior ? (
                      <span className="px-2 py-0.5 rounded-sm bg-stone-800 text-stone-400 text-[11px] font-medium">
                        Déjà acquis
                      </span>
                    ) : isLocked ? (
                      <span
                        className="px-2 py-0.5 rounded-sm bg-stone-900 border border-stone-800 text-rose-400/80 text-[11px]"
                        title={lockedReason ?? undefined}
                      >
                        Verrouillée
                      </span>
                    ) : isSelectedNow ? (
                      <button
                        type="button"
                        onClick={() => onToggleAbility(pathData.id, r.rank)}
                        className="px-2.5 py-1 rounded-sm bg-rose-900/80 hover:bg-rose-800 text-rose-200 text-[11px] font-bold border border-rose-700/60 transition shadow-sm flex items-center space-x-1"
                      >
                        <span>Désapprendre (+{cost} pt)</span>
                      </button>
                    ) : levelBlocked ? (
                      <span className="px-2 py-0.5 rounded-sm bg-stone-900 border border-stone-800 text-stone-500 text-[11px]">
                        Niveau {reqLevel} requis
                      </span>
                    ) : prevMissing ? (
                      <span className="px-2 py-0.5 rounded-sm bg-stone-900 border border-stone-800 text-stone-500 text-[11px]">
                        Rang {r.rank - 1} requis
                      </span>
                    ) : notEnoughPoints ? (
                      <span className="px-2 py-0.5 rounded-sm bg-stone-900 border border-stone-800 text-amber-500/80 text-[11px]">
                        {cost} pt requis
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleAbility(pathData.id, r.rank)}
                        className={`px-3 py-1 rounded-sm text-[11px] font-bold transition shadow-sm ${
                          isPrestige
                            ? "bg-purple-600 hover:bg-purple-500 text-white"
                            : "bg-amber-600 hover:bg-amber-500 text-stone-950"
                        }`}
                      >
                        Apprendre ({cost} pt)
                      </button>
                    )}
                  </div>
                </div>

                {(effective.isDivineAbility || willAutoDivine) && (
                  <p className="text-[10px] text-amber-300/80 pl-7">
                    Remplace « {r.title} »
                  </p>
                )}

                <p className="text-stone-300 pl-7 leading-relaxed whitespace-pre-line text-[11px]">
                  <ScalingDiceText
                    text={displayRank.description}
                    scalingDie={scalingDie}
                    disabled={Boolean(displayRank.scalingDieTargetIndexed)}
                  />
                </p>

                {displayRank.companions &&
                  displayRank.companions.length > 0 && (
                    <div className="pl-7 space-y-2 mt-2">
                      {displayRank.companions.length > 1 &&
                      (isPrior || isSelectedNow)
                        ? (() => {
                            const choiceKey = `${pathData.id}_${r.rank}`;
                            const chosenName =
                              activeChar.pathRankChoices?.[choiceKey];
                            const selectedComp =
                              displayRank.companions.find(
                                (c) => c.name === chosenName,
                              ) || displayRank.companions[0];
                            return (
                              <>
                                <div className="p-2.5 bg-stone-900 border border-amber-800/50 rounded-lg space-y-1.5">
                                  <div className="text-[11px] font-semibold text-amber-300 flex items-center space-x-1">
                                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                                    <span>Familier acquis :</span>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {displayRank.companions.map((comp) => {
                                      const isChosen =
                                        selectedComp.name === comp.name;
                                      return (
                                        <button
                                          key={comp.name}
                                          type="button"
                                          onClick={() =>
                                            onChangeRankChoice?.(
                                              choiceKey,
                                              comp.name,
                                            )
                                          }
                                          className={`px-2.5 py-1 rounded-sm text-xs transition border ${
                                            isChosen
                                              ? "bg-amber-600 text-stone-950 font-bold border-amber-500 shadow-sm"
                                              : "bg-stone-950 text-stone-300 border-stone-800 hover:border-amber-700"
                                          }`}
                                        >
                                          {comp.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                <CompanionCard companion={selectedComp} />
                              </>
                            );
                          })()
                        : displayRank.companions.map((comp, cIdx) => (
                            <CompanionCard key={cIdx} companion={comp} />
                          ))}
                    </div>
                  )}

                {(isPrior || isSelectedNow) && (
                  <>
                    <ExternalAbilitySelector
                      character={activeChar}
                      pathId={pathData.id}
                      rank={displayRank}
                      externalGrants={externalGrants}
                      updateCharacter={onUpdateExternalChoices}
                      isCompagnonProfilesEnabled={isCompagnonProfilesEnabled}
                    />
                    <RankChoiceSelector
                      character={activeChar}
                      pathId={pathData.id}
                      rank={displayRank}
                      onChangeChoice={onChangeRankChoice}
                      readOnly={isPrior}
                      disabledOptionIds={
                        pathData.id === "voie-de-l-erudit" && r.rank === 3
                          ? [
                              activeChar.pathRankChoices?.[
                                "voie-de-l-erudit_1"
                              ],
                            ].filter((x): x is string => Boolean(x))
                          : []
                      }
                    />
                    <HistoricalRankExtrasSelector
                      character={activeChar}
                      pathId={pathData.id}
                      rankNumber={r.rank}
                      readOnly={isPrior}
                      onChangeSpecialTalent={(val) =>
                        onChangeRankChoice?.(
                          "voie-de-l-expert-professionnel_3",
                          val,
                        )
                      }
                      onChangeChoice={onChangeRankChoice}
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
