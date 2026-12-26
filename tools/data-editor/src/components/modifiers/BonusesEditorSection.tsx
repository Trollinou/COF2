import type React from "react";
import { useId } from "react";
import { Trash2, Zap } from "lucide-react";
import type {
  BonusTarget,
  ScalingBonusRule,
  StatCode,
} from "../../../../../src/types/cof2.ts";
import {
  BONUS_TARGETS,
  STATS,
  formatAtRank,
  parseAtRank,
} from "./modifierConstants";

interface BonusesEditorSectionProps {
  bonuses: ScalingBonusRule[];
  onChange: (next: ScalingBonusRule[]) => void;
}

export const BonusesEditorSection: React.FC<BonusesEditorSectionProps> = ({
  bonuses,
  onChange,
}) => {
  const idPrefix = useId();

  if (bonuses.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
        <Zap className="w-3.5 h-3.5" />
        <span>Bonus Chiffrés Dérivés ({bonuses.length})</span>
      </div>

      {bonuses.map((bonus, bIdx) => {
        const baseId = `${idPrefix}-b-${bIdx}`;
        return (
          <div
            key={bIdx}
            className="p-3 bg-stone-900/80 border border-stone-800 rounded-lg space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Cible du bonus"
                  value={bonus.target}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      target: e.target.value as BonusTarget,
                    };
                    onChange(nextBonuses);
                  }}
                  className="bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1 text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-500"
                >
                  {BONUS_TARGETS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>

                {bonus.stat && (
                  <span className="px-2 py-0.5 rounded-sm bg-amber-950/80 border border-amber-700 text-amber-200 text-[10px] font-bold">
                    +{bonus.stat} (Carac)
                  </span>
                )}
                {bonus.cap && (
                  <span className="px-2 py-0.5 rounded-sm bg-stone-800 border border-stone-700 text-stone-300 text-[10px] font-mono">
                    cap: {bonus.cap}
                  </span>
                )}
                {bonus.condition && (
                  <span className="px-2 py-0.5 rounded-sm bg-blue-950/80 border border-blue-800 text-blue-200 text-[10px]">
                    {bonus.condition}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onChange(bonuses.filter((_, i) => i !== bIdx))}
                className="text-stone-500 hover:text-red-400 p-1"
                title="Supprimer ce bonus"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
              <div>
                <label
                  htmlFor={`${baseId}-stat`}
                  className="block text-[10px] font-semibold text-amber-300 mb-0.5"
                >
                  + Caractéristique (`stat`)
                </label>
                <select
                  id={`${baseId}-stat`}
                  value={bonus.stat || ""}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      stat: (e.target.value || undefined) as
                        | StatCode
                        | undefined,
                    };
                    onChange(nextBonuses);
                  }}
                  className="w-full bg-stone-950 border border-amber-900/60 rounded-sm px-2 py-1 text-amber-200 font-bold focus:outline-none focus:border-amber-500"
                >
                  <option value="">Aucune</option>
                  {STATS.map((st) => (
                    <option key={st} value={st}>
                      +{st} (Modificateur)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-flat`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Bonus Fixe (`flat`)
                </label>
                <input
                  id={`${baseId}-flat`}
                  type="number"
                  value={bonus.flat ?? ""}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      flat:
                        e.target.value === ""
                          ? undefined
                          : parseInt(e.target.value, 10),
                    };
                    onChange(nextBonuses);
                  }}
                  placeholder="ex: 2"
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-per-rank`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Par Rang (`perRank`)
                </label>
                <input
                  id={`${baseId}-per-rank`}
                  type="number"
                  value={bonus.perRank ?? ""}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      perRank:
                        e.target.value === ""
                          ? undefined
                          : parseInt(e.target.value, 10),
                    };
                    onChange(nextBonuses);
                  }}
                  placeholder="ex: 1"
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-per-level`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Par Niveau (`perLevel`)
                </label>
                <input
                  id={`${baseId}-per-level`}
                  type="number"
                  value={bonus.perLevel ?? ""}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      perLevel:
                        e.target.value === ""
                          ? undefined
                          : parseInt(e.target.value, 10),
                    };
                    onChange(nextBonuses);
                  }}
                  placeholder="ex: 1"
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
              <div>
                <label
                  htmlFor={`${baseId}-cond`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Condition d&apos;Armure
                </label>
                <select
                  id={`${baseId}-cond`}
                  value={bonus.condition || ""}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      condition: (e.target.value ||
                        undefined) as ScalingBonusRule["condition"],
                    };
                    onChange(nextBonuses);
                  }}
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                >
                  <option value="">Aucune</option>
                  <option value="lightArmor">Armure légère</option>
                  <option value="noArmor">Sans armure</option>
                  <option value="noShield">Sans bouclier</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-cap`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Plafond (`cap`)
                </label>
                <div className="flex gap-1.5">
                  <select
                    id={`${baseId}-cap`}
                    value={
                      bonus.cap === "rank"
                        ? "rank"
                        : typeof bonus.cap === "number"
                          ? "number"
                          : ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const nextBonuses = [...bonuses];
                      let nextCap: "rank" | number | undefined;
                      if (val === "rank") nextCap = "rank";
                      else if (val === "number") nextCap = 5;
                      nextBonuses[bIdx] = { ...bonus, cap: nextCap };
                      onChange(nextBonuses);
                    }}
                    className="flex-1 bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100 text-xs"
                  >
                    <option value="">Aucun plafond</option>
                    <option value="rank">
                      Rang atteint (&apos;rank&apos;)
                    </option>
                    <option value="number">Fixe (valeur)</option>
                  </select>
                  {typeof bonus.cap === "number" && (
                    <input
                      aria-label="Valeur du plafond"
                      type="number"
                      value={bonus.cap}
                      onChange={(e) => {
                        const nextBonuses = [...bonuses];
                        nextBonuses[bIdx] = {
                          ...bonus,
                          cap: parseInt(e.target.value, 10) || 1,
                        };
                        onChange(nextBonuses);
                      }}
                      className="w-16 bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100 text-xs"
                    />
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-at-rank`}
                  className="block text-[10px] text-stone-400 mb-0.5"
                >
                  Paliers par Rang (`atRank`, ex: 3:2, 5:3)
                </label>
                <input
                  id={`${baseId}-at-rank`}
                  type="text"
                  value={formatAtRank(bonus.atRank)}
                  onChange={(e) => {
                    const nextBonuses = [...bonuses];
                    nextBonuses[bIdx] = {
                      ...bonus,
                      atRank: parseAtRank(e.target.value),
                    };
                    onChange(nextBonuses);
                  }}
                  placeholder="ex: 3:2, 5:3"
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100 font-mono text-[11px]"
                />
              </div>
            </div>

            <div>
              <input
                type="text"
                value={bonus.note || ""}
                onChange={(e) => {
                  const nextBonuses = [...bonuses];
                  nextBonuses[bIdx] = {
                    ...bonus,
                    note: e.target.value || undefined,
                  };
                  onChange(nextBonuses);
                }}
                placeholder="Note explicative affichée dans la fiche..."
                className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-xs text-stone-300"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
