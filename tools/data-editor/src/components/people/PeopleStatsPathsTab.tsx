import type React from "react";
import { useId } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import type {
  PathData,
  PeopleData,
  RacialStatChoice,
  StatCode,
} from "../../../../../src/types/cof2.ts";

const STATS: StatCode[] = ["FOR", "AGI", "CON", "PER", "INT", "VOL", "CHA"];

function computeRacialSummary(people: PeopleData): string {
  const parts: string[] = [];

  for (const [stat, val] of Object.entries(people.stats || {})) {
    if (val && val !== 0) {
      parts.push(`${val > 0 ? `+${val}` : val} ${stat}`);
    }
  }

  for (const choice of people.statChoices || []) {
    const signStr = choice.value > 0 ? `+${choice.value}` : `${choice.value}`;
    if (choice.options.includes("ANY_LOWEST")) {
      parts.push(`[Au choix : ${signStr} Caractéristique la plus faible]`);
    } else if (choice.options.length > 0) {
      parts.push(
        `[Au choix : ${choice.options.map((s) => `${signStr} ${s}`).join(" ou ")}]`,
      );
    }
  }

  return parts.length > 0 ? parts.join(", ") : "Aucun";
}

interface PeopleStatsPathsTabProps {
  people: PeopleData;
  racialPaths: PathData[];
  updateField: <K extends keyof PeopleData>(
    field: K,
    value: PeopleData[K],
  ) => void;
}

