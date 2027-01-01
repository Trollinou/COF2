import type React from "react";
import type {
  CharacterSheet,
  ProfileData,
  ProfileFamily,
  StatCode,
} from "../../../types/cof2";
import { isBookSourceEnabled } from "../../../config/sourceBooks";
import {
  getProfileById,
  getProfileHd,
  getProfileHpPerLevel,
} from "../../../engine/compendium";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Search,
  Shuffle,
} from "lucide-react";
import { SourceBadge } from "../../shared/SourceBadge";
import { Step2ProfileDetailPanel } from "./Step2ProfileDetailPanel";
import { ProfileStatFilterBar } from "./WizardStatFilterBar";

interface Step2ProfilesProps {
  character: CharacterSheet;
  update: (partial: Partial<CharacterSheet>) => void;
  selectedProfile?: ProfileData;
  handleSelectProfile: (profileId: string) => void;
  profileFamilyFilter: ProfileFamily | "all";
  setProfileFamilyFilter: (filter: ProfileFamily | "all") => void;
  profileSearch: string;
  setProfileSearch: (search: string) => void;
  profileStatFilters: readonly StatCode[];
  toggleProfileStatFilter: (stat: StatCode) => void;
  clearProfileStatFilters: () => void;
  filteredProfiles: ProfileData[];
  isCompagnonProfilesEnabled: boolean;
  isHistoricalPathsEnabled?: boolean;
  enabledProfilesCount: number;
  availableHybridProfiles: ProfileData[];
  onOpenOptions: () => void;
}

