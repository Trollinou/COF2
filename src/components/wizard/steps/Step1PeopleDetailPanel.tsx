import type React from "react";
import { useId } from "react";
import { AlertTriangle } from "lucide-react";
import { commands } from "@platform";
import { isBookSourceEnabled } from "../../../config/sourceBooks";
import { STAT_NAMES, getPathById } from "../../../engine/compendium";
import type { CharacterSheet, PeopleData, StatCode } from "../../../types/cof2";
import { SourceBadge } from "../../shared/SourceBadge";
import { Step1VariableAgeSelector } from "./Step1VariableAgeSelector";

interface Step1PeopleDetailPanelProps {
  character: CharacterSheet;
  selectedPeople?: PeopleData;
  isCompagnonPeoplesEnabled: boolean;
  isVariableAgeEnabled: boolean;
  onOpenOptions: () => void;
  update: (partial: Partial<CharacterSheet>) => void;
  onChange: (updated: CharacterSheet) => void;
}

export const Step1PeopleDetailPanel: React.FC<Step1PeopleDetailPanelProps> = ({
  character,
  selectedPeople,
  isCompagnonPeoplesEnabled,
  isVariableAgeEnabled,
  onOpenOptions,
  update,
  onChange,
}) => {
  const idPrefix = useId();
  if (!selectedPeople) {
    return (
      <div className="lg:col-span-8 xl:col-span-8 bg-stone-950/70 border border-stone-800 rounded-xl p-10 text-center space-y-2">
        <p className="text-sm font-serif font-bold text-amber-200">
          Aucun peuple sélectionné
        </p>
        <p className="text-xs text-stone-400">
          Choisissez un peuple dans la liste à gauche pour consulter ses
          caractéristiques, ses modificateurs raciaux et ses traits culturels.
        </p>
      </div>
    );
  }

  const fixedMaluses = Object.entries(selectedPeople.stats || {}).filter(
    ([, val]) => (val || 0) < 0,
  );
  const hasChoiceMalus = (selectedPeople.statChoices || []).some(
    (c) => c.value < 0,
  );

  const isPeopleSourceDisabled = !isBookSourceEnabled(
    selectedPeople.source,
    isCompagnonPeoplesEnabled,
  );
  const visibleRacialPaths = selectedPeople.selectableRacialPaths?.filter(
    (pathId) =>
      pathId !== "voie-du-demi-elfe" ||
      isCompagnonPeoplesEnabled ||
      character.selectedPathIds.includes(pathId),
  );

  return (
    <div className="lg:col-span-8 xl:col-span-8 space-y-4">
      {isPeopleSourceDisabled && (
        <div className="bg-amber-950/40 border border-amber-700/70 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Ce peuple provient d'une extension actuellement désactivée. La
              sélection existante est conservée intacte.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenOptions}
            className="px-2.5 py-1 rounded-sm bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-[11px] transition shrink-0"
          >
            Ouvrir Options
          </button>
        </div>
      )}

      {/* PARTIE DROITE SUPÉRIEURE : DESCRIPTION & LORE */}
      <div className="bg-stone-950 p-4 sm:p-5 rounded-xl border border-stone-800 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
          <div className="flex items-center gap-2">
            <h4 className="font-serif font-bold text-amber-200 text-base">
              {selectedPeople.name}
            </h4>
            <SourceBadge source={selectedPeople.source} size="md" />
          </div>
          <span className="text-xs text-stone-400 font-mono">
            Espérance de vie :{" "}
            <strong className="text-amber-200">
              {selectedPeople.lifeExpectancy}
            </strong>
          </span>
        </div>

        <p className="text-xs text-stone-300 leading-relaxed">
          {selectedPeople.description}
        </p>

        {selectedPeople.interpretationTip && (
          <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-900/40 text-xs text-amber-200/90 leading-relaxed">
            <strong className="text-amber-300 block mb-0.5">
              Conseils d'interprétation :
            </strong>
            {selectedPeople.interpretationTip}
          </div>
        )}

        <div>
          <span className="text-[11px] font-semibold text-stone-400 block mb-1">
            Traits physiques distinctifs :
          </span>
          <p className="text-xs text-stone-300 italic bg-stone-900/50 p-2.5 rounded-sm border border-stone-800">
            « {selectedPeople.physicalTraits} »
          </p>
        </div>
      </div>

      {/* PARTIE DROITE INFÉRIEURE : REPÈRES, DÉTAILS & OPTIONS MÉCANIQUES */}
      <div className="bg-stone-950 p-4 sm:p-5 rounded-xl border border-stone-800 space-y-4 shadow-xs">
        {/* Repères métriques */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-stone-900/60 p-3 rounded-lg border border-stone-800/80">
          <div>
            <span className="text-stone-400 block font-semibold text-[10px] uppercase">
              Âge de départ
            </span>
            <span className="text-stone-200 font-medium">
              {selectedPeople.startingAge}
            </span>
          </div>
          <div>
            <span className="text-stone-400 block font-semibold text-[10px] uppercase">
              Taille typique
            </span>
            <span className="text-stone-200 font-medium">
              {selectedPeople.heightRange}
            </span>
          </div>
          <div>
            <span className="text-stone-400 block font-semibold text-[10px] uppercase">
              Poids typique
            </span>
            <span className="text-stone-200 font-medium">
              {selectedPeople.weightRange}
            </span>
          </div>
          <div>
            <span className="text-stone-400 block font-semibold text-[10px] uppercase">
              Langue(s)
            </span>
            <span
              className="text-amber-200 font-medium truncate block"
              title={selectedPeople.defaultLanguages}
            >
              {selectedPeople.defaultLanguages}
            </span>
          </div>
        </div>

        {/* Voie culturelle Demi-elfe */}
        {visibleRacialPaths && visibleRacialPaths.length > 0 && (
          <div className="bg-amber-950/30 p-3.5 rounded-lg border border-amber-700/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-serif font-bold text-amber-200 text-xs">
                Héritage culturel du Demi-elfe (Voie de Peuple) :
              </span>
              <span className="text-[11px] text-stone-400">
                {isCompagnonPeoplesEnabled
                  ? "Règles COF2 & Compagnon"
                  : "Règles COF2"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleRacialPaths.map((pathId) => {
                const pth = getPathById(pathId);
                const isChosen = character.selectedPathIds.includes(pathId);
                const isDemiElfeCompagnonPath = pathId === "voie-du-demi-elfe";
                return (
                  <button
                    key={pathId}
                    type="button"
                    onClick={async () => {
                      const rec = await commands.applyRacialDefaultsCharacter(
                        character,
                        "demi-elfe",
                        pathId,
                        true,
                      );
                      const updated = rec;
                      if (character.racialStatChoices?.length) {
                        updated.racialStatChoices = character.racialStatChoices;
                      }
                      onChange(updated);
                    }}
                    className={`p-2.5 rounded-sm text-left border text-xs transition flex flex-col justify-between ${
                      isChosen
                        ? "bg-amber-600 text-stone-950 font-bold border-amber-500 shadow-sm"
                        : "bg-stone-900 text-stone-300 border-stone-700 hover:border-amber-600"
                    }`}
                  >
                    <div className="font-serif flex items-center justify-between gap-1.5">
                      <span>{pth?.name || pathId}</span>
                      {isDemiElfeCompagnonPath && (
                        <SourceBadge source="compagnon" />
                      )}
                    </div>
                    <div className="text-[10px] opacity-80 font-normal mt-0.5">
                      {pathId.includes("humain")
                        ? "Culture & éducation humaine"
                        : pathId.includes("haut")
                          ? "Culture des Elfes hauts"
                          : pathId.includes("sylvain")
                            ? "Culture des Elfes sylvains"
                            : "Voie propre du Demi-elfe"}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Modificateurs raciaux (Bonus & Malus) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-800">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-emerald-400">
              Bonus raciaux
            </div>

            {(selectedPeople.statChoices || []).map((choice, cIdx) => {
              if (choice.value <= 0) return null;
              const isAny = choice.options.includes("ANY_LOWEST");
              const currentVal = character.racialStatChoices?.[cIdx] || "";
              const signStr = `+${choice.value}`;

              return (
                <div key={`b_choice_${cIdx}`}>
                  <label
                    htmlFor={`${idPrefix}-bonus-${cIdx}`}
                    className="block text-xs font-medium text-stone-300 mb-1"
                  >
                    {isAny
                      ? `Bonus racial au choix (${signStr}) :`
                      : `Choix du bonus (${signStr}) :`}
                  </label>
                  <select
                    id={`${idPrefix}-bonus-${cIdx}`}
                    value={currentVal}
                    onChange={(e) => {
                      const nextChoices = (
                        selectedPeople.statChoices || []
                      ).map((_, idx) => {
                        if (idx === cIdx) return e.target.value as StatCode;
                        return (character.racialStatChoices?.[idx] ||
                          "") as StatCode;
                      });
                      update({
                        racialStatChoices: nextChoices,
                      });
                    }}
                    className={`w-full bg-stone-900 border rounded-sm px-2.5 py-1.5 text-xs text-stone-200 ${
                      !currentVal ? "border-amber-600/70" : "border-stone-700"
                    }`}
                  >
                    <option value="">— Choisir une caractéristique —</option>
                    {(isAny
                      ? ([
                          "FOR",
                          "AGI",
                          "CON",
                          "PER",
                          "INT",
                          "VOL",
                          "CHA",
                        ] as StatCode[])
                      : (choice.options as StatCode[])
                    ).map((code) => (
                      <option key={code} value={code}>
                        {signStr} en {STAT_NAMES[code]} ({code})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}

            {Object.entries(selectedPeople.stats || {})
              .filter(([, val]) => (val || 0) > 0)
              .map(([code, val]) => (
                <div key={`b_fixed_${code}`}>
                  <span className="block text-xs font-medium text-stone-300 mb-1">
                    Bonus racial (Fixe) :
                  </span>
                  <div className="w-full bg-stone-900/60 border border-stone-800 rounded-sm px-2.5 py-1.5 text-xs text-emerald-300 font-medium">
                    +{val} en {STAT_NAMES[code as StatCode]} ({code})
                  </div>
                </div>
              ))}
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-red-400">
              Malus raciaux
            </div>

            {(selectedPeople.statChoices || []).map((choice, cIdx) => {
              if (choice.value >= 0) return null;
              const currentVal = character.racialStatChoices?.[cIdx] || "";

              return (
                <div key={`m_choice_${cIdx}`}>
                  <label
                    htmlFor={`${idPrefix}-malus-${cIdx}`}
                    className="block text-xs font-medium text-stone-300 mb-1"
                  >
                    Choix du malus ({choice.value}) :
                  </label>
                  <select
                    id={`${idPrefix}-malus-${cIdx}`}
                    value={currentVal}
                    onChange={(e) => {
                      const nextChoices = (
                        selectedPeople.statChoices || []
                      ).map((_, idx) => {
                        if (idx === cIdx) return e.target.value as StatCode;
                        return (character.racialStatChoices?.[idx] ||
                          "") as StatCode;
                      });
                      update({
                        racialStatChoices: nextChoices,
                      });
                    }}
                    className={`w-full bg-stone-900 border rounded-sm px-2.5 py-1.5 text-xs text-stone-200 ${
                      !currentVal ? "border-amber-600/70" : "border-stone-700"
                    }`}
                  >
                    <option value="">— Choisir une caractéristique —</option>
                    {(choice.options as StatCode[]).map((opt) => (
                      <option key={opt} value={opt}>
                        {choice.value} en {STAT_NAMES[opt]} ({opt})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}

            {fixedMaluses.length === 0 && !hasChoiceMalus ? (
              <div className="text-xs text-stone-500 italic">
                Aucun malus racial pour ce peuple.
              </div>
            ) : (
              fixedMaluses.map(([code, val]) => (
                <div key={`m_fixed_${code}`}>
                  <span className="block text-xs font-medium text-stone-300 mb-1">
                    Malus racial (Fixe) :
                  </span>
                  <div className="w-full bg-stone-900/60 border border-stone-800 rounded-sm px-2.5 py-1.5 text-xs text-red-300 font-medium">
                    {val} en {STAT_NAMES[code as StatCode]} ({code})
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Rappel des limitations morphologiques */}
        {selectedPeople.equipmentRules?.summary && (
          <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-800/50 flex items-start space-x-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-300 block mb-0.5">
                Règles morphologiques ({selectedPeople.name}) :
              </strong>
              <p className="text-stone-300 text-[11px] leading-relaxed">
                {selectedPeople.equipmentRules.summary}
              </p>
            </div>
          </div>
        )}

        <Step1VariableAgeSelector
          character={character}
          selectedPeople={selectedPeople}
          isVariableAgeEnabled={isVariableAgeEnabled}
          onOpenOptions={onOpenOptions}
          update={update}
        />
      </div>
    </div>
  );
};