export const PeopleStatsPathsTab: React.FC<PeopleStatsPathsTabProps> = ({
  people,
  racialPaths,
  updateField,
}) => {
  const idPrefix = useId();

  const updateFixedStat = (
    stat: StatCode,
    deltaOrVal: number,
    isAbsolute = false,
  ) => {
    const current = { ...(people.stats || {}) };
    const nextVal = isAbsolute ? deltaOrVal : (current[stat] || 0) + deltaOrVal;
    if (nextVal === 0 || Number.isNaN(nextVal)) {
      delete current[stat];
    } else {
      current[stat] = nextVal;
    }
    updateField("stats", Object.keys(current).length > 0 ? current : undefined);
  };

  const updateStatChoiceOption = (
    choiceIndex: number,
    stat: StatCode | "ANY_LOWEST",
  ) => {
    const nextChoices = [...(people.statChoices || [])];
    const current = nextChoices[choiceIndex];
    if (!current) return;

    let nextOptions: Array<StatCode | "ANY_LOWEST">;
    if (stat === "ANY_LOWEST") {
      nextOptions = current.options.includes("ANY_LOWEST")
        ? ["FOR", "AGI"]
        : ["ANY_LOWEST"];
    } else {
      const filtered = current.options.filter(
        (s): s is StatCode => s !== "ANY_LOWEST",
      );
      const exists = filtered.includes(stat);
      const updated = exists
        ? filtered.filter((s) => s !== stat)
        : [...filtered, stat];
      nextOptions = updated.length > 0 ? updated : [stat];
    }
    nextChoices[choiceIndex] = { ...current, options: nextOptions };
    updateField("statChoices", nextChoices);
  };

  const updateStatChoiceValue = (choiceIndex: number, value: number) => {
    const nextChoices = [...(people.statChoices || [])];
    if (!nextChoices[choiceIndex]) return;
    nextChoices[choiceIndex] = { ...nextChoices[choiceIndex], value };
    updateField("statChoices", nextChoices);
  };

  const addStatChoice = (defaultVal: number) => {
    const nextChoices: RacialStatChoice[] = [
      ...(people.statChoices || []),
      { value: defaultVal, options: ["FOR", "CON"] },
    ];
    updateField("statChoices", nextChoices);
  };

  const removeStatChoice = (choiceIndex: number) => {
    const nextChoices = (people.statChoices || []).filter(
      (_, i) => i !== choiceIndex,
    );
    updateField(
      "statChoices",
      nextChoices.length > 0 ? nextChoices : undefined,
    );
  };

  return (
    <div className="space-y-6">
      <div className="p-3.5 bg-stone-950 border border-amber-900/50 rounded-xl flex items-center justify-between">
        <span className="text-xs text-stone-300">
          Bilan des modificateurs raciaux :{" "}
          <strong className="text-amber-300 text-sm font-bold">
            {computeRacialSummary(people)}
          </strong>
        </span>
      </div>

      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="border-b border-stone-800 pb-2">
          <h4 className="text-sm font-bold text-amber-300 flex items-center gap-1.5 uppercase tracking-wider">
            Modificateurs Raciaux Fixes (`stats`)
          </h4>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Valeurs fixes directement appliquées sans répétition (ex:{" "}
            <code>{`{ "FOR": 2, "INT": -2 }`}</code> pour le Minotaure ou{" "}
            <code>{`{ "FOR": -2 }`}</code> pour la Fée). Laissez à 0 si aucun
            modificateur fixe.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
          {STATS.map((stat) => {
            const val = people.stats?.[stat] || 0;
            return (
              <div
                key={stat}
                className={`p-2.5 rounded-lg border text-center space-y-1.5 ${
                  val > 0
                    ? "bg-emerald-950/40 border-emerald-700/70"
                    : val < 0
                      ? "bg-red-950/40 border-red-700/70"
                      : "bg-stone-950 border-stone-800"
                }`}
              >
                <div className="text-xs font-bold font-mono text-stone-200">
                  {stat}
                </div>
                <div
                  className={`text-base font-black font-mono ${
                    val > 0
                      ? "text-emerald-400"
                      : val < 0
                        ? "text-red-400"
                        : "text-stone-500"
                  }`}
                >
                  {val > 0 ? `+${val}` : val}
                </div>
                <div className="flex items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateFixedStat(stat, -1)}
                    className="w-6 h-6 rounded-sm bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-bold"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFixedStat(stat, 1)}
                    className="w-6 h-6 rounded-sm bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
          <div>
            <h4 className="text-sm font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
              Choix Raciaux de type « OU » (`statChoices`)
            </h4>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Chaque entrée définit un choix de caractéristique (ex:{" "}
              <code>+1 PER ou CHA</code>, <code>-1 FOR ou CON</code>).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addStatChoice(1)}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-sm bg-emerald-950/70 border border-emerald-800/80 text-emerald-300 hover:bg-emerald-900/70"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter un choix Bonus (+1)
            </button>
            <button
              type="button"
              onClick={() => addStatChoice(-1)}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-sm bg-red-950/70 border border-red-800/80 text-red-300 hover:bg-red-900/70"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter un choix Malus (-1)
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {(people.statChoices || []).length === 0 ? (
            <div className="text-xs text-stone-500 italic py-2">
              Aucun choix racial défini pour ce peuple (tous ses modificateurs
              sont fixes).
            </div>
          ) : (
            (people.statChoices || []).map((choice, cIdx) => {
              const isAnyLowest = choice.options.includes("ANY_LOWEST");
              const isBonus = choice.value >= 0;
              const signStr =
                choice.value > 0 ? `+${choice.value}` : `${choice.value}`;

              return (
                <div
                  key={cIdx}
                  className={`p-3 bg-stone-950/70 border rounded-lg space-y-2 ${
                    isBonus ? "border-emerald-950/80" : "border-red-950/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold font-mono ${
                          isBonus ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        Choix #{cIdx + 1} :
                      </span>
                      <select
                        aria-label={`Valeur du choix racial ${cIdx + 1}`}
                        value={choice.value}
                        onChange={(e) =>
                          updateStatChoiceValue(
                            cIdx,
                            parseInt(e.target.value, 10),
                          )
                        }
                        className="bg-stone-900 border border-stone-700 rounded-sm px-2 py-0.5 text-xs font-mono font-bold text-stone-100"
                      >
                        {[-3, -2, -1, 1, 2, 3].map((v) => (
                          <option key={v} value={v}>
                            {v > 0 ? `+${v}` : v}
                          </option>
                        ))}
                      </select>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-sm border ${
                          isBonus
                            ? "bg-emerald-950 border-emerald-800 text-emerald-200"
                            : "bg-red-950 border-red-800 text-red-200"
                        }`}
                      >
                        {isAnyLowest
                          ? `${signStr} Caractéristique la plus faible`
                          : `${signStr} (${choice.options.join(" ou ")})`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeStatChoice(cIdx)}
                      className="text-stone-500 hover:text-red-400 p-1"
                      title="Supprimer ce choix"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-stone-400 mr-1 uppercase font-semibold">
                      Options éligibles (OU) :
                    </span>
                    {STATS.map((stat) => {
                      const active = choice.options.includes(stat);
                      return (
                        <button
                          key={stat}
                          type="button"
                          onClick={() => updateStatChoiceOption(cIdx, stat)}
                          className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-all ${
                            active
                              ? isBonus
                                ? "bg-emerald-600 text-stone-950 shadow-md scale-105 ring-2 ring-emerald-400"
                                : "bg-red-600 text-stone-950 shadow-md scale-105 ring-2 ring-red-400"
                              : "bg-stone-900 text-stone-400 hover:bg-stone-800 hover:text-stone-200"
                          }`}
                        >
                          {active ? `✓ ${stat}` : stat}
                        </button>
                      );
                    })}
                    {isBonus && (
                      <button
                        type="button"
                        onClick={() =>
                          updateStatChoiceOption(cIdx, "ANY_LOWEST")
                        }
                        className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-all ${
                          isAnyLowest
                            ? "bg-amber-600 text-stone-950 shadow-md ring-2 ring-amber-400"
                            : "bg-stone-900 text-amber-400/80 hover:bg-stone-800 hover:text-amber-300"
                        }`}
                      >
                        {isAnyLowest
                          ? "★ Carac la plus basse (ANY_LOWEST)"
                          : "★ Carac la plus basse"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-800 pb-3">
          <BookOpen className="w-5 h-5 text-amber-500" />
          <h3 className="text-base font-bold text-stone-100">
            Voies Raciales COF2
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-racial-path`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Voie Raciale par Défaut (`racialPathId`)
            </label>
            <select
              id={`${idPrefix}-racial-path`}
              value={people.racialPathId || ""}
              onChange={(e) =>
                updateField("racialPathId", e.target.value || null)
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucune</option>
              {racialPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-selectable-paths`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Voies Raciales Sélectionnables (si choix multiples, ex: Demi-Elfe)
            </label>
            <select
              id={`${idPrefix}-selectable-paths`}
              multiple
              value={people.selectableRacialPaths || []}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions).map(
                  (o) => o.value,
                );
                updateField(
                  "selectableRacialPaths",
                  selected.length > 0 ? selected : undefined,
                );
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 h-28 focus:outline-none focus:border-amber-500"
            >
              {racialPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
