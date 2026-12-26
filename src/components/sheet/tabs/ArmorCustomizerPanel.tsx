import type React from "react";
import { useId, useRef, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import type {
  ArmorCustomization,
  DefenseMagicProperty,
  EquipmentTier,
} from "../../../types/cof2";
import {
  DEFENSE_SUBSTANCES,
  DEFENSE_TOGGLE_PROPERTIES,
  formatDefensePropertyBadge,
} from "./equipmentLabels";

interface ArmorCustomizerPanelProps {
  kind: "armor" | "shield";
  baseName: string;
  baseArmorId: string;
  custom: ArmorCustomization | null | undefined;
  magicLevel: number;
  estimatedPrice: string | null;
  onChange: (next: ArmorCustomization | null) => void;
  onClose: () => void;
}

const DEFAULT_CUSTOM: ArmorCustomization = {
  customName: null,
  tier: "standard",
  magicBonus: 0,
  properties: [],
  identified: true,
  notes: null,
};

export const ArmorCustomizerPanel: React.FC<ArmorCustomizerPanelProps> = ({
  kind,
  baseName,
  baseArmorId,
  custom,
  magicLevel,
  estimatedPrice,
  onChange,
  onClose,
}) => {
  const idPrefix = useId();
  const isArmor = kind === "armor";
  const current = custom ?? DEFAULT_CUSTOM;
  const initialSnapshotRef = useRef<ArmorCustomization | null>(
    custom ? structuredClone(custom) : null,
  );
  const [resSubstance, setResSubstance] = useState<string>(
    DEFENSE_SUBSTANCES[0],
  );
  const [resAmount, setResAmount] = useState<number>(10);
  const [customLabel, setCustomLabel] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customNm, setCustomNm] = useState(1);

  const update = (patch: Partial<ArmorCustomization>) => {
    const next: ArmorCustomization = { ...current, ...patch };
    const isEmpty =
      next.tier === "standard" &&
      !next.customName?.trim() &&
      !next.notes?.trim() &&
      next.identified !== false;
    onChange(isEmpty ? null : next);
  };

  const setTier = (tier: EquipmentTier) => {
    if (tier === "standard") {
      update({ tier, magicBonus: 0, properties: [] });
    } else if (tier === "quality") {
      update({ tier, magicBonus: 0, properties: [] });
    } else {
      update({ tier, magicBonus: Math.max(1, current.magicBonus || 1) });
    }
  };

  const currentRdMode = current.properties.some(
    (p) => p.kind === "superior_defense_rd",
  )
    ? "superior"
    : current.properties.some((p) => p.kind === "defense_rd")
      ? "normal"
      : "none";

  const setRdMode = (mode: "none" | "normal" | "superior") => {
    const filtered: DefenseMagicProperty[] = current.properties.filter(
      (p) => p.kind !== "defense_rd" && p.kind !== "superior_defense_rd",
    );
    if (mode === "normal") filtered.push({ kind: "defense_rd" });
    if (mode === "superior") filtered.push({ kind: "superior_defense_rd" });
    update({ properties: filtered });
  };

  const toggleSimpleProperty = (
    propKind:
      | "free_action"
      | "mobile"
      | "swimming"
      | "shadow"
      | "protection"
      | "magic_resistance",
  ) => {
    const exists = current.properties.some((p) => p.kind === propKind);
    const nextProps: DefenseMagicProperty[] = exists
      ? current.properties.filter((p) => p.kind !== propKind)
      : [...current.properties, { kind: propKind }];
    update({ properties: nextProps });
  };

  const addSubstanceResistance = () => {
    if (!resSubstance.trim()) return;
    update({
      properties: [
        ...current.properties,
        {
          kind: "substance_resistance",
          substance: resSubstance.trim(),
          amount: Math.max(1, resAmount || 10),
        },
      ],
    });
  };

  const addCustomProperty = () => {
    if (!customLabel.trim()) return;
    update({
      properties: [
        ...current.properties,
        {
          kind: "custom",
          label: customLabel.trim(),
          description: customDesc.trim(),
          magicLevel: Math.max(0, customNm || 0),
        },
      ],
    });
    setCustomLabel("");
    setCustomDesc("");
    setCustomNm(1);
  };

  const removePropertyAt = (idx: number) => {
    update({ properties: current.properties.filter((_, i) => i !== idx) });
  };

  const isHeavyArmorForShadow =
    isArmor &&
    ["cotte-mailles", "plaques", "plaque-complete"].includes(baseArmorId);

  return (
    <div className="mt-2 p-3 rounded-lg bg-stone-950/90 border border-amber-800/40 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-serif font-bold text-amber-200">
          Personnalisation — {baseName}
        </span>
        <div className="flex items-center gap-2 text-[10px] font-mono">
          {current.tier === "magic" && (
            <span className="px-1.5 py-0.5 rounded-sm bg-purple-950/80 text-purple-200 border border-purple-700/60">
              NM {magicLevel}
            </span>
          )}
          {estimatedPrice && (
            <span className="px-1.5 py-0.5 rounded-sm bg-stone-800 text-amber-300 border border-stone-700">
              ~{estimatedPrice}
            </span>
          )}
        </div>
      </div>

      {/* Tier selector */}
      <div className="grid grid-cols-3 gap-1.5">
        {(isArmor
          ? ([
              { id: "standard", label: "Normale" },
              { id: "quality", label: "Qualité (-1)" },
              { id: "magic", label: "Magique" },
            ] as const)
          : ([
              { id: "standard", label: "Normal" },
              { id: "magic", label: "Magique" },
            ] as const)
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTier(t.id)}
            className={`px-2 py-1 rounded-sm border text-[11px] font-semibold transition ${
              current.tier === t.id
                ? t.id === "magic"
                  ? "bg-purple-700/80 border-purple-400 text-white"
                  : t.id === "quality"
                    ? "bg-amber-600/80 border-amber-400 text-stone-950"
                    : "bg-stone-700 border-stone-500 text-white"
                : "bg-stone-900 border-stone-800 text-stone-400 hover:border-stone-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Custom name & identified */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
        <input
          type="text"
          value={current.customName ?? ""}
          onChange={(e) => update({ customName: e.target.value || null })}
          placeholder={`Nom affiché (${baseName})`}
          className="sm:col-span-2 bg-stone-900 border border-stone-700 rounded-sm px-2.5 py-1.5 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
        />
        <label className="flex items-center gap-1.5 text-[11px] text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={current.identified !== false}
            onChange={(e) => update({ identified: e.target.checked })}
            className="accent-amber-500"
          />
          <span>Identifié</span>
        </label>
      </div>

      {/* Magic section */}
      {current.tier === "magic" && (
        <div className="space-y-3 pt-2 border-t border-stone-800">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-magic-bonus`}
              className="text-[11px] text-stone-300"
            >
              Bonus magique DEF{isArmor ? " (et réduit encombrement)" : ""}
            </label>
            <select
              id={`${idPrefix}-magic-bonus`}
              value={current.magicBonus}
              onChange={(e) =>
                update({ magicBonus: Number.parseInt(e.target.value, 10) || 0 })
              }
              className="bg-stone-900 border border-purple-700/70 rounded-sm px-2 py-1 font-mono text-purple-200 text-xs"
            >
              {[0, 1, 2, 3, 4, 5].map((b) => (
                <option key={b} value={b}>
                  +{b}
                </option>
              ))}
            </select>
          </div>

          {/* RD exclusive selector */}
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
                  onClick={() => setRdMode(opt.id)}
                  className={`px-1.5 py-1 rounded-sm border text-[10px] font-medium transition ${
                    currentRdMode === opt.id
                      ? "bg-purple-900/70 border-purple-500 text-purple-100"
                      : "bg-stone-900 border-stone-800 text-stone-400 hover:border-stone-700"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Simple toggles */}
          <div className="grid grid-cols-2 gap-1.5">
            {DEFENSE_TOGGLE_PROPERTIES.filter(
              (p) => !p.armorOnly || isArmor,
            ).map((prop) => {
              const checked = current.properties.some(
                (x) => x.kind === prop.kind,
              );
              return (
                <label
                  key={prop.kind}
                  title={prop.desc}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-sm border text-[11px] cursor-pointer transition ${
                    checked
                      ? "bg-purple-950/60 border-purple-600/70 text-purple-200"
                      : "bg-stone-900 border-stone-800 text-stone-400 hover:border-stone-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSimpleProperty(prop.kind)}
                    className="accent-purple-500"
                  />
                  <span className="truncate">{prop.label}</span>
                </label>
              );
            })}
          </div>

          {isHeavyArmorForShadow &&
            current.properties.some((p) => p.kind === "shadow") && (
              <p className="text-[10px] text-amber-300 bg-amber-950/30 border border-amber-800/50 rounded-sm px-2 py-1">
                Note : la propriété Ombre est habituellement limitée
                jusqu&apos;à la chemise de mailles.
              </p>
            )}

          {/* Substance resistance */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={resSubstance}
              onChange={(e) => setResSubstance(e.target.value)}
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
              value={resAmount}
              onChange={(e) =>
                setResAmount(Number.parseInt(e.target.value, 10) || 10)
              }
              className="w-14 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-[11px] font-mono text-stone-200 text-center"
            />
            <button
              type="button"
              onClick={addSubstanceResistance}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] text-purple-200"
            >
              <Plus className="w-3 h-3" />
              <span>Ajouter</span>
            </button>
          </div>

          {/* Custom property */}
          <div className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              placeholder="Propriété libre"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              className="col-span-4 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-[11px] text-stone-200"
            />
            <input
              type="text"
              placeholder="Effet"
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              className="col-span-5 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-[11px] text-stone-200"
            />
            <input
              type="number"
              min={0}
              title="Niveau de magie"
              value={customNm}
              onChange={(e) =>
                setCustomNm(Number.parseInt(e.target.value, 10) || 0)
              }
              className="col-span-1 bg-stone-900 border border-stone-700 rounded-sm px-1 py-1 text-[11px] font-mono text-center text-purple-200"
            />
            <button
              type="button"
              onClick={addCustomProperty}
              className="col-span-2 px-1.5 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] text-purple-200"
            >
              + Libre
            </button>
          </div>

          {/* Active substance/custom badges */}
          {current.properties.some(
            (p) => p.kind === "substance_resistance" || p.kind === "custom",
          ) && (
            <div className="flex flex-wrap gap-1.5">
              {current.properties.map((p, idx) =>
                p.kind === "substance_resistance" || p.kind === "custom" ? (
                  <span
                    key={`${p.kind}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-purple-950/70 border border-purple-700/60 text-[10px] text-purple-200"
                  >
                    <span>{formatDefensePropertyBadge(p)}</span>
                    <button
                      type="button"
                      onClick={() => removePropertyAt(idx)}
                      className="hover:text-red-300"
                      aria-label="Retirer la propriété"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ) : null,
              )}
            </div>
          )}
        </div>
      )}

      {/* Notes */}
      <input
        type="text"
        value={current.notes ?? ""}
        onChange={(e) => update({ notes: e.target.value || null })}
        placeholder="Notes complémentaires (origine, histoire, malédiction...)"
        className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2.5 py-1.5 text-[11px] text-stone-300 focus:border-amber-500 focus:outline-none"
      />

      {/* Explicit actions footer (changes are previewed live in Defense) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-800">
        <button
          type="button"
          onClick={() => onChange(null)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[11px] text-stone-400 hover:text-red-300 hover:bg-stone-900 transition"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Réinitialiser</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChange(initialSnapshotRef.current);
              onClose();
            }}
            className="px-2.5 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 text-stone-300 text-[11px] font-medium"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-sm bg-amber-600 hover:bg-amber-500 text-stone-950 text-[11px] font-bold shadow-sm"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};
