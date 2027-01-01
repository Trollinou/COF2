import type React from "react";
import { useId, useState } from "react";
import { BookOpen, Bookmark, FileText, Shield, Users } from "lucide-react";
import type {
  ArmorItem,
  BookSource,
  PathData,
  PeopleData,
  PeopleFixedSex,
  WeaponItem,
} from "../../../../src/types/cof2.ts";
import { PeopleEquipmentTab } from "./people/PeopleEquipmentTab";
import { PeopleLoreMorphologyTab } from "./people/PeopleLoreMorphologyTab";
import { PeopleNamesTab } from "./people/PeopleNamesTab";
import { PeopleStatsPathsTab } from "./people/PeopleStatsPathsTab";

interface PeopleFormProps {
  people: PeopleData;
  allPaths: PathData[];
  allArmors: ArmorItem[];
  allWeapons: WeaponItem[];
  onChange: (updated: PeopleData) => void;
}

export const PeopleForm: React.FC<PeopleFormProps> = ({
  people,
  allPaths,
  allArmors,
  allWeapons,
  onChange,
}) => {
  const idPrefix = useId();
  const [activeTab, setActiveTab] = useState<
    "stats" | "equipment" | "lore" | "names"
  >("stats");

  const updateField = <K extends keyof PeopleData>(
    field: K,
    value: PeopleData[K],
  ) => {
    onChange({ ...people, [field]: value });
  };

  const racialPaths = allPaths.filter((p) => p.type === "racial");

  return (
    <div className="space-y-6 max-w-4xl pb-16">
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-bold text-stone-100">
              Peuple : {people.name || "(Sans nom)"}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded-sm bg-amber-950/60 border border-amber-800/60 text-amber-300 font-mono">
              {people.id}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-sm bg-stone-800 border border-stone-700 text-stone-300 font-mono uppercase">
              {people.source || "base"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-id`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Identifiant (kebab-case)
            </label>
            <input
              id={`${idPrefix}-id`}
              type="text"
              value={people.id}
              onChange={(e) =>
                updateField(
                  "id",
                  e.target.value.toLowerCase().replace(/\s+/g, "-"),
                )
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm font-mono text-amber-300 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-name`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Nom du Peuple
            </label>
            <input
              id={`${idPrefix}-name`}
              type="text"
              value={people.name}
              onChange={(e) => updateField("name", e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-source`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Ouvrage Source
            </label>
            <select
              id={`${idPrefix}-source`}
              value={people.source || "base"}
              onChange={(e) =>
                updateField("source", e.target.value as BookSource)
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="base">Livre de Base (base)</option>
              <option value="compagnon">Compagnon (compagnon)</option>
              <option value="couronne">Couronne (couronne)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-fixed-sex`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Genre imposé (fixedSex)
            </label>
            <select
              id={`${idPrefix}-fixed-sex`}
              value={people.fixedSex || ""}
              onChange={(e) => {
                const value = e.target.value as PeopleFixedSex | "";
                if (value === "") {
                  const next = { ...people };
                  delete next.fixedSex;
                  onChange(next);
                } else {
                  updateField("fixedSex", value);
                }
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Libre (Masculin / Féminin)</option>
              <option value="Masculin">Masculin</option>
              <option value="Féminin">Féminin</option>
              <option value="Asexué">Asexué</option>
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-stone-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("stats")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === "stats"
              ? "bg-amber-600 text-stone-950 shadow-sm"
              : "bg-stone-900/80 text-stone-400 hover:bg-stone-800 hover:text-stone-200"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>1. Caractéristiques &amp; Voies</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("equipment")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === "equipment"
              ? "bg-amber-600 text-stone-950 shadow-sm"
              : "bg-stone-900/80 text-stone-400 hover:bg-stone-800 hover:text-stone-200"
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>
            2. Équipement &amp; Taille{" "}
            {people.equipmentRules ? "(Règles actives)" : ""}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("lore")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === "lore"
              ? "bg-amber-600 text-stone-950 shadow-sm"
              : "bg-stone-900/80 text-stone-400 hover:bg-stone-800 hover:text-stone-200"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>3. Lore, Morphologie &amp; RP</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("names")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === "names"
              ? "bg-amber-600 text-stone-950 shadow-sm"
              : "bg-stone-900/80 text-stone-400 hover:bg-stone-800 hover:text-stone-200"
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span>4. Banque de Noms</span>
        </button>
      </div>

      {activeTab === "stats" && (
        <PeopleStatsPathsTab
          people={people}
          racialPaths={racialPaths}
          updateField={updateField}
        />
      )}

      {activeTab === "equipment" && (
        <PeopleEquipmentTab
          people={people}
          allArmors={allArmors}
          allWeapons={allWeapons}
          updateField={updateField}
        />
      )}

      {activeTab === "lore" && (
        <PeopleLoreMorphologyTab people={people} updateField={updateField} />
      )}

      {activeTab === "names" && (
        <PeopleNamesTab people={people} updateField={updateField} />
      )}
    </div>
  );
};
