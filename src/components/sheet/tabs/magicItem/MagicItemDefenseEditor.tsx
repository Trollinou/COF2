import type React from "react";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  DefenseMagicProperty,
  MagicItemEffect,
} from "../../../../types/cof2";
import {
  DEFENSE_SUBSTANCES,
  DEFENSE_TOGGLE_PROPERTIES,
  formatDefensePropertyBadge,
} from "../equipmentLabels";

interface MagicItemDefenseEditorProps {
  effect: Extract<MagicItemEffect, { category: "defense" }>;
  onChange: (next: MagicItemEffect) => void;
}

export const MagicItemDefenseEditor: React.FC<MagicItemDefenseEditorProps> = ({
  effect,
  onChange,
}) => {
  const [resSub, setResSub] = useState<string>(DEFENSE_SUBSTANCES[0]);
  const [resAmt, setResAmt] = useState<number>(10);

  const props = effect.properties ?? [];
  const rdMode = props.some((p) => p.kind === "superior_defense_rd")
    ? "superior"
    : props.some((p) => p.kind === "defense_rd")
      ? "normal"
      : "none";

  const updateDefenseProps = (nextProps: DefenseMagicProperty[]) => {
    onChange({ ...effect, properties: nextProps });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-stone-200">
          <span>Bonus DEF</span>
          <input
            type="number"
            min={0}
            max={10}
            value={effect.defenseBonus}
            onChange={(e) =>
              onChange({
                ...effect,
                defenseBonus: Number.parseInt(e.target.value, 10) || 0,
              })
            }
            className="w-16 bg-stone-900 border border-purple-700 rounded-sm px-2 py-1 font-mono text-center text-purple-200"
          />
        </label>
        <label className="flex items-center gap-1.5 text-[11px] text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(effect.replacesArmorDef)}
            onChange={(e) =>
              onChange({
                ...effect,
                replacesArmorDef: e.target.checked,
              })
            }
            className="accent-purple-500"
          />
          <span>Remplace l&apos;armure (ex. Bracelets de défense)</span>
        </label>
      </div>
      <div className="space-y-1">
        <span className="text-[11px] text-stone-400">
          Réduction des DM (exclusif) :
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "none", label: "Aucune" },
              { id: "normal", label: "Défense RD 2 (+1)" },
              { id: "superior", label: "Sup. RD 4 (+2)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                const filtered: DefenseMagicProperty[] = props.filter(
                  (p) =>
                    p.kind !== "defense_rd" && p.kind !== "superior_defense_rd",
                );
                if (opt.id === "normal") {
                  filtered.push({ kind: "defense_rd" });
                }
                if (opt.id === "superior") {
                  filtered.push({ kind: "superior_defense_rd" });
                }
                updateDefenseProps(filtered);
              }}
              className={`px-1.5 py-1 rounded-sm border text-[10px] font-medium transition ${
                rdMode === opt.id
                  ? "bg-purple-900/70 border-purple-500 text-purple-100"
                  : "bg-stone-900 border-stone-800 text-stone-400 hover:border-stone-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {DEFENSE_TOGGLE_PROPERTIES.filter((p) => !p.armorOnly).map((prop) => {
          const checked = props.some((x) => x.kind === prop.kind);
          return (
            <label
              key={prop.kind}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-sm border text-[11px] cursor-pointer ${
                checked
                  ? "bg-purple-950/60 border-purple-600 text-purple-200"
                  : "bg-stone-900 border-stone-800 text-stone-400"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  updateDefenseProps(
                    checked
                      ? props.filter((x) => x.kind !== prop.kind)
                      : [...props, { kind: prop.kind }],
                  )
                }
                className="accent-purple-500"
              />
              <span>{prop.label}</span>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={resSub}
          onChange={(e) => setResSub(e.target.value)}
          className="bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-[11px] text-stone-200"
        >
          {DEFENSE_SUBSTANCES.map((s) => (
            <option key={s} value={s}>
              Rés. {s}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          value={resAmt}
          onChange={(e) => setResAmt(Number.parseInt(e.target.value, 10) || 10)}
          className="w-14 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-stone-200"
        />
        <button
          type="button"
          onClick={() =>
            updateDefenseProps([
              ...props,
              {
                kind: "substance_resistance",
                substance: resSub,
                amount: Math.max(1, resAmt),
              },
            ])
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-stone-800 border border-stone-700 text-[11px] text-purple-200"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter</span>
        </button>
      </div>
      {props.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {props.map((p, idx) => (
            <span
              key={`${p.kind}-${idx}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-purple-950/70 border border-purple-700/60 text-[10px] text-purple-200"
            >
              {formatDefensePropertyBadge(p)}
              <button
                type="button"
                onClick={() =>
                  updateDefenseProps(props.filter((_, i) => i !== idx))
                }
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  );
};
