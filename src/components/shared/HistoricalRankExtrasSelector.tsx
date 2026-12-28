import type React from "react";
import { Briefcase, Shield, Sparkles } from "lucide-react";
import {
  EXPERT_PROFESSION_PRESETS,
  getArmorById,
  getEligibleSecondePeauArmors,
} from "../../engine/compendium";
import type { CharacterSheet } from "../../types/cof2";

interface HistoricalRankExtrasSelectorProps {
  character: CharacterSheet;
  pathId: string;
  rankNumber: number;
  readOnly?: boolean;
  onChangeProfession?: (value: string) => void;
  onChangeSpecialTalent?: (value: string) => void;
  onChangeChoice?: (choiceKey: string, optionId: string) => void;
}

/**
 * Sélecteurs dédiés aux rangs de Voies d'historique sans choiceOptions générique :
 * - Expert R1 : métier exercé
 * - Expert R3 : talent spécial
 * - Homme d'armes R2 : armure de prédilection (Seconde peau)
 */
export const HistoricalRankExtrasSelector: React.FC<
  HistoricalRankExtrasSelectorProps
> = ({
  character,
  pathId,
  rankNumber,
  readOnly = false,
  onChangeProfession,
  onChangeSpecialTalent,
  onChangeChoice,
}) => {
  if (pathId === "voie-de-l-expert-professionnel" && rankNumber === 1) {
    const profession = character.expertProfession || "";
    if (readOnly) {
      if (!profession.trim()) return null;
      return (
        <div className="mt-2 ml-7 flex items-center gap-2 text-xs text-indigo-200">
          <Briefcase className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>Métier choisi :</span>
          <span className="px-2 py-0.5 rounded-sm bg-indigo-950/70 border border-indigo-700/60 font-semibold">
            {profession}
          </span>
        </div>
      );
    }

    return (
      <div className="mt-2.5 ml-7 p-2.5 bg-stone-900 border border-indigo-800/60 rounded-lg space-y-2">
        <div className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5">
          <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
          <span>Profession de l&apos;Expert (obligatoire) :</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {EXPERT_PROFESSION_PRESETS.map((preset) => {
            const active =
              profession.trim().toLowerCase() === preset.label.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeProfession?.(preset.label)}
                className={`px-2 py-0.5 rounded-sm text-[10px] border transition ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-500 font-bold"
                    : "bg-stone-950 text-stone-300 border-stone-800 hover:border-indigo-700"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <input
          type="text"
          value={profession}
          onChange={(e) => onChangeProfession?.(e.target.value)}
          placeholder="Ex: Boulanger, Forgeron, Herboriste, Horloger..."
          className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-xs text-stone-200 focus:border-indigo-500 focus:outline-none"
        />
      </div>
    );
  }

  if (pathId === "voie-de-l-expert-professionnel" && rankNumber === 3) {
    const talent =
      character.expertSpecialTalent ||
      character.pathRankChoices?.["voie-de-l-expert-professionnel_3"] ||
      "";
    const matchingPreset = EXPERT_PROFESSION_PRESETS.find(
      (p) =>
        p.label.toLowerCase() ===
        (character.expertProfession || "").trim().toLowerCase(),
    );

    if (readOnly) {
      if (!talent.trim()) return null;
      return (
        <div className="mt-2 ml-7 p-2 rounded-sm bg-indigo-950/40 border border-indigo-800/50 text-xs text-indigo-200 flex items-start gap-2">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Talent spécial :</span> {talent}
          </div>
        </div>
      );
    }

    return (
      <div className="mt-2.5 ml-7 p-2.5 bg-stone-900 border border-indigo-800/60 rounded-lg space-y-2">
        <div className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          <span>Talent spécial de métier (rang 3, obligatoire) :</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {matchingPreset && (
            <button
              type="button"
              onClick={() =>
                onChangeSpecialTalent?.(matchingPreset.talentSummary)
              }
              className="px-2 py-0.5 rounded-sm text-[10px] border bg-indigo-950/80 text-indigo-200 border-indigo-700 hover:bg-indigo-800 transition"
            >
              Appliquer l&apos;exemple ({matchingPreset.label})
            </button>
          )}
          {!matchingPreset &&
            EXPERT_PROFESSION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeSpecialTalent?.(preset.talentSummary)}
                className="px-2 py-0.5 rounded-sm text-[10px] border bg-stone-950 text-stone-300 border-stone-800 hover:border-indigo-700 transition"
              >
                Ex. {preset.label}
              </button>
            ))}
        </div>
        <textarea
          rows={2}
          value={talent}
          onChange={(e) => onChangeSpecialTalent?.(e.target.value)}
          placeholder="Décrivez la capacité spéciale liée au métier (en accord avec le MJ)..."
          className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-xs text-stone-200 focus:border-indigo-500 focus:outline-none"
        />
      </div>
    );
  }

  if (pathId === "voie-de-l-homme-d-armes" && rankNumber === 2) {
    const choiceKey = "voie-de-l-homme-d-armes_2";
    const chosenId = character.pathRankChoices?.[choiceKey] || "";
    const chosenArmor = chosenId ? getArmorById(chosenId) : undefined;
    const eligibleArmors = getEligibleSecondePeauArmors(character.peopleId);

    if (readOnly) {
      if (!chosenArmor) return null;
      return (
        <div className="mt-2 ml-7 flex items-center gap-2 text-xs text-indigo-200">
          <Shield className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>Armure de prédilection :</span>
          <span className="px-2 py-0.5 rounded-sm bg-indigo-950/70 border border-indigo-700/60 font-semibold">
            {chosenArmor.name} (DEF +{chosenArmor.def}, malus réduit de 1)
          </span>
        </div>
      );
    }

    return (
      <div className="mt-2.5 ml-7 p-2.5 bg-stone-900 border border-indigo-800/60 rounded-lg space-y-1.5">
        <div className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-indigo-400" />
          <span>
            Armure de prédilection (Seconde peau — maîtrise + -1 malus) :
          </span>
        </div>
        <select
          value={chosenId}
          onChange={(e) => onChangeChoice?.(choiceKey, e.target.value)}
          className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-xs text-stone-200 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">— Choisir une armure de prédilection —</option>
          {eligibleArmors.map((armor) => (
            <option key={armor.id} value={armor.id}>
              {armor.name} (DEF +{armor.def} • AGI max +{armor.maxAgi ?? "—"})
            </option>
          ))}
        </select>
        <p className="text-[10px] text-stone-400">
          La Plaque complète reste réservée au Chevalier (Voie de la noblesse
          R3).
        </p>
      </div>
    );
  }

  return null;
};
