import type React from "react";
import { useId } from "react";
import type { PeopleData } from "../../../../../src/types/cof2.ts";

function parseNamesText(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface PeopleNamesTabProps {
  people: PeopleData;
  updateField: <K extends keyof PeopleData>(
    field: K,
    value: PeopleData[K],
  ) => void;
}

export const PeopleNamesTab: React.FC<PeopleNamesTabProps> = ({
  people,
  updateField,
}) => {
  const idPrefix = useId();
  const currentNames = people.names || {
    masculine: [],
    feminine: [],
    namingTip: "",
  };

  return (
    <div className="space-y-6">
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <h4 className="text-base font-bold text-stone-100 border-b border-stone-800 pb-2">
          Banque de Noms &amp; Suggestions
        </h4>

        <div>
          <label
            htmlFor={`${idPrefix}-tip`}
            className="block text-xs font-semibold text-stone-400 mb-1"
          >
            Conseils &amp; Règles de Nommage (`names.namingTip`)
          </label>
          <textarea
            id={`${idPrefix}-tip`}
            rows={2}
            value={people.names?.namingTip || ""}
            onChange={(e) =>
              updateField("names", {
                ...currentNames,
                namingTip: e.target.value,
              })
            }
            placeholder="ex: Terminaisons masculines en -din, -dor ; voyelles doublées chez les femmes..."
            className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-masculine`}
                className="text-xs font-bold text-blue-300"
              >
                Prénoms Masculins ({(people.names?.masculine || []).length})
              </label>
              <span className="text-[10px] text-stone-500">
                1 par ligne ou virgules
              </span>
            </div>
            <textarea
              id={`${idPrefix}-masculine`}
              rows={10}
              value={(people.names?.masculine || []).join("\n")}
              onChange={(e) =>
                updateField("names", {
                  ...currentNames,
                  masculine: parseNamesText(e.target.value),
                })
              }
              placeholder="Thorin&#10;Balin&#10;Gloin"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs font-sans text-stone-200 focus:outline-none focus:border-blue-500 leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-feminine`}
                className="text-xs font-bold text-pink-300"
              >
                Prénoms Féminins ({(people.names?.feminine || []).length})
              </label>
              <span className="text-[10px] text-stone-500">
                1 par ligne ou virgules
              </span>
            </div>
            <textarea
              id={`${idPrefix}-feminine`}
              rows={10}
              value={(people.names?.feminine || []).join("\n")}
              onChange={(e) =>
                updateField("names", {
                  ...currentNames,
                  feminine: parseNamesText(e.target.value),
                })
              }
              placeholder="Disa&#10;Kari&#10;Helga"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs font-sans text-stone-200 focus:outline-none focus:border-pink-500 leading-relaxed"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