export const Step2Profiles: React.FC<Step2ProfilesProps> = ({
  character,
  update,
  selectedProfile,
  handleSelectProfile,
  profileFamilyFilter,
  setProfileFamilyFilter,
  profileSearch,
  setProfileSearch,
  profileStatFilters,
  toggleProfileStatFilter,
  clearProfileStatFilters,
  filteredProfiles,
  isCompagnonProfilesEnabled,
  isHistoricalPathsEnabled = false,
  enabledProfilesCount,
  availableHybridProfiles,
  onOpenOptions,
}) => {
  const isHybrid = Boolean(character.isHybrid);
  const secondaryProfile = character.secondaryProfileId
    ? getProfileById(character.secondaryProfileId)
    : undefined;
  const isSecondarySourceDisabled = Boolean(
    isHybrid &&
      secondaryProfile &&
      !isBookSourceEnabled(secondaryProfile.source, {
        compagnon: isCompagnonProfilesEnabled,
      }),
  );

  const handleToggleHybrid = (enable: boolean) => {
    const defaultSec = availableHybridProfiles[0]?.id || "druide";
    update(
      enable
        ? {
            isHybrid: true,
            secondaryProfileId: character.secondaryProfileId || defaultSec,
          }
        : { isHybrid: false, secondaryProfileId: undefined },
    );
  };

  const handleSelectSecondaryProfile = (secId: string) => {
    if (secId === character.profileId) return;
    update({ secondaryProfileId: secId });
  };

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 shadow-sm space-y-5">
      <div className="border-b border-stone-800 pb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif font-bold text-lg text-amber-200">
            Étape 2 : Choix du Profil (Classe)
          </h3>
          <p className="text-xs text-stone-400">
            Sélectionnez votre profil dans la liste à gauche. Sa description,
            ses caractéristiques clés et son équipement s'affichent
            instantanément à droite.
          </p>
        </div>
        <div className="text-xs font-mono text-stone-400">
          {filteredProfiles.length} profil
          {filteredProfiles.length > 1 ? "s" : ""} disponible
          {filteredProfiles.length > 1 ? "s" : ""}
        </div>
      </div>

      {/* Mode Switcher: Profil Standard vs Profil Hybride */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-stone-950 p-3 rounded-xl border border-stone-800">
        <div className="flex items-center space-x-2">
          <span className="text-xs text-stone-300 font-semibold">
            Mode de profil :
          </span>
          <div className="flex rounded-lg bg-stone-900 p-0.5 border border-stone-800 text-xs">
            <button
              type="button"
              onClick={() => handleToggleHybrid(false)}
              className={`px-3 py-1 rounded-sm font-medium transition ${
                !isHybrid
                  ? "bg-amber-600 text-stone-950 font-bold shadow-sm"
                  : "text-stone-400 hover:text-stone-200"
              }`}
            >
              Profil Standard
            </button>
            <button
              type="button"
              disabled={isHistoricalPathsEnabled}
              onClick={() => handleToggleHybrid(true)}
              title={
                isHistoricalPathsEnabled
                  ? "L'hybridation dès le niveau 1 est désactivée en mode Voies d'historique (disponible dès le niveau 2)"
                  : undefined
              }
              className={`px-3 py-1 rounded-sm font-medium transition flex items-center space-x-1.5 ${
                isHistoricalPathsEnabled
                  ? "text-stone-600 cursor-not-allowed opacity-50"
                  : isHybrid
                    ? "bg-amber-600 text-stone-950 font-bold shadow-sm"
                    : "text-stone-400 hover:text-stone-200"
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Profil Hybride (Avancé)</span>
            </button>
          </div>
        </div>

        {isHistoricalPathsEnabled && (
          <span className="text-[11px] text-emerald-300/90 bg-emerald-950/50 px-2.5 py-1 rounded-sm border border-emerald-800/60">
            Voies d&apos;historique (Atlas) : 1 seule voie de profil au niv. 1
            (hybridation disponible dès le niv. 2).
          </span>
        )}
        {!isHistoricalPathsEnabled && isHybrid && (
          <span className="text-[11px] text-amber-300/90 bg-amber-950/60 px-2.5 py-1 rounded-sm border border-amber-900/60">
            Règles COF2 chap. 9 : 1 Profil Principal + 1 Profil Secondaire
          </span>
        )}
      </div>

      {/* Hybrid Configuration Banner */}
      {isHybrid && selectedProfile && (
        <div className="bg-linear-to-r from-amber-950/50 via-stone-950 to-amber-950/50 p-4 rounded-xl border border-amber-800/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/40 pb-2">
            <div className="flex items-center space-x-2">
              <Shuffle className="w-4 h-4 text-amber-400" />
              <h4 className="font-serif font-bold text-sm text-amber-200">
                Configuration du Profil Hybride (Niveau 1)
              </h4>
            </div>
            <div className="text-xs text-amber-300 font-mono">
              PV Niv 1 ={" "}
              {getProfileHpPerLevel(selectedProfile, character.profileFamily)} (
              {selectedProfile.name}) +{" "}
              {secondaryProfile
                ? getProfileHpPerLevel(
                    secondaryProfile,
                    character.profileFamily,
                  )
                : 4}{" "}
              ({secondaryProfile?.name || "Secondaire"}) + CON
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="bg-stone-900/80 p-3 rounded-lg border border-amber-900/40 space-y-1">
              <div className="text-[10px] uppercase font-bold text-amber-400">
                Profil Principal :
              </div>
              <div className="text-xs text-stone-200 font-semibold">
                {selectedProfile.name} (
                {selectedProfile.isFamilySelectable
                  ? character.profileFamily || "Famille au choix"
                  : selectedProfile.family}
                )
              </div>
              <p className="text-[11px] text-stone-400 leading-relaxed">
                Fixe le Dé de Récupération (
                <strong>
                  {getProfileHd(selectedProfile, character.profileFamily) ??
                    "selon famille"}
                </strong>
                ), les avantages de famille et l'équipement par défaut.
                Choisissez-le dans la liste de gauche.
              </p>
            </div>

            <div className="bg-stone-900/80 p-3 rounded-lg border border-amber-900/40 space-y-2">
              <div className="text-[10px] uppercase font-bold text-amber-400">
                Profil Secondaire :
              </div>
              <select
                value={character.secondaryProfileId || ""}
                onChange={(e) => handleSelectSecondaryProfile(e.target.value)}
                className="w-full bg-stone-950 border border-amber-700/60 rounded-sm px-2.5 py-1.5 text-xs text-amber-200 focus:outline-none focus:border-amber-400"
              >
                {availableHybridProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.source === "compagnon" ? " [Compagnon]" : ""} (
                    {p.family ?? "Au choix"} • {getProfileHpPerLevel(p)} PV/niv)
                  </option>
                ))}
              </select>
              {isSecondarySourceDisabled && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-sm bg-amber-950/40 border border-amber-700/60 text-[11px] text-amber-200">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>
                      Ce profil secondaire provient d'une extension désactivée.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenOptions}
                    className="underline font-semibold hover:text-amber-100 shrink-0"
                  >
                    Options
                  </button>
                </div>
              )}
              <p className="text-[11px] text-stone-400 leading-relaxed">
                Apporte 5 voies supplémentaires accessibles et la maîtrise de
                toutes ses armes & armures dès le niveau 1.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* GAUCHE : LISTE DES PROFILS */}
        <div className="lg:col-span-4 xl:col-span-4 space-y-2.5">
          {/* Filtres par famille & Recherche */}
          <div className="space-y-2">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 bg-stone-950 p-1 rounded-lg border border-stone-800 text-[11px]">
              {(
                [
                  "all",
                  "Aventuriers",
                  "Combattants",
                  "Mages",
                  "Mystiques",
                ] as const
              ).map((fam) => (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setProfileFamilyFilter(fam)}
                  className={`py-1 px-1 rounded-sm text-center font-medium transition truncate ${
                    profileFamilyFilter === fam
                      ? "bg-amber-600 text-stone-950 font-bold shadow-sm"
                      : "text-stone-400 hover:text-stone-200"
                  }`}
                >
                  {fam === "all"
                    ? `Tous (${enabledProfilesCount})`
                    : `${fam.slice(0, 5)}.`}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-500" />
              <input
                type="text"
                value={profileSearch}
                onChange={(e) => setProfileSearch(e.target.value)}
                placeholder="Filtrer (nom, tagline, FOR, INT...)"
                className="w-full bg-stone-950 border border-stone-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-stone-200 placeholder:text-stone-500 focus:border-amber-600 focus:outline-none"
              />
            </div>

            <ProfileStatFilterBar
              statFilters={profileStatFilters}
              onToggle={toggleProfileStatFilter}
              onClear={clearProfileStatFilters}
            />
          </div>

          {/* Liste défilante des profils */}
          <div className="max-h-[620px] overflow-y-auto space-y-1.5 pr-1.5">
            {filteredProfiles.map((prof) => {
              const isSelected = prof.id === character.profileId;
              const isSecondary =
                isHybrid && prof.id === character.secondaryProfileId;

              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => handleSelectProfile(prof.id)}
                  className={`w-full p-2.5 rounded-lg border text-left transition flex items-center justify-between gap-2 ${
                    isSelected
                      ? "bg-amber-950/60 border-amber-500 shadow-md ring-1 ring-amber-500"
                      : isSecondary
                        ? "bg-purple-950/40 border-purple-500/80 hover:border-purple-400"
                        : "bg-stone-950/70 border-stone-800/80 hover:border-stone-700 hover:bg-stone-900/60"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-serif font-bold text-sm truncate ${isSelected ? "text-amber-200" : isSecondary ? "text-purple-200" : "text-stone-200"}`}
                        >
                          {prof.name}
                        </span>
                        <SourceBadge source={prof.source} />
                        {isSecondary && (
                          <span className="text-[9px] bg-purple-900 text-purple-200 px-1.5 py-0.2 rounded-sm font-bold uppercase shrink-0">
                            Secondaire
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-stone-400 shrink-0">
                        {getProfileHpPerLevel(prof)} PV •{" "}
                        {prof.isFamilySelectable
                          ? "DR var."
                          : getProfileHd(prof)}
                      </span>
                    </div>

                    <div className="text-[11px] text-stone-400 truncate mt-0.5">
                      {prof.tagline}
                    </div>

                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[9px] text-stone-500 uppercase font-semibold">
                        Clés :
                      </span>
                      {prof.primaryStats.map((st, idx) => (
                        <span
                          key={st}
                          className={`px-1 py-0.2 rounded-sm text-[9px] font-mono font-bold ${
                            idx === 0
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : "bg-stone-900 text-stone-400 border border-stone-800"
                          }`}
                        >
                          {st}
                        </span>
                      ))}
                    </div>
                  </div>

                  {isSelected ? (
                    <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                  )}
                </button>
              );
            })}

            {filteredProfiles.length === 0 && (
              <div className="text-center py-8 text-xs text-stone-500 italic">
                Aucun profil ne correspond à votre recherche.
              </div>
            )}
          </div>
        </div>

        {/* DROITE : DÉTAIL DU PROFIL SÉLECTIONNÉ */}
        <Step2ProfileDetailPanel
          character={character}
          selectedProfile={selectedProfile}
          isCompagnonProfilesEnabled={isCompagnonProfilesEnabled}
          onOpenOptions={onOpenOptions}
          update={update}
        />
      </div>
    </div>
  );
};
