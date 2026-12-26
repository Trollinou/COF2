import type React from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  GrimoireSchool,
  GrimoireSpellEntry,
  MagicItemEffect,
} from "../../../../types/cof2";

interface MagicItemGrimoireEditorProps {
  effect: Extract<MagicItemEffect, { category: "grimoire" }>;
  onChange: (next: MagicItemEffect) => void;
}

export const MagicItemGrimoireEditor: React.FC<
  MagicItemGrimoireEditorProps
> = ({ effect, onChange }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between">
      <select
        value={effect.school}
        onChange={(e) =>
          onChange({
            ...effect,
            school: e.target.value as GrimoireSchool,
          })
        }
        className="bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
      >
        <option value="profane">Magie profane (Mages / Bardes)</option>
        <option value="divine">Magie divine (Mystiques / Bardes)</option>
      </select>
      <button
        type="button"
        onClick={() =>
          onChange({
            ...effect,
            spells: [
              ...(effect.spells ?? []),
              {
                name: "",
                rank: 1,
                usesPerDay: 1,
                remainingUses: 1,
              },
            ],
          })
        }
        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-stone-800 border border-stone-700 text-purple-200"
      >
        <Plus className="w-3 h-3" />
        <span>Sort</span>
      </button>
    </div>
    {(effect.spells ?? []).map((sp: GrimoireSpellEntry, idx: number) => (
      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
        <input
          type="text"
          placeholder="Nom du sort"
          value={sp.name}
          onChange={(e) => {
            const next = [...(effect.spells ?? [])];
            next[idx] = { ...sp, name: e.target.value };
            onChange({ ...effect, spells: next });
          }}
          className="col-span-7 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
        />
        <input
          type="number"
          min={1}
          max={5}
          title="Rang"
          value={sp.rank}
          onChange={(e) => {
            const next = [...(effect.spells ?? [])];
            next[idx] = {
              ...sp,
              rank: Number.parseInt(e.target.value, 10) || 1,
            };
            onChange({ ...effect, spells: next });
          }}
          className="col-span-2 bg-stone-900 border border-purple-700 rounded-sm px-1 py-1 text-center font-mono text-purple-200"
        />
        <input
          type="number"
          min={1}
          title="Utilisations/jour"
          value={sp.usesPerDay}
          onChange={(e) => {
            const u = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
            const next = [...(effect.spells ?? [])];
            next[idx] = {
              ...sp,
              usesPerDay: u,
              remainingUses: u,
            };
            onChange({ ...effect, spells: next });
          }}
          className="col-span-2 bg-stone-900 border border-stone-700 rounded-sm px-1 py-1 text-center font-mono text-stone-200"
        />
        <button
          type="button"
          onClick={() =>
            onChange({
              ...effect,
              spells: (effect.spells ?? []).filter((_, i) => i !== idx),
            })
          }
          className="col-span-1 text-stone-500 hover:text-red-400 flex justify-center"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    ))}
  </div>
);
