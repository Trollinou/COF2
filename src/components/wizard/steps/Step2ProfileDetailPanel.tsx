import type React from "react";
import { AlertTriangle, Sparkles, Target } from "lucide-react";
import { isBookSourceEnabled } from "../../../config/sourceBooks";
import {
  STAT_NAMES,
  getPathById,
  getProfileBonusDR,
  getProfileBonusPC,
  getProfileHd,
  getProfileHpPerLevel,
} from "../../../engine/compendium";
import type { CharacterSheet, ProfileData } from "../../../types/cof2";
import { SourceBadge } from "../../shared/SourceBadge";

interface Step2ProfileDetailPanelProps {
  character: CharacterSheet;
  selectedProfile?: ProfileData;
  isCompagnonProfilesEnabled: boolean;
  onOpenOptions: () => void;
  update: (partial: Partial<CharacterSheet>) => void;
}

export const Step2ProfileDetailPanel: React.FC<
  Step2ProfileDetailPanelProps
> = ({
  character,
  selectedProfile,
  isCompagnonProfilesEnabled,
  onOpenOptions,
  update,
}) => {
  if (!selectedProfile) {
    return (
      <div className="lg:col-span-8 xl:col-span-8 bg-stone-950/70 border border-stone-800 rounded-xl p-10 text-center space-y-2">
        <p className="text-sm font-serif font-bold text-amber-200">
          Aucun profil sélectionné
        </p>
        <p className="text-xs text-stone-400">
          Choisissez un profil dans la liste à gauche pour découvrir ses
          caractéristiques clés, ses voies et ses règles d'équipement.
        </p>
      </div>
    );
  }

  const isProfileSourceDisabled = !isBookSourceEnabled(selectedProfile.source, {
    compagnon: isCompagnonProfilesEnabled,
  });

  return (
    <div className="lg:col-span-8 xl:col-span-8 space-y-4">
      {isProfileSourceDisabled && (
        <div className="bg-amber-950/40 border border-amber-700/70 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Ce profil provient d'une extension actuellement désactivée. La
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

      {/* PARTIE DROITE SUPÉRIEURE : PRÉSENTATION & CARACS CLÉS */}
      <div className="bg-stone-950 p-4 sm:p-5 rounded-xl border border-stone-800 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-serif font-bold text-amber-200 text-base">
              {selectedProfile.name}
            </h4>
            <SourceBadge source={selectedProfile.source} size="md" />
            <span className="text-[10px] px-2 py-0.5 rounded-sm bg-amber-950 text-amber-300 border border-amber-800 font-medium">
              Famille :{" "}
              {selectedProfile.isFamilySelectable
                ? character.profileFamily || "À choisir"
                : selectedProfile.family}
            </span>
          </div>
          <div className="text-xs text-stone-400 font-mono">
            {getProfileHpPerLevel(selectedProfile, character.profileFamily)}{" "}
            PV/niv • DR :{" "}
            {getProfileHd(selectedProfile, character.profileFamily) ??
              "selon famille"}
            {getProfileBonusPC(selectedProfile, character.profileFamily) > 0 &&
              ` • +${getProfileBonusPC(selectedProfile, character.profileFamily)} PC`}
            {getProfileBonusDR(selectedProfile, character.profileFamily) > 0 &&
              ` • +${getProfileBonusDR(selectedProfile, character.profileFamily)} DR`}
          </div>
        </div>

        {selectedProfile.isFamilySelectable && (
          <div className="bg-purple-950/40 border border-purple-800/70 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>Famille d'intégration du Psionique * :</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-sm bg-purple-900/80 text-purple-200 font-mono">
                {character.profileFamily || "Non choisie"}
              </span>
            </div>
            <p className="text-[11px] text-stone-300 leading-relaxed">
              Le Psionique ne dépend d'aucune famille par défaut. Votre choix
              détermine votre dé de récupération (DR), vos bonus éventuels et
              vos voies de prestige accessibles dès le niveau 5 :
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                ["Aventuriers", "Combattants", "Mages", "Mystiques"] as const
              ).map((fam) => {
                const isChosen = character.profileFamily === fam;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => update({ profileFamily: fam })}
                    className={`p-2 rounded-lg border text-left transition ${
                      isChosen
                        ? "bg-purple-900/70 border-purple-400 text-purple-100 shadow-md ring-1 ring-purple-400"
                        : "bg-stone-900/90 border-stone-800 text-stone-400 hover:text-stone-200 hover:border-stone-700"
                    }`}
                  >
                    <div className="font-bold text-xs">{fam}</div>
                    <div className="text-[10px] opacity-80 mt-0.5 font-mono">
                      {fam === "Aventuriers" && "DR d8 • +1 PC"}
                      {fam === "Combattants" && "DR d10"}
                      {fam === "Mages" && "DR d6 • +1 cap. niv. 1"}
                      {fam === "Mystiques" && "DR d8 • +1 DR"}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-xs text-amber-200/90 font-medium italic">
          « {selectedProfile.tagline} »
        </div>

        <p className="text-xs text-stone-300 leading-relaxed whitespace-pre-line bg-stone-900/40 p-3 rounded-lg border border-stone-800">
          {selectedProfile.description}
        </p>

        {/* Caractéristiques privilégiées recommandées */}
        <div className="bg-amber-950/20 border border-amber-900/50 rounded-lg p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-300">
              <Target className="w-3.5 h-3.5 text-amber-400" />
              <span>
                Caractéristiques clés recommandées pour {selectedProfile.name} :
              </span>
            </div>
            <div className="text-[11px] text-stone-400">
              Privilégiez vos meilleures valeurs à l'Étape 3 sur ces
              caractéristiques :
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            {selectedProfile.primaryStats.map((st, idx) => (
              <div
                key={st}
                className="flex items-center space-x-1 px-2 py-0.5 rounded-sm bg-stone-900 border border-amber-700/60"
              >
                <span className="text-[10px] text-stone-400">#{idx + 1}</span>
                <strong className="text-amber-300 text-xs font-mono">
                  {st}
                </strong>
                <span className="text-[10px] text-stone-400">
                  ({STAT_NAMES[st]})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PARTIE DROITE INFÉRIEURE : ÉQUIPEMENT & VOIES */}
      <div className="bg-stone-950 p-4 sm:p-5 rounded-xl border border-stone-800 space-y-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-stone-900/50 p-3 rounded-lg border border-stone-800">
            <strong className="text-amber-300 block mb-1">
              Armes &amp; armures maîtrisées :
            </strong>
            <div className="text-stone-300 leading-relaxed whitespace-pre-line text-[11px]">
              {selectedProfile.weaponsAndArmor}
            </div>
          </div>

          <div className="bg-stone-900/50 p-3 rounded-lg border border-stone-800">
            <strong className="text-amber-300 block mb-1">
              Équipement de départ :
            </strong>
            <div className="text-stone-300 leading-relaxed whitespace-pre-line text-[11px]">
              {selectedProfile.startingEquipment}
            </div>
          </div>
        </div>

        {/* 5 Voies accessibles */}
        <div>
          <span className="text-xs font-semibold text-amber-300 block mb-1.5">
            Les 5 voies accessibles à ce profil :
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {selectedProfile.paths.map((pid) => {
              const pth = getPathById(pid);
              return (
                <div
                  key={pid}
                  className="bg-stone-900 text-stone-200 border border-stone-700/80 p-2.5 rounded-lg text-xs"
                >
                  <div className="font-serif font-medium text-amber-200">
                    {pth?.name || pid}
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    5 rangs de capacités
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
