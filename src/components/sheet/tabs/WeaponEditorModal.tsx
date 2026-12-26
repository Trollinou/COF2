import type React from "react";
import { useEffect, useId, useState } from "react";
import { Plus, Sparkles, Trash2, X } from "lucide-react";
import type {
  CharacterWeaponInstance,
  EquipmentTier,
  WeaponAmmoConfig,
  WeaponItem,
  WeaponMagicProperty,
  WeaponQualityTarget,
} from "../../../types/cof2";
import {
  WEAPON_BANE_TARGETS,
  WEAPON_ELEMENTS,
  formatWeaponPropertyBadge,
  isProjectileWeapon,
} from "./equipmentLabels";

interface WeaponEditorModalProps {
  weapon: CharacterWeaponInstance;
  baseWeapon?: WeaponItem;
  magicLevel: number;
  estimatedPrice: string;
  isRacialTwoHanded: boolean;
  onSave: (updated: CharacterWeaponInstance) => void;
  onClose: () => void;
}

export const WeaponEditorModal: React.FC<WeaponEditorModalProps> = ({
  weapon,
  baseWeapon,
  magicLevel,
  estimatedPrice,
  isRacialTwoHanded,
  onSave,
  onClose,
}) => {
  const idPrefix = useId();
  const [draft, setDraft] = useState<CharacterWeaponInstance>(() => ({
    ...weapon,
    isEquipped: weapon.isEquipped ?? true,
    wieldMode:
      weapon.wieldMode ?? (weapon.requiresTwoHands ? "two_hands" : "one_hand"),
    tier: weapon.tier ?? "standard",
    qualityTarget: weapon.qualityTarget ?? "attack",
    magicBonus: weapon.magicBonus ?? 0,
    magicProperties: [...(weapon.magicProperties ?? [])],
    ammo: weapon.ammo ?? { kind: "standard" },
    identified: weapon.identified ?? true,
  }));

  const [elementChoice, setElementChoice] = useState<string>(
    WEAPON_ELEMENTS[0],
  );
  const [elementIntensity, setElementIntensity] = useState<number>(1);
  const [baneChoice, setBaneChoice] = useState<string>(WEAPON_BANE_TARGETS[0]);
  const [baneIntensity, setBaneIntensity] = useState<number>(1);
  const [parryDef, setParryDef] = useState<number>(1);
  const [customLabel, setCustomLabel] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customNm, setCustomNm] = useState(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isVersatile = Boolean(baseWeapon?.tags?.includes("polyvalente"));
  const showAmmo =
    draft.category === "distance" && isProjectileWeapon(baseWeapon?.tags);

  const props = draft.magicProperties ?? [];
  const hasKeen = props.some((p) => p.kind === "keen");
  const hasParrying = props.some((p) => p.kind === "parrying");

  const setTier = (tier: EquipmentTier) => {
    if (tier === "magic") {
      setDraft((d) => ({
        ...d,
        tier,
        magicBonus: d.magicBonus ?? 1,
      }));
    } else {
      setDraft((d) => ({
        ...d,
        tier,
        magicBonus: 0,
        magicProperties: [],
      }));
    }
  };

  const addProp = (prop: WeaponMagicProperty) => {
    setDraft((d) => ({
      ...d,
      magicProperties: [...(d.magicProperties ?? []), prop],
    }));
  };

  const removePropAt = (idx: number) => {
    setDraft((d) => ({
      ...d,
      magicProperties: (d.magicProperties ?? []).filter((_, i) => i !== idx),
    }));
  };

  const togglePropIntensity = (idx: number) => {
    setDraft((d) => ({
      ...d,
      magicProperties: (d.magicProperties ?? []).map((p, i) => {
        if (i !== idx) return p;
        if (p.kind === "keen" || p.kind === "elemental" || p.kind === "bane") {
          return { ...p, intensity: (p.intensity ?? 1) === 1 ? 2 : 1 };
        }
        return p;
      }),
    }));
  };

  const handleSave = () => {
    const nextRequires2H =
      isRacialTwoHanded ||
      baseWeapon?.hands === 2 ||
      (isVersatile && draft.wieldMode === "two_hands");
    onSave({
      ...draft,
      name: draft.name.trim() || baseWeapon?.name || weapon.name,
      requiresTwoHands: nextRequires2H,
      notes: draft.notes?.trim() ? draft.notes.trim() : null,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weapon-editor-modal-title"
    >
      <button
        type="button"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 bg-black/80 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-stone-900 border border-amber-700/60 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-linear-to-r from-amber-950/90 via-stone-900 to-amber-950/90 border-b border-amber-900/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <div>
              <h3
                id="weapon-editor-modal-title"
                className="font-serif font-bold text-base text-amber-200"
              >
                Personnaliser l&apos;arme
              </h3>
              <p className="text-[11px] text-stone-400">
                {baseWeapon?.name ?? draft.weaponRefId}
                {magicLevel > 0 ? ` • NM ${magicLevel}` : ""}
                {estimatedPrice ? ` • ~${estimatedPrice}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="text-stone-400 hover:text-stone-100 p-1 rounded-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {/* Name + toggles */}
          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-name`}
              className="block text-[11px] text-stone-400"
            >
              Nom affiché
            </label>
            <input
              id={`${idPrefix}-name`}
              type="text"
              value={draft.name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, name: e.target.value }))
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-md px-3 py-2 text-sm text-stone-100 focus:border-amber-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isEquipped !== false}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, isEquipped: e.target.checked }))
                  }
                  className="accent-amber-500"
                />
                <span>Équipée (compte dans les totaux)</span>
              </label>
              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.identified !== false}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, identified: e.target.checked }))
                  }
                  className="accent-amber-500"
                />
                <span>Identifiée</span>
              </label>
            </div>
          </div>

          {/* Versatile grip */}
          {isVersatile && !isRacialTwoHanded && (
            <div className="space-y-1.5">
              <span className="text-[11px] text-stone-400">Prise en main</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "one_hand", label: "1 main" },
                    {
                      id: "two_hands",
                      label: `2 mains (${baseWeapon?.twoHandedDamage ?? "DM 2M"})`,
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, wieldMode: mode.id }))
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                      draft.wieldMode === mode.id
                        ? "bg-amber-600/80 border-amber-400 text-stone-950"
                        : "bg-stone-950 border-stone-700 text-stone-300"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Exclusive Tier */}
          <div className="space-y-2">
            <span className="text-[11px] text-stone-400">
              Catégorie (exclusif : normale, de qualité ou magique)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "standard", label: "Normale" },
                  { id: "quality", label: "De qualité" },
                  { id: "magic", label: "Magique" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTier(t.id)}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition ${
                    draft.tier === t.id
                      ? t.id === "magic"
                        ? "bg-purple-700 border-purple-400 text-white"
                        : t.id === "quality"
                          ? "bg-amber-600 border-amber-400 text-stone-950"
                          : "bg-stone-700 border-stone-500 text-white"
                      : "bg-stone-950 border-stone-800 text-stone-400 hover:border-stone-700"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quality choice */}
          {draft.tier === "quality" && (
            <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-800/50 space-y-2">
              <span className="text-[11px] text-amber-200 font-semibold">
                Bonus d&apos;artisanat (permanent sur cette arme)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "attack", label: "+1 en Attaque" },
                    { id: "damage", label: "+1 aux Dommages" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        qualityTarget: opt.id as WeaponQualityTarget,
                      }))
                    }
                    className={`px-3 py-1.5 rounded-sm border text-xs font-semibold ${
                      draft.qualityTarget === opt.id
                        ? "bg-amber-600 border-amber-400 text-stone-950"
                        : "bg-stone-950 border-stone-700 text-stone-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Magic options */}
          {draft.tier === "magic" && (
            <div className="p-3 rounded-lg bg-purple-950/20 border border-purple-700/50 space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor={`${idPrefix}-magic-bonus`}
                  className="text-purple-200 font-semibold"
                >
                  Bonus magique (ATQ &amp; DM)
                </label>
                <select
                  id={`${idPrefix}-magic-bonus`}
                  value={draft.magicBonus ?? 0}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      magicBonus: Number.parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="bg-stone-950 border border-purple-600 rounded-sm px-2.5 py-1 font-mono text-purple-200"
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      +{n} {n === 0 ? "(Parade pure)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick property adders */}
              <div className="space-y-2 pt-2 border-t border-purple-900/40">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={hasKeen}
                    onClick={() => addProp({ kind: "keen", intensity: 1 })}
                    className="px-2.5 py-1 rounded-sm bg-stone-900 hover:bg-purple-900/60 border border-purple-700/60 text-purple-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    + Affûtée (+1 crit, +1d4°)
                  </button>
                  <div className="inline-flex items-center gap-1 bg-stone-900 border border-purple-700/60 rounded-sm px-1.5 py-0.5">
                    <span className="text-purple-300">Parade +</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={parryDef}
                      onChange={(e) =>
                        setParryDef(Number.parseInt(e.target.value, 10) || 1)
                      }
                      className="w-10 bg-stone-950 border border-stone-700 rounded-sm text-center font-mono text-purple-200"
                    />
                    <button
                      type="button"
                      disabled={hasParrying}
                      onClick={() =>
                        addProp({
                          kind: "parrying",
                          defenseBonus: Math.max(1, parryDef),
                        })
                      }
                      className="px-1.5 py-0.5 rounded-sm bg-purple-800/80 hover:bg-purple-700 text-white disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Elemental */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={elementChoice}
                    onChange={(e) => setElementChoice(e.target.value)}
                    className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  >
                    {WEAPON_ELEMENTS.map((el) => (
                      <option key={el} value={el}>
                        Élément : {el}
                      </option>
                    ))}
                  </select>
                  <select
                    value={elementIntensity}
                    onChange={(e) =>
                      setElementIntensity(
                        Number.parseInt(e.target.value, 10) || 1,
                      )
                    }
                    className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  >
                    <option value={1}>×1 (+1d4°, NM +2)</option>
                    <option value={2}>×2 (+2d4°, NM +4)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      addProp({
                        kind: "elemental",
                        element: elementChoice,
                        intensity: elementIntensity,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 border border-purple-700/60 text-purple-200"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter</span>
                  </button>
                </div>

                {/* Bane */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={baneChoice}
                    onChange={(e) => setBaneChoice(e.target.value)}
                    className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  >
                    {WEAPON_BANE_TARGETS.map((tgt) => (
                      <option key={tgt} value={tgt}>
                        Fléau : {tgt}
                      </option>
                    ))}
                  </select>
                  <select
                    value={baneIntensity}
                    onChange={(e) =>
                      setBaneIntensity(Number.parseInt(e.target.value, 10) || 1)
                    }
                    className="bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  >
                    <option value={1}>×1 (+1d4°, NM +1)</option>
                    <option value={2}>×2 (+2d4°, NM +2)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      addProp({
                        kind: "bane",
                        target: baneChoice,
                        intensity: baneIntensity,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 border border-purple-700/60 text-purple-200"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter</span>
                  </button>
                </div>

                {/* Custom */}
                <div className="grid grid-cols-12 gap-1.5">
                  <input
                    type="text"
                    placeholder="Spéciale libre"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    className="col-span-4 bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  />
                  <input
                    type="text"
                    placeholder="Description"
                    value={customDesc}
                    onChange={(e) => setCustomDesc(e.target.value)}
                    className="col-span-5 bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-stone-200"
                  />
                  <input
                    type="number"
                    min={0}
                    title="NM"
                    value={customNm}
                    onChange={(e) =>
                      setCustomNm(Number.parseInt(e.target.value, 10) || 0)
                    }
                    className="col-span-1 bg-stone-950 border border-stone-700 rounded-sm px-1 py-1 text-center font-mono text-purple-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customLabel.trim()) return;
                      addProp({
                        kind: "custom",
                        label: customLabel.trim(),
                        description: customDesc.trim(),
                        magicLevel: Math.max(0, customNm || 0),
                      });
                      setCustomLabel("");
                      setCustomDesc("");
                      setCustomNm(1);
                    }}
                    className="col-span-2 px-1 py-1 rounded-sm bg-stone-800 hover:bg-stone-700 border border-stone-700 text-purple-200"
                  >
                    + Libre
                  </button>
                </div>
              </div>

              {/* Active properties */}
              {props.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-purple-900/40">
                  {props.map((p, idx) => (
                    <span
                      key={`${p.kind}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-purple-950/90 border border-purple-600/70 text-[11px] text-purple-100"
                    >
                      <span>{formatWeaponPropertyBadge(p)}</span>
                      {(p.kind === "keen" ||
                        p.kind === "elemental" ||
                        p.kind === "bane") && (
                        <button
                          type="button"
                          onClick={() => togglePropIntensity(idx)}
                          className="text-[9px] px-1 rounded-sm bg-purple-800 hover:bg-purple-700 font-mono"
                          title="Basculer simple / doublée"
                        >
                          ×{p.intensity ?? 1}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removePropAt(idx)}
                        className="hover:text-red-300"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Projectiles config */}
          {showAmmo && (
            <div className="p-3 rounded-lg bg-stone-950/80 border border-stone-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-300">
                  Projectiles actifs (flèches / carreaux / billes)
                </span>
                <span className="text-[10px] text-stone-400">
                  Consommable • NM 0
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draft.ammo?.kind ?? "standard"}
                  onChange={(e) => {
                    const kind = e.target.value as WeaponAmmoConfig["kind"];
                    if (kind === "magic") {
                      setDraft((d) => ({
                        ...d,
                        ammo: { kind: "magic", bonus: 1 },
                      }));
                    } else if (kind === "quality") {
                      setDraft((d) => ({ ...d, ammo: { kind: "quality" } }));
                    } else {
                      setDraft((d) => ({ ...d, ammo: { kind: "standard" } }));
                    }
                  }}
                  className="bg-stone-900 border border-stone-700 rounded-sm px-2.5 py-1.5 text-stone-200"
                >
                  <option value="standard">Normaux</option>
                  <option value="quality">De qualité (+1 DM)</option>
                  <option value="magic">Magiques</option>
                </select>
                {draft.ammo?.kind === "magic" && (
                  <select
                    value={draft.ammo.bonus}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        ammo: {
                          kind: "magic",
                          bonus: Number.parseInt(e.target.value, 10) || 1,
                        },
                      }))
                    }
                    className="bg-stone-900 border border-emerald-700 rounded-sm px-2.5 py-1.5 font-mono text-emerald-200"
                  >
                    {[1, 2, 3, 4, 5].map((b) => (
                      <option key={b} value={b}>
                        +{b}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Legacy manual adjustments collapsed */}
          <details className="rounded-lg bg-stone-950/60 border border-stone-800 px-3 py-2">
            <summary className="cursor-pointer text-[11px] text-stone-400 hover:text-stone-200">
              Ajustements manuels avancés (hors magie)
            </summary>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <label className="flex items-center justify-between gap-2 text-[11px] text-stone-300">
                <span>Bonus ATQ manuel</span>
                <input
                  type="number"
                  value={draft.bonusAttack ?? 0}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      bonusAttack: Number.parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="w-16 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-stone-200"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-[11px] text-stone-300">
                <span>Bonus DM manuel</span>
                <input
                  type="number"
                  value={draft.bonusDamage ?? 0}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      bonusDamage: Number.parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="w-16 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-stone-200"
                />
              </label>
            </div>
          </details>

          {/* Notes */}
          <div className="space-y-1">
            <label
              htmlFor={`${idPrefix}-notes`}
              className="block text-[11px] text-stone-400"
            >
              Notes
            </label>
            <textarea
              id={`${idPrefix}-notes`}
              rows={2}
              value={draft.notes ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, notes: e.target.value }))
              }
              placeholder="Origine, histoire, conditions particulières..."
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-stone-200 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="px-5 py-3 bg-stone-950/90 border-t border-stone-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-medium"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold shadow-sm"
          >
            Appliquer
          </button>
        </div>
      </div>
    </div>
  );
};
