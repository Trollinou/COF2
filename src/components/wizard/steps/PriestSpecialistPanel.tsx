import type React from "react";
import { AlertTriangle, Shield, Sparkles } from "lucide-react";
import {
  getPathById,
  type SpecialistDivineAbilityInfo,
} from "../../../engine/compendium";
import { SourceBadge } from "../../shared/SourceBadge";
import { ActionBadges } from "../../sheet/ActionBadges";

interface PriestSpecialistPanelProps {
  specialistInfo: SpecialistDivineAbilityInfo;
  selectedProfilePaths: string[];
  isAtlasEvilDeitiesEnabled: boolean;
  onSelectReplacedPath: (pathId: string) => void;
  onOpenOptions?: () => void;
}

export const PriestSpecialistPanel: React.FC<PriestSpecialistPanelProps> = ({
  specialistInfo,
  selectedProfilePaths,
  isAtlasEvilDeitiesEnabled,
  onSelectReplacedPath,
  onOpenOptions,
}) => {
  const { deity, rank, rankData, sourcePathName, replacedPathId } =
    specialistInfo;
  const isEvilAtlasDeity = deity.source === "atlas";
  const showAtlasWarning = isEvilAtlasDeity && !isAtlasEvilDeitiesEnabled;

  return (
    <div className="space-y-3 bg-stone-950/70 p-4 rounded-xl border border-amber-800/70">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-stone-800">
        <div>
          <div className="font-serif font-bold text-sm text-amber-200 flex items-center flex-wrap gap-2">
            <span>Prêtre spécialiste : {deity.name}</span>
            {isEvilAtlasDeity ? (
              <SourceBadge source="atlas" size="md" />
            ) : (
              <span className="text-[10px] bg-amber-500 text-stone-950 px-2 py-0.5 rounded-sm font-bold uppercase tracking-wide">
                Livre de Base
              </span>
            )}
          </div>
          <div className="text-xs text-stone-400 mt-1 space-y-0.5">
            <div>
              Domaine :{" "}
              <strong className="text-stone-200">{deity.domainTitle}</strong>
              {" • "}Symbole :{" "}
              <span className="italic text-stone-300">{deity.symbolDesc}</span>
            </div>
            <div className="flex items-center gap-1.5 text-amber-300/95">
              <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                Arme sacrée maîtrisée :{" "}
                <strong className="text-amber-200">{deity.sacredWeapon}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {showAtlasWarning && (
        <div className="bg-sky-950/35 border border-sky-700/70 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 text-sky-200">
            <AlertTriangle className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              Cette divinité provient de la règle optionnelle Atlas
              (actuellement désactivée), mais votre sélection est conservée.
            </span>
          </span>
          {onOpenOptions && (
            <button
              type="button"
              onClick={onOpenOptions}
              className="px-2.5 py-1 rounded-sm bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] transition shrink-0"
            >
              Ouvrir Options
            </button>
          )}
        </div>
      )}

      {/* Capacité divine card */}
      <div className="p-3 rounded-lg bg-stone-900/80 border border-amber-700/60 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] bg-amber-950 text-amber-300 border border-amber-700/70 px-2 py-0.5 rounded-sm font-bold uppercase">
              <Sparkles className="w-3 h-3 text-amber-400" />
              Capacité divine • Rang {rank}
            </span>
            <span className="font-semibold text-sm text-amber-100">
              {rankData.title}
            </span>
            <ActionBadges rank={rankData} />
          </div>
          <span className="text-[11px] text-stone-400">{sourcePathName}</span>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">
          {rankData.description}
        </p>
      </div>

      {/* Replacement rule */}
      {rank === 1 ? (
        <div className="p-3 rounded-lg bg-amber-950/25 border border-amber-800/60 space-y-2">
          <div className="text-xs text-amber-200 font-semibold">
            Choisissez la voie de profil dont le Rang 1 est remplacé par cette
            capacité divine :
          </div>
          {selectedProfilePaths.length === 0 ? (
            <div className="text-xs text-stone-400 italic">
              Sélectionnez d'abord vos 2 voies de profil ci-dessous pour
              désigner le rang 1 remplacé.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {selectedProfilePaths.map((pid) => {
                const p = getPathById(pid);
                if (!p) return null;
                const isChosen = replacedPathId === pid;
                const r1Title = p.ranks[0]?.title;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectReplacedPath(pid)}
                    className={`px-3 py-1.5 rounded-lg text-xs border transition text-left ${
                      isChosen
                        ? "bg-amber-600 text-stone-950 border-amber-500 font-bold shadow-sm"
                        : "bg-stone-900 hover:bg-stone-800 text-stone-200 border-stone-700"
                    }`}
                  >
                    <span>{p.name}</span>
                    {r1Title && (
                      <span
                        className={`block text-[10px] ${
                          isChosen ? "text-stone-900/90" : "text-stone-400"
                        }`}
                      >
                        Remplace : {r1Title}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="text-xs bg-amber-950/35 p-3 rounded-lg border border-amber-900/60 text-amber-200/90 leading-relaxed">
          <strong>Règle de prêtre spécialiste (Rang {rank}) :</strong>{" "}
          {replacedPathId ? (
            <>
              Votre capacité divine remplace le rang {rank} de{" "}
              <strong>
                {getPathById(replacedPathId)?.name ?? replacedPathId}
              </strong>
              .
            </>
          ) : (
            <>
              Lorsque vous acquerrez pour la première fois une capacité de{" "}
              <strong>rang {rank}</strong> sur une voie de profil (lors des
              montées de niveau{rank === 2 ? " ou via les points d'âge" : ""}),
              elle sera automatiquement remplacée par{" "}
              <strong>{rankData.title}</strong>.
            </>
          )}
        </div>
      )}
    </div>
  );
};
