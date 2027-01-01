import type React from "react";
import { Lock } from "lucide-react";
import { STAT_NAMES } from "../../../engine/compendium";
import {
  getHumanLowestEligibleStats,
  resolveRacialChoiceSelections,
} from "../../../hooks/wizard/statPoolHelpers";
import type {
  CharacterSheet,
  PeopleData,
  StatBlock,
  StatCode,
} from "../../../types/cof2";
import {
  getAgeCategoryLabel,
  getAgeStatModifiers,
} from "../../../utils/ageCategories";
import { SourceBadge } from "../../shared/SourceBadge";

interface Step3RacialModifiersCardProps {
  character: CharacterSheet;
  selectedPeople: PeopleData;
  isBaseAllocationComplete: boolean;
  effectiveBaseStats: StatBlock;
  humanChoiceResetNotice: boolean;
  onSelectRacialStatChoice: (
    choiceIndex: number,
    stat: StatCode | null,
  ) => void;
}

function formatSigned(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

export const Step3RacialModifiersCard: React.FC<
  Step3RacialModifiersCardProps
> = ({
  character,
  selectedPeople,
  isBaseAllocationComplete,
  effectiveBaseStats,
  humanChoiceResetNotice,
  onSelectRacialStatChoice,
}) => {
  const fixedEntries = Object.entries(selectedPeople.stats || {}).filter(
    ([, val]) => (val ?? 0) !== 0,
  ) as Array<[StatCode, number]>;
  const fixedBonuses = fixedEntries.filter(([, val]) => val > 0);
  const fixedMaluses = fixedEntries.filter(([, val]) => val < 0);

  const statChoices = selectedPeople.statChoices ?? [];
  const resolvedSelections = resolveRacialChoiceSelections(
    selectedPeople,
    character.racialStatChoices,
  );
  const ageMods = Object.entries(
    getAgeStatModifiers(character.startingAgeCategory),
  ).filter(([, v]) => (v ?? 0) !== 0);

  const hasAnyModifier = fixedEntries.length > 0 || statChoices.length > 0;

  return (
    <div className="bg-stone-950 p-4 rounded-xl border border-stone-800 space-y-2.5">
      <div className="text-xs font-bold text-stone-200">
        Modificateurs raciaux ({selectedPeople.name}) :
      </div>

      {!hasAnyModifier && (
        <div className="text-xs text-stone-500 italic">
          Aucun modificateur racial pour ce peuple.
        </div>
      )}

      {(fixedBonuses.length > 0 || fixedMaluses.length > 0) && (
        <div className="space-y-1 text-xs">
          {fixedBonuses.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase font-semibold text-stone-400 w-12">
                Bonus :
              </span>
              {fixedBonuses.map(([code, val]) => (
                <span
                  key={`fb_${code}`}
                  className="px-2 py-0.5 rounded-sm bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 font-semibold font-mono"
                >
                  +{val} {STAT_NAMES[code]} ({code})
                </span>
              ))}
            </div>
          )}
          {fixedMaluses.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase font-semibold text-stone-400 w-12">
                Malus :
              </span>
              {fixedMaluses.map(([code, val]) => (
                <span
                  key={`fm_${code}`}
                  className="px-2 py-0.5 rounded-sm bg-red-950/60 text-red-300 border border-red-800/70 font-semibold font-mono"
                >
                  {val} {STAT_NAMES[code]} ({code})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {statChoices.map((choice, cIdx) => {
        const isBonus = choice.value > 0;
        const isAnyLowest = choice.options.includes("ANY_LOWEST");
        const selected = resolvedSelections[cIdx] ?? null;
        const signVal = formatSigned(choice.value);

        if (isAnyLowest) {
          const eligibleStats = isBaseAllocationComplete
            ? getHumanLowestEligibleStats(effectiveBaseStats)
            : [];

          return (
            <div
              key={`rc_any_${cIdx}`}
              className="space-y-1.5 pt-1 border-t border-stone-800/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-emerald-300 font-semibold">
                  Bonus humain au choix ({signVal}) :
                </span>
                {selected === null && isBaseAllocationComplete && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-950/60 text-amber-300 border border-amber-700/70 font-semibold">
                    À choisir
                  </span>
                )}
              </div>

              {!isBaseAllocationComplete ? (
                <div className="flex items-start gap-2 rounded-sm bg-stone-900/80 border border-stone-800 px-2.5 py-2 text-[11px] text-stone-400">
                  <Lock className="w-3.5 h-3.5 text-amber-400/80 shrink-0 mt-0.5" />
                  <span>
                    Attribuez d&apos;abord vos 7 caractéristiques de base pour
                    choisir votre {signVal} sur l&apos;une des 2 valeurs les
                    plus faibles.
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {eligibleStats.map((code) => {
                      const isActive = selected === code;
                      const base = effectiveBaseStats[code];
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() =>
                            onSelectRacialStatChoice(
                              cIdx,
                              isActive ? null : code,
                            )
                          }
                          title={`${STAT_NAMES[code]} (valeur de base : ${formatSigned(base)})`}
                          className={`px-2.5 py-1 rounded-md border text-xs font-mono transition ${
                            isActive
                              ? "bg-emerald-600/90 text-stone-950 font-bold border-emerald-400 shadow-xs"
                              : "bg-stone-900 text-emerald-300 border-emerald-800/70 hover:border-emerald-500"
                          }`}
                        >
                          {signVal} {code} ({formatSigned(base)})
                        </button>
                      );
                    })}
                  </div>
                  {humanChoiceResetNotice && selected === null && (
                    <p className="text-[11px] text-amber-300">
                      Répartition modifiée : veuillez re-sélectionner parmi les
                      2 valeurs de base les plus faibles.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        }

        const fixedOptions = choice.options.filter(
          (opt): opt is StatCode => opt !== "ANY_LOWEST",
        );

        return (
          <div
            key={`rc_${cIdx}`}
            className="space-y-1.5 pt-1 border-t border-stone-800/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={
                  isBonus
                    ? "text-emerald-300 font-semibold"
                    : "text-red-300 font-semibold"
                }
              >
                {isBonus ? "Bonus au choix" : "Malus au choix"} ({signVal}) :
              </span>
              {selected === null && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-950/60 text-amber-300 border border-amber-700/70 font-semibold">
                  À choisir
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {fixedOptions.map((code) => {
                const isActive = selected === code;
                const activeClasses = isBonus
                  ? "bg-emerald-600/90 text-stone-950 font-bold border-emerald-400 shadow-xs"
                  : "bg-red-600/90 text-white font-bold border-red-400 shadow-xs";
                const idleClasses = isBonus
                  ? "bg-stone-900 text-emerald-300 border-emerald-800/70 hover:border-emerald-500"
                  : "bg-stone-900 text-red-300 border-red-800/70 hover:border-red-500";
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() =>
                      onSelectRacialStatChoice(cIdx, isActive ? null : code)
                    }
                    title={STAT_NAMES[code]}
                    className={`px-2.5 py-1 rounded-md border text-xs font-mono transition ${
                      isActive ? activeClasses : idleClasses
                    }`}
                  >
                    {signVal} {code}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="text-[11px] text-stone-400 leading-tight">
        Appliqués automatiquement en temps réel sur le total final de vos
        caractéristiques.
      </div>

      {selectedPeople.maxStats &&
        Object.keys(selectedPeople.maxStats).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-800/80 text-xs">
            <span className="text-[10px] uppercase font-semibold text-rose-300">
              Max création :
            </span>
            {Object.entries(selectedPeople.maxStats).map(([code, cap]) => (
              <span
                key={`max_${code}`}
                className="px-2 py-0.5 rounded-sm bg-rose-950/60 text-rose-200 border border-rose-800/70 font-semibold font-mono text-[11px]"
              >
                {code} ≤ {cap !== undefined ? formatSigned(cap) : ""}
              </span>
            ))}
          </div>
        )}

      {ageMods.length > 0 && (
        <div className="space-y-1 pt-1.5 border-t border-stone-800/80 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase font-semibold text-sky-300">
              Âge ({getAgeCategoryLabel(character.startingAgeCategory)}) :
            </span>
            {ageMods.map(([code, val]) => (
              <span
                key={`age_${code}`}
                className="px-2 py-0.5 rounded-sm bg-red-950/60 text-red-300 border border-red-800/70 font-semibold font-mono text-[11px]"
              >
                {val} {code}
              </span>
            ))}
            <SourceBadge source="atlas" />
          </div>
          <p className="text-[10px] text-stone-500 leading-tight">
            Appliqué après la répartition de base et les modificateurs de
            peuple.
          </p>
        </div>
      )}
    </div>
  );
};
