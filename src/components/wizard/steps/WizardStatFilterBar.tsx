import type React from "react";
import { X } from "lucide-react";
import { ALL_STAT_CODES } from "../../../engine/compendium";
import type { PeopleStatFilters } from "../../../hooks/wizard/wizardHelpers";
import type { StatCode } from "../../../types/cof2";

interface PeopleStatFilterBarProps {
  statFilters: PeopleStatFilters;
  onToggle: (stat: StatCode) => void;
  onClear: () => void;
}

export const PeopleStatFilterBar: React.FC<PeopleStatFilterBarProps> = ({
  statFilters,
  onToggle,
  onClear,
}) => {
  const hasActiveFilter = Object.keys(statFilters).length > 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] px-0.5">
        <div className="flex items-center gap-1.5 text-stone-400">
          <span className="font-semibold text-stone-300">Modif. carac.</span>
          <span className="text-stone-500">clic : + / −</span>
        </div>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-0.5 text-stone-400 hover:text-amber-300 transition"
          >
            <X className="w-3 h-3" />
            <span>Effacer</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1 bg-stone-950 p-1 rounded-lg border border-stone-800">
        {ALL_STAT_CODES.map((code) => {
          const mode = statFilters[code];
          const label =
            mode === "bonus"
              ? `+${code}`
              : mode === "malus"
                ? `-${code}`
                : code;
          const title =
            mode === "bonus"
              ? `Bonus en ${code} actif — cliquer pour passer en malus (-${code})`
              : mode === "malus"
                ? `Malus en ${code} actif — cliquer pour désactiver`
                : `Filtrer par bonus en ${code} (+${code})`;

          const chipClasses =
            mode === "bonus"
              ? "bg-emerald-950/70 text-emerald-300 border-emerald-600/80 font-bold"
              : mode === "malus"
                ? "bg-red-950/70 text-red-300 border-red-600/80 font-bold"
                : "bg-stone-900/60 text-stone-400 border-transparent hover:text-stone-200 hover:bg-stone-900";

          return (
            <button
              key={code}
              type="button"
              aria-pressed={Boolean(mode)}
              title={title}
              onClick={() => onToggle(code)}
              className={`py-1 px-0.5 rounded-sm border text-[10px] font-mono text-center transition ${chipClasses}`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface ProfileStatFilterBarProps {
  statFilters: readonly StatCode[];
  onToggle: (stat: StatCode) => void;
  onClear: () => void;
}

export const ProfileStatFilterBar: React.FC<ProfileStatFilterBarProps> = ({
  statFilters,
  onToggle,
  onClear,
}) => {
  const hasActiveFilter = statFilters.length > 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] px-0.5">
        <span className="font-semibold text-stone-300">Carac. clés</span>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-0.5 text-stone-400 hover:text-amber-300 transition"
          >
            <X className="w-3 h-3" />
            <span>Effacer</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1 bg-stone-950 p-1 rounded-lg border border-stone-800">
        {ALL_STAT_CODES.map((code) => {
          const isActive = statFilters.includes(code);
          const title = isActive
            ? `Caractéristique clé ${code} active — cliquer pour retirer`
            : `Filtrer par caractéristique clé ${code}`;

          const chipClasses = isActive
            ? "bg-amber-500/20 text-amber-300 border-amber-500/60 font-bold"
            : "bg-stone-900/60 text-stone-400 border-transparent hover:text-stone-200 hover:bg-stone-900";

          return (
            <button
              key={code}
              type="button"
              aria-pressed={isActive}
              title={title}
              onClick={() => onToggle(code)}
              className={`py-1 px-0.5 rounded-sm border text-[10px] font-mono text-center transition ${chipClasses}`}
            >
              {code}
            </button>
          );
        })}
      </div>
    </div>
  );
};
