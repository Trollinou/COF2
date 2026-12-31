import type React from "react";
import { RotateCcw } from "lucide-react";
import type { StatPoolBadge } from "../../../hooks/wizard/statPoolHelpers";
import type { StatCode } from "../../../types/cof2";

interface Step3StatBadgePoolProps {
  poolBadges: StatPoolBadge[];
  placedCount: number;
  selectedBadge: StatPoolBadge | null;
  selectedSourceStat: StatCode | null;
  draggingBadgeId: string | null;
  isDragOverPool: boolean;
  isDraggingPlacedBadge: boolean;
  onSelectPoolBadge: (badge: StatPoolBadge) => void;
  onPointerDownPoolBadge: (
    badge: StatPoolBadge,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => void;
  onClickReturnToPool: () => void;
  onClearPool: () => void;
}

export function getStatBadgeClasses(
  value: number,
  isSelected: boolean,
): string {
  let base =
    "bg-stone-800 text-stone-200 border-stone-600 hover:border-amber-500";
  if (value >= 3) {
    base =
      "bg-amber-500/25 text-amber-200 border-amber-400 hover:border-amber-300";
  } else if (value > 0) {
    base =
      "bg-emerald-950/70 text-emerald-300 border-emerald-700 hover:border-emerald-400";
  } else if (value < 0) {
    base = "bg-red-950/60 text-red-300 border-red-800 hover:border-red-500";
  }
  return isSelected
    ? `${base} ring-2 ring-amber-400 scale-105 shadow-md`
    : `${base} shadow-xs`;
}

function formatBadgeValue(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

export const Step3StatBadgePool: React.FC<Step3StatBadgePoolProps> = ({
  poolBadges,
  placedCount,
  selectedBadge,
  selectedSourceStat,
  draggingBadgeId,
  isDragOverPool,
  isDraggingPlacedBadge,
  onSelectPoolBadge,
  onPointerDownPoolBadge,
  onClickReturnToPool,
  onClearPool,
}) => {
  const dropHighlight =
    isDragOverPool && isDraggingPlacedBadge
      ? "border-amber-400 ring-2 ring-amber-500/60 bg-amber-950/35"
      : isDraggingPlacedBadge
        ? "border-dashed border-amber-500/70 bg-amber-950/15"
        : "border-stone-700/80";

  return (
    <section
      aria-label="Pool de valeurs à répartir"
      data-stat-drop-zone="pool"
      className={`sticky top-2 z-10 bg-stone-950/95 backdrop-blur-xs border rounded-xl p-3.5 shadow-md space-y-2.5 transition ${dropHighlight}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-serif font-bold text-amber-200">
            Pool de valeurs à répartir
          </span>
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm border ${
              poolBadges.length === 0
                ? "bg-emerald-950/60 text-emerald-300 border-emerald-700"
                : "bg-stone-900 text-amber-300 border-stone-700"
            }`}
          >
            {poolBadges.length} restante{poolBadges.length > 1 ? "s" : ""} / 7
          </span>
        </div>

        <button
          type="button"
          disabled={placedCount === 0}
          onClick={onClearPool}
          className="flex items-center space-x-1 px-2.5 py-1 rounded-sm bg-stone-900 hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed border border-stone-700 text-stone-300 text-xs transition"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Tout remettre dans le pool</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 min-h-[2.25rem]">
        {poolBadges.map((badge) => {
          const isSelected = selectedBadge?.id === badge.id;
          const isDragging = draggingBadgeId === badge.id;
          return (
            <button
              key={badge.id}
              type="button"
              onPointerDown={(e) => onPointerDownPoolBadge(badge, e)}
              onClick={() => onSelectPoolBadge(badge)}
              aria-pressed={isSelected}
              className={`min-w-[3.25rem] px-3 py-1.5 rounded-lg border font-mono font-black text-sm cursor-grab active:cursor-grabbing touch-none transition select-none ${getStatBadgeClasses(badge.value, isSelected)} ${isDragging ? "opacity-40" : ""}`}
            >
              {formatBadgeValue(badge.value)}
            </button>
          );
        })}

        {poolBadges.length === 0 && (
          <span className="text-xs text-emerald-300 font-medium">
            Toutes les 7 valeurs sont placées — glissez ou cliquez un badge sur
            une caractéristique pour l&apos;échanger ou le retirer.
          </span>
        )}

        {selectedBadge && selectedSourceStat !== null && (
          <button
            type="button"
            onClick={onClickReturnToPool}
            className="ml-auto px-2.5 py-1 rounded-md border border-amber-500/70 bg-amber-950/50 hover:bg-amber-900/60 text-amber-200 text-xs font-semibold transition"
          >
            Remettre {formatBadgeValue(selectedBadge.value)} (
            {selectedSourceStat}) dans le pool
          </button>
        )}
      </div>

      {selectedBadge && (
        <p className="text-[11px] text-amber-300 leading-tight">
          {selectedSourceStat === null
            ? `Badge ${formatBadgeValue(selectedBadge.value)} sélectionné — cliquez une caractéristique pour le poser (Échap pour annuler).`
            : `Badge ${formatBadgeValue(selectedBadge.value)} de ${selectedSourceStat} sélectionné — cliquez une autre caractéristique pour échanger, ou remettez-le dans le pool.`}
        </p>
      )}
    </section>
  );
};
