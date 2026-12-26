import type React from "react";
import { FileText, Plus, Target, Trash2, UserCheck } from "lucide-react";
import type {
  RankChoiceOption,
  StatCode,
} from "../../../../../src/types/cof2.ts";
import { STATS } from "./modifierConstants";

interface StatsNotesChoicesSectionProps {
  stats?: Partial<Record<StatCode, number>>;
  situationalNotes: string[];
  choiceOptions: RankChoiceOption[];
  onChangeStats: (next: Partial<Record<StatCode, number>>) => void;
  onChangeNotes: (next: string[]) => void;
  onChangeChoices: (next: RankChoiceOption[]) => void;
}

export const StatsNotesChoicesSection: React.FC<
  StatsNotesChoicesSectionProps
> = ({
  stats,
  situationalNotes,
  choiceOptions,
  onChangeStats,
  onChangeNotes,
  onChangeChoices,
}) => (
  <>
    {stats && (
      <div className="p-3.5 bg-stone-900/90 border border-blue-900/40 rounded-lg space-y-3">
        <div className="flex items-center justify-between border-b border-stone-800 pb-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-blue-400" />
            <span className="text-xs font-bold text-stone-200">
              Augmentation Définitive de Caractéristique (`stats`)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChangeStats({})}
            className="text-stone-500 hover:text-red-400 p-1"
            title="Supprimer cette section"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          {STATS.map((stat) => {
            const val = stats[stat] || 0;
            return (
              <div
                key={stat}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${
                  val > 0
                    ? "bg-blue-950/60 border-blue-700 text-blue-200"
                    : "bg-stone-950 border-stone-800 text-stone-400"
                }`}
              >
                <span className="font-bold">{stat}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...stats };
                      if (val <= 1) delete next[stat];
                      else next[stat] = val - 1;
                      onChangeStats(next);
                    }}
                    className="w-5 h-5 rounded-sm bg-stone-800 hover:bg-stone-700 flex items-center justify-center text-stone-200"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-bold text-stone-100">
                    {val}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeStats({ ...stats, [stat]: val + 1 });
                    }}
                    className="w-5 h-5 rounded-sm bg-stone-800 hover:bg-stone-700 flex items-center justify-center text-stone-200"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    )}

    {situationalNotes.length > 0 && (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" />
            <span>
              Rappels Tactiques &amp; Situationnels ({situationalNotes.length})
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChangeNotes([...situationalNotes, ""])}
            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Ajouter une note
          </button>
        </div>

        <div className="space-y-1.5">
          {situationalNotes.map((note, nIdx) => (
            <div key={nIdx} className="flex items-center gap-2">
              <span className="text-stone-500">•</span>
              <input
                type="text"
                value={note}
                onChange={(e) => {
                  const next = [...situationalNotes];
                  next[nIdx] = e.target.value;
                  onChangeNotes(next);
                }}
                placeholder="ex: +2 aux tests de discrétion en forêt..."
                className="flex-1 bg-stone-950 border border-stone-800 rounded-sm px-2.5 py-1 text-xs text-stone-200 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() =>
                  onChangeNotes(situationalNotes.filter((_, i) => i !== nIdx))
                }
                className="text-stone-500 hover:text-red-400 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    )}

    {choiceOptions.length > 0 && (
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-orange-300 flex items-center gap-2">
          <UserCheck className="w-3.5 h-3.5" />
          <span>Choix Multiples du Joueur ({choiceOptions.length})</span>
        </div>

        {choiceOptions.map((choice, cIdx) => (
          <div
            key={choice.id || cIdx}
            className="p-3 bg-stone-900/80 border border-stone-800 rounded-lg space-y-2 text-xs"
          >
            <div className="flex items-center justify-between">
              <input
                type="text"
                value={choice.label}
                onChange={(e) => {
                  const next = [...choiceOptions];
                  next[cIdx] = { ...choice, label: e.target.value };
                  onChangeChoices(next);
                }}
                placeholder="Intitulé du choix (ex: +1 INT)..."
                className="flex-1 bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-xs font-bold text-orange-200 mr-2"
              />

              <button
                type="button"
                onClick={() =>
                  onChangeChoices(choiceOptions.filter((_, i) => i !== cIdx))
                }
                className="text-stone-500 hover:text-red-400 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <textarea
              rows={2}
              value={JSON.stringify(choice.modifiers, null, 2)}
              onChange={(e) => {
                try {
                  const parsed = JSON.parse(e.target.value);
                  const next = [...choiceOptions];
                  next[cIdx] = { ...choice, modifiers: parsed };
                  onChangeChoices(next);
                } catch {
                  // ignore invalid json during typing
                }
              }}
              placeholder="Sous-modificateurs JSON de cette option..."
              className="w-full bg-stone-950 border border-stone-800 rounded-sm p-1.5 font-mono text-[11px] text-emerald-300"
            />
          </div>
        ))}
      </div>
    )}
  </>
);
