import type React from "react";
import { AlertTriangle, Clock } from "lucide-react";
import type {
  CharacterSheet,
  PeopleData,
  StartingAgeCategory,
  VeryYoungBonus,
} from "../../../types/cof2";
import { computePeopleAgeBrackets } from "../../../utils/ageCategories";
import { SourceBadge } from "../../shared/SourceBadge";

interface Step1VariableAgeSelectorProps {
  character: CharacterSheet;
  selectedPeople: PeopleData;
  isVariableAgeEnabled: boolean;
  onOpenOptions: () => void;
  update: (partial: Partial<CharacterSheet>) => void;
}

export const Step1VariableAgeSelector: React.FC<
  Step1VariableAgeSelectorProps
> = ({
  character,
  selectedPeople,
  isVariableAgeEnabled,
  onOpenOptions,
  update,
}) => {
  const activeCategory: StartingAgeCategory | null | undefined =
    character.startingAgeCategory;
  if (!isVariableAgeEnabled && !activeCategory) {
    return null;
  }

  const brackets = computePeopleAgeBrackets(selectedPeople);

  const handleSelectCategory = (cat: StartingAgeCategory) => {
    const bracket = brackets.find((b) => b.id === cat);
    update({
      startingAgeCategory: cat,
      veryYoungBonus:
        cat === "tres_jeune" ? character.veryYoungBonus : undefined,
      age: bracket?.suggestedAge ?? selectedPeople.startingAge,
    });
  };

  const handleSelectVeryYoungBonus = (bonus: VeryYoungBonus) => {
    update({ veryYoungBonus: bonus });
  };

  return (
    <div className="bg-sky-950/20 p-3.5 rounded-lg border border-sky-800/50 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-serif font-bold text-sky-200 text-xs">
            Âge de départ variable ({selectedPeople.name})
          </span>
          <SourceBadge source="atlas" />
        </div>
        <span className="text-[11px] text-stone-400 italic">
          Conseil débutant : privilégiez Jeune ou Très jeune.
        </span>
      </div>

      {!isVariableAgeEnabled && activeCategory && (
        <div className="bg-sky-950/40 border border-sky-700/60 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 text-sky-200">
            <AlertTriangle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Règle Atlas désactivée dans Options (catégorie actuelle
              conservée).
            </span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                update({
                  startingAgeCategory: undefined,
                  veryYoungBonus: undefined,
                  age: selectedPeople.startingAge,
                })
              }
              className="px-2 py-0.5 rounded-sm bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] transition"
            >
              Revenir au standard
            </button>
            <button
              type="button"
              onClick={onOpenOptions}
              className="px-2 py-0.5 rounded-sm bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] transition"
            >
              Options
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {brackets.map((b) => {
          const isChosen =
            activeCategory === b.id || (!activeCategory && b.id === "jeune");
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelectCategory(b.id)}
              className={`p-2.5 rounded-lg border text-left transition flex flex-col justify-between space-y-1 ${
                isChosen
                  ? "bg-sky-900/50 border-sky-400 text-sky-100 shadow-sm ring-1 ring-sky-400/70"
                  : "bg-stone-900/80 border-stone-800 text-stone-300 hover:border-sky-700/70"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-serif font-bold text-xs">
                    {b.label}
                  </span>
                  <span className="text-[10px] font-mono text-sky-300">
                    {b.ageRangeLabel}
                  </span>
                </div>
                <div className="text-[10px] text-stone-300 mt-1 leading-snug">
                  {b.effectsSummary}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {activeCategory === "tres_jeune" && (
        <div className="bg-stone-900/90 border border-amber-700/60 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-amber-200">
            Bonus « Très jeune » au choix * :
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectVeryYoungBonus("pc")}
              className={`px-3 py-1 rounded-sm text-xs font-semibold border transition ${
                character.veryYoungBonus === "pc"
                  ? "bg-amber-600 text-stone-950 border-amber-500 font-bold"
                  : "bg-stone-950 text-stone-300 border-stone-700 hover:border-amber-600"
              }`}
            >
              +1 Point de Chance (PC)
            </button>
            <button
              type="button"
              onClick={() => handleSelectVeryYoungBonus("dr")}
              className={`px-3 py-1 rounded-sm text-xs font-semibold border transition ${
                character.veryYoungBonus === "dr"
                  ? "bg-amber-600 text-stone-950 border-amber-500 font-bold"
                  : "bg-stone-950 text-stone-300 border-stone-700 hover:border-amber-600"
              }`}
            >
              +1 Dé de Récupération (DR)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
