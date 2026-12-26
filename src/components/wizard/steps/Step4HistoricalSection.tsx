import type React from "react";
import { ChevronDown, ChevronUp, Compass, Briefcase, Lock } from "lucide-react";
import {
  getPathById,
  HISTORICAL_GEO_PATHS,
  HISTORICAL_PRO_PATHS,
  isGeoPathForbidden,
} from "../../../engine/compendium";
import type { CharacterSheet, PathData } from "../../../types/cof2";
import { ActionBadges } from "../../sheet/ActionBadges";
import { CompanionCard } from "../../sheet/CompanionCard";
import { HistoricalRankExtrasSelector } from "../../shared/HistoricalRankExtrasSelector";
import { RankChoiceSelector } from "../../shared/RankChoiceSelector";
import { SourceBadge } from "../../shared/SourceBadge";

interface Step4HistoricalSectionProps {
  character: CharacterSheet;
  selectedGeoPathId: string;
  selectedProPathId: string;
  expandedPaths: Record<string, boolean>;
  togglePathPreview: (pathId: string) => void;
  onSelectGeoPath: (pathId: string) => void;
  onSelectProPath: (pathId: string) => void;
  handleRankChoice: (choiceKey: string, optionId: string) => void;
  handleUpdatePartial: (partial: Partial<CharacterSheet>) => void;
}

export const Step4HistoricalSection: React.FC<Step4HistoricalSectionProps> = ({
  character,
  selectedGeoPathId,
  selectedProPathId,
  expandedPaths,
  togglePathPreview,
  onSelectGeoPath,
  onSelectProPath,
  handleRankChoice,
  handleUpdatePartial,
}) => {
  const renderPathColumn = (
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    paths: PathData[],
    selectedId: string,
    onSelect: (id: string) => void,
    accent: "emerald" | "indigo",
    isGeo: boolean,
  ) => {
    const selectedPath = selectedId ? getPathById(selectedId) : undefined;
    const isEmerald = accent === "emerald";
    const borderSelected = isEmerald
      ? "bg-emerald-950/60 border-emerald-500 ring-1 ring-emerald-500 text-emerald-100"
      : "bg-indigo-950/60 border-indigo-500 ring-1 ring-indigo-500 text-indigo-100";
    const headerText = isEmerald ? "text-emerald-300" : "text-indigo-300";
    const cardBorder = isEmerald
      ? "border-emerald-800/70"
      : "border-indigo-800/70";
    const badgeBg = isEmerald
      ? "bg-emerald-950/80 text-emerald-300 border-emerald-800"
      : "bg-indigo-950/80 text-indigo-300 border-indigo-800";

    return (
      <div className="bg-stone-950/70 border border-stone-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
          <div className="flex items-center gap-2">
            {icon}
            <h4
              className={`font-serif font-bold text-sm uppercase tracking-wider ${headerText}`}
            >
              {title}
            </h4>
            <SourceBadge source="atlas" />
          </div>
          <span className="text-[11px] text-stone-400">{subtitle}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {paths.map((p) => {
            const forbidden = isGeo && isGeoPathForbidden(character, p.id);
            const active = selectedId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={forbidden}
                onClick={() => onSelect(p.id)}
                title={
                  forbidden
                    ? "Interdit avec la Voie de l'elfe sylvain"
                    : p.ranks[0]?.description
                }
                className={`p-2.5 rounded-lg border text-left text-xs transition flex flex-col justify-between gap-1 ${
                  forbidden
                    ? "bg-stone-950/40 border-stone-800/50 text-stone-600 opacity-50 cursor-not-allowed"
                    : active
                      ? borderSelected
                      : "bg-stone-900/60 border-stone-800 text-stone-300 hover:border-stone-600"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-serif font-bold truncate">
                    {p.name}
                  </span>
                  {forbidden && (
                    <Lock className="w-3 h-3 text-red-400 shrink-0" />
                  )}
                </div>
                <span className="text-[10px] opacity-80 truncate">
                  {forbidden
                    ? "Interdit (Elfe sylvain)"
                    : `1. ${p.ranks[0]?.title}`}
                </span>
              </button>
            );
          })}
        </div>

        {selectedPath && (
          <div
            className={`bg-stone-900/60 rounded-xl border ${cardBorder} p-3.5 space-y-2.5`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-serif font-bold text-sm text-stone-100">
                  {selectedPath.name}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-sm border font-semibold uppercase ${badgeBg}`}
                >
                  Rang 1 acquis • 1 PC/rang
                </span>
              </div>
              <button
                type="button"
                onClick={() => togglePathPreview(`hist_${selectedPath.id}`)}
                className="flex items-center gap-1 text-xs text-stone-300 hover:text-amber-200 px-2.5 py-1 rounded-sm bg-stone-950 border border-stone-700 transition"
              >
                {expandedPaths[`hist_${selectedPath.id}`] ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Masquer rangs 2–5</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Voir rangs 1–5</span>
                  </>
                )}
              </button>
            </div>

            {selectedPath.ranks[0] && (
              <div className="p-2.5 rounded-lg bg-stone-950/80 border border-stone-800 space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-stone-950 font-mono font-bold flex items-center justify-center">
                    1
                  </span>
                  <span className="font-semibold text-stone-100">
                    {selectedPath.ranks[0].title}
                  </span>
                  <ActionBadges rank={selectedPath.ranks[0]} />
                </div>
                <p className="text-xs text-stone-300 pl-7 leading-relaxed">
                  {selectedPath.ranks[0].description}
                </p>
                <RankChoiceSelector
                  character={character}
                  pathId={selectedPath.id}
                  rank={selectedPath.ranks[0]}
                  onChangeChoice={handleRankChoice}
                  requireExplicitChoice
                  variant={isEmerald ? "emerald" : "amber"}
                />
                <HistoricalRankExtrasSelector
                  character={character}
                  pathId={selectedPath.id}
                  rankNumber={1}
                  onChangeProfession={(val) =>
                    handleUpdatePartial({ expertProfession: val })
                  }
                />
              </div>
            )}

            {expandedPaths[`hist_${selectedPath.id}`] && (
              <div className="space-y-1.5 pt-1 border-t border-stone-800/70">
                {selectedPath.ranks.slice(1).map((r) => (
                  <div
                    key={r.rank}
                    className="p-2 rounded-sm bg-stone-950/60 border border-stone-800/60 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-stone-800 text-stone-300 font-mono font-bold flex items-center justify-center">
                        {r.rank}
                      </span>
                      <span className="font-semibold text-stone-200">
                        {r.title}
                      </span>
                      <ActionBadges rank={r} />
                    </div>
                    <p className="text-stone-400 pl-7 leading-relaxed">
                      {r.description}
                    </p>
                    {r.companions && r.companions.length > 0 && (
                      <div className="pl-7 space-y-1.5 pt-1">
                        {r.companions.map((c, idx) => (
                          <CompanionCard key={idx} companion={c} />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {renderPathColumn(
        "Voie d'Origine Géographique",
        "Choisissez 1 milieu de jeunesse (rang 1 offert)",
        <Compass className="w-4 h-4 text-emerald-400" />,
        HISTORICAL_GEO_PATHS,
        selectedGeoPathId,
        onSelectGeoPath,
        "emerald",
        true,
      )}
      {renderPathColumn(
        "Voie Professionnelle",
        "Choisissez 1 formation ou métier (rang 1 offert)",
        <Briefcase className="w-4 h-4 text-indigo-400" />,
        HISTORICAL_PRO_PATHS,
        selectedProPathId,
        onSelectProPath,
        "indigo",
        false,
      )}
    </div>
  );
};
