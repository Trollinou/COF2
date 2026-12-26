import type React from "react";
import { useId } from "react";
import { RefreshCw, Sword, Trash2 } from "lucide-react";
import type {
  StatCode,
  StatSubstitutionRule,
  StatSubstitutionTarget,
  WeaponModifierRule,
} from "../../../../../src/types/cof2.ts";
import { STATS, WEAPON_TAGS } from "./modifierConstants";

interface WeaponAndSubstitutionsSectionProps {
  statSubstitutions: StatSubstitutionRule[];
  weaponModifiers: WeaponModifierRule[];
  onChangeSubstitutions: (next: StatSubstitutionRule[]) => void;
  onChangeWeapons: (next: WeaponModifierRule[]) => void;
}

export const WeaponAndSubstitutionsSection: React.FC<
  WeaponAndSubstitutionsSectionProps
> = ({
  statSubstitutions,
  weaponModifiers,
  onChangeSubstitutions,
  onChangeWeapons,
}) => {
  const idPrefix = useId();

  return (
    <>
      {statSubstitutions.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              Substitutions de Caractéristiques ({statSubstitutions.length})
            </span>
          </div>

          {statSubstitutions.map((sub, sIdx) => (
            <div
              key={sIdx}
              className="p-3 bg-stone-900/80 border border-stone-800 rounded-lg space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-stone-400">Pour :</span>
                  <select
                    aria-label="Cible de la substitution"
                    value={sub.target}
                    onChange={(e) => {
                      const next = [...statSubstitutions];
                      next[sIdx] = {
                        ...sub,
                        target: e.target.value as StatSubstitutionTarget,
                      };
                      onChangeSubstitutions(next);
                    }}
                    className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 font-bold text-emerald-300"
                  >
                    <option value="attackContact">Attaque Contact</option>
                    <option value="attackDistance">Attaque Distance</option>
                    <option value="defense">Défense</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onChangeSubstitutions(
                      statSubstitutions.filter((_, i) => i !== sIdx),
                    )
                  }
                  className="text-stone-500 hover:text-red-400 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-stone-400">Utiliser :</span>
                <select
                  aria-label="Caractéristique de remplacement"
                  value={sub.replacementStat}
                  onChange={(e) => {
                    const next = [...statSubstitutions];
                    next[sIdx] = {
                      ...sub,
                      replacementStat: e.target.value as StatCode,
                    };
                    onChangeSubstitutions(next);
                  }}
                  className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 font-bold text-amber-300"
                >
                  {STATS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <span className="text-stone-400">à la place de :</span>
                <select
                  aria-label="Caractéristique remplacée"
                  value={sub.baseStat}
                  onChange={(e) => {
                    const next = [...statSubstitutions];
                    next[sIdx] = {
                      ...sub,
                      baseStat: e.target.value as StatCode,
                    };
                    onChangeSubstitutions(next);
                  }}
                  className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 font-bold text-stone-200"
                >
                  {STATS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <input
                  type="text"
                  value={sub.conditionNote || ""}
                  onChange={(e) => {
                    const next = [...statSubstitutions];
                    next[sIdx] = {
                      ...sub,
                      conditionNote: e.target.value || undefined,
                    };
                    onChangeSubstitutions(next);
                  }}
                  placeholder="Condition d'application (ex: Avec armes légères)..."
                  className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-300"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {weaponModifiers.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
            <Sword className="w-3.5 h-3.5" />
            <span>
              Règles &amp; Maîtrises d&apos;Armes ({weaponModifiers.length})
            </span>
          </div>

          {weaponModifiers.map((wep, wIdx) => {
            const baseId = `${idPrefix}-w-${wIdx}`;
            return (
              <div
                key={wIdx}
                className="p-3 bg-stone-900/80 border border-stone-800 rounded-lg space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer text-stone-200">
                      <input
                        type="checkbox"
                        checked={!!wep.grantProficiency}
                        onChange={(e) => {
                          const next = [...weaponModifiers];
                          next[wIdx] = {
                            ...wep,
                            grantProficiency: e.target.checked || undefined,
                          };
                          onChangeWeapons(next);
                        }}
                        className="rounded-sm border-stone-700 text-purple-500"
                      />
                      <span>Confère la Maîtrise</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeWeapons(
                        weaponModifiers.filter((_, i) => i !== wIdx),
                      )
                    }
                    className="text-stone-500 hover:text-red-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <span className="block text-[10px] text-stone-400 mb-1">
                    Tags d&apos;armes concernés :
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {WEAPON_TAGS.map((t) => {
                      const active = wep.tags?.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            const currentTags = wep.tags || [];
                            const nextTags = active
                              ? currentTags.filter((x) => x !== t)
                              : [...currentTags, t];
                            const next = [...weaponModifiers];
                            next[wIdx] = {
                              ...wep,
                              tags: nextTags.length > 0 ? nextTags : undefined,
                            };
                            onChangeWeapons(next);
                          }}
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-mono transition-colors ${
                            active
                              ? "bg-purple-900 text-purple-200 font-bold border border-purple-700"
                              : "bg-stone-950 text-stone-400 hover:bg-stone-800"
                          }`}
                        >
                          #{t}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor={`${baseId}-atk`}
                      className="block text-[10px] text-stone-400 mb-0.5"
                    >
                      Bonus Attaque
                    </label>
                    <input
                      id={`${baseId}-atk`}
                      type="number"
                      value={wep.attackBonus ?? ""}
                      onChange={(e) => {
                        const next = [...weaponModifiers];
                        next[wIdx] = {
                          ...wep,
                          attackBonus:
                            e.target.value === ""
                              ? undefined
                              : parseInt(e.target.value, 10),
                        };
                        onChangeWeapons(next);
                      }}
                      placeholder="ex: 1"
                      className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${baseId}-dm`}
                      className="block text-[10px] text-stone-400 mb-0.5"
                    >
                      Bonus Dégâts
                    </label>
                    <input
                      id={`${baseId}-dm`}
                      type="number"
                      value={wep.damageBonus ?? ""}
                      onChange={(e) => {
                        const next = [...weaponModifiers];
                        next[wIdx] = {
                          ...wep,
                          damageBonus:
                            e.target.value === ""
                              ? undefined
                              : parseInt(e.target.value, 10),
                        };
                        onChangeWeapons(next);
                      }}
                      placeholder="ex: 2"
                      className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${baseId}-crit`}
                      className="block text-[10px] text-stone-400 mb-0.5"
                    >
                      Plage Critique (+1 = 19-20)
                    </label>
                    <input
                      id={`${baseId}-crit`}
                      type="number"
                      value={wep.critRangeBonus ?? ""}
                      onChange={(e) => {
                        const next = [...weaponModifiers];
                        next[wIdx] = {
                          ...wep,
                          critRangeBonus:
                            e.target.value === ""
                              ? undefined
                              : parseInt(e.target.value, 10),
                        };
                        onChangeWeapons(next);
                      }}
                      placeholder="ex: 1"
                      className="w-full bg-stone-950 border border-stone-800 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
