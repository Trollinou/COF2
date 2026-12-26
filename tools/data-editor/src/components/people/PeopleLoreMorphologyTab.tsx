import type React from "react";
import { useId } from "react";
import { MessageSquare, Sparkles } from "lucide-react";
import type { PeopleData } from "../../../../../src/types/cof2.ts";

interface PeopleLoreMorphologyTabProps {
  people: PeopleData;
  updateField: <K extends keyof PeopleData>(
    field: K,
    value: PeopleData[K],
  ) => void;
}

export const PeopleLoreMorphologyTab: React.FC<
  PeopleLoreMorphologyTabProps
> = ({ people, updateField }) => {
  const idPrefix = useId();

  const generateReperes = () => {
    const lines = [
      `**Âge de départ :** ${people.startingAge || "—"}`,
      "",
      `**Espérance de vie :** ${people.lifeExpectancy || "—"}`,
      "",
      `**Taille :** ${people.heightRange || "—"}`,
      "",
      `**Poids :** ${people.weightRange || "—"}`,
      "",
      `**Traits :** ${people.physicalTraits || "—"}`,
    ];
    updateField("reperes", lines.join("\n"));
  };

  return (
    <div className="space-y-6">
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <h4 className="text-base font-bold text-stone-100 border-b border-stone-800 pb-2">
          Lore &amp; Conseils de Roleplay
        </h4>

        <div>
          <label
            htmlFor={`${idPrefix}-desc`}
            className="block text-xs font-semibold text-stone-400 mb-1"
          >
            Description &amp; Histoire générale (`description`)
          </label>
          <textarea
            id={`${idPrefix}-desc`}
            rows={4}
            value={people.description || ""}
            onChange={(e) => updateField("description", e.target.value)}
            className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500 leading-relaxed"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-rp-tip`}
            className="block text-xs font-semibold text-stone-400 mb-1 flex items-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
            Conseils d&apos;Interprétation (`interpretationTip`)
          </label>
          <textarea
            id={`${idPrefix}-rp-tip`}
            rows={3}
            value={people.interpretationTip || ""}
            onChange={(e) =>
              updateField("interpretationTip", e.target.value || undefined)
            }
            placeholder="ex: Joyeux, optimiste, curieux de tout et intarissable sur ses passions insolites..."
            className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500 leading-relaxed"
          />
        </div>
      </div>

      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <h4 className="text-base font-bold text-stone-100 border-b border-stone-800 pb-2">
          Données Morphologiques
        </h4>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor={`${idPrefix}-starting-age`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Âge de départ
            </label>
            <input
              id={`${idPrefix}-starting-age`}
              type="text"
              value={people.startingAge || ""}
              onChange={(e) => updateField("startingAge", e.target.value)}
              placeholder="ex: 18 ans"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-life-exp`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Espérance de vie
            </label>
            <input
              id={`${idPrefix}-life-exp`}
              type="text"
              value={people.lifeExpectancy || ""}
              onChange={(e) => updateField("lifeExpectancy", e.target.value)}
              placeholder="ex: 80 ans"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-height`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Taille
            </label>
            <input
              id={`${idPrefix}-height`}
              type="text"
              value={people.heightRange || ""}
              onChange={(e) => updateField("heightRange", e.target.value)}
              placeholder="ex: 1,60 m à 1,90 m"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-weight`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Poids
            </label>
            <input
              id={`${idPrefix}-weight`}
              type="text"
              value={people.weightRange || ""}
              onChange={(e) => updateField("weightRange", e.target.value)}
              placeholder="ex: 60 à 90 kg"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-langs`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Langues par défaut (`defaultLanguages`)
            </label>
            <input
              id={`${idPrefix}-langs`}
              type="text"
              value={people.defaultLanguages || ""}
              onChange={(e) => updateField("defaultLanguages", e.target.value)}
              placeholder="ex: Commun, Elfique"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-traits`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Traits physiques concis (`physicalTraits`)
            </label>
            <input
              id={`${idPrefix}-traits`}
              type="text"
              value={people.physicalTraits || ""}
              onChange={(e) => updateField("physicalTraits", e.target.value)}
              placeholder="ex: Fin et élancé, oreilles pointues..."
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-stone-800 space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`${idPrefix}-reperes`}
              className="block text-xs font-bold text-amber-300 uppercase tracking-wider"
            >
              Fiche de Repères Markdown (`reperes`)
            </label>
            <button
              type="button"
              onClick={generateReperes}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm bg-amber-950/70 border border-amber-800/80 text-amber-300 hover:bg-amber-900/70"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>✨ Générer / Synchroniser depuis la morphologie</span>
            </button>
          </div>

          <textarea
            id={`${idPrefix}-reperes`}
            rows={6}
            value={people.reperes || ""}
            onChange={(e) => updateField("reperes", e.target.value)}
            placeholder="**Âge de départ :** ...&#10;**Taille :** ..."
            className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
};
