import type React from "react";
import { useEffect, useId, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type {
  EquipmentSlot,
  MagicItem,
  MagicItemEffect,
} from "../../../types/cof2";
import { EQUIPMENT_SLOT_OPTIONS, generateItemId } from "./equipmentLabels";
import { MagicItemDefenseEditor } from "./magicItem/MagicItemDefenseEditor";
import { MagicItemEffectEditor } from "./magicItem/MagicItemEffectEditor";
import { MagicItemGrimoireEditor } from "./magicItem/MagicItemGrimoireEditor";
import {
  CATEGORY_OPTIONS,
  type CategoryKey,
  createDefaultEffect,
} from "./magicItem/magicItemDefaults";

interface MagicItemModalProps {
  initialItem: MagicItem | null;
  onSave: (item: MagicItem) => void;
  onClose: () => void;
}

export const MagicItemModal: React.FC<MagicItemModalProps> = ({
  initialItem,
  onSave,
  onClose,
}) => {
  const idPrefix = useId();
  const [name, setName] = useState(initialItem?.name ?? "");
  const [slot, setSlot] = useState<EquipmentSlot>(initialItem?.slot ?? "none");
  const [equipped, setEquipped] = useState(initialItem?.equipped ?? true);
  const [identified, setIdentified] = useState(initialItem?.identified ?? true);
  const [nmOverride, setNmOverride] = useState<string>(
    initialItem?.magicLevelOverride !== null &&
      initialItem?.magicLevelOverride !== undefined
      ? String(initialItem.magicLevelOverride)
      : "",
  );
  const [notes, setNotes] = useState(initialItem?.notes ?? "");
  const [effect, setEffect] = useState<MagicItemEffect>(
    () => initialItem?.effect ?? createDefaultEffect("defense"),
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleCategoryChange = (cat: CategoryKey) => {
    setEffect(createDefaultEffect(cat));
  };

  const handleSave = () => {
    const trimmedName = name.trim() || "Objet magique";
    const parsedOverride = nmOverride.trim()
      ? Number.parseInt(nmOverride.trim(), 10)
      : null;
    onSave({
      id: initialItem?.id ?? generateItemId("mi"),
      name: trimmedName,
      slot,
      equipped,
      identified,
      magicLevelOverride:
        parsedOverride !== null &&
        Number.isFinite(parsedOverride) &&
        parsedOverride >= 0
          ? parsedOverride
          : null,
      notes: notes.trim() ? notes.trim() : null,
      effect,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="magic-item-modal-title"
    >
      <button
        type="button"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 bg-black/80 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-stone-900 border border-purple-700/60 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-linear-to-r from-purple-950/90 via-stone-900 to-purple-950/90 border-b border-purple-900/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <h3
              id="magic-item-modal-title"
              className="font-serif font-bold text-base text-amber-200"
            >
              {initialItem
                ? "Modifier l'objet magique"
                : "Nouvel objet magique"}
            </h3>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${idPrefix}-name`}
                className="block text-[11px] text-stone-400 mb-1"
              >
                Nom
              </label>
              <input
                id={`${idPrefix}-name`}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Anneau de protection +1"
                className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-stone-100 focus:border-purple-500 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-slot`}
                className="block text-[11px] text-stone-400 mb-1"
              >
                Emplacement
              </label>
              <select
                id={`${idPrefix}-slot`}
                value={slot}
                onChange={(e) => setSlot(e.target.value as EquipmentSlot)}
                className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-stone-200"
              >
                {EQUIPMENT_SLOT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={equipped}
                onChange={(e) => setEquipped(e.target.checked)}
                className="accent-purple-500"
              />
              <span>Équipé / Actif</span>
            </label>
            <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={identified}
                onChange={(e) => setIdentified(e.target.checked)}
                className="accent-amber-500"
              />
              <span>Identifié</span>
            </label>
            <label className="flex items-center gap-1.5 text-stone-400 ml-auto">
              <span>NM forcé</span>
              <input
                type="number"
                min={0}
                placeholder="Auto"
                value={nmOverride}
                onChange={(e) => setNmOverride(e.target.value)}
                className="w-16 bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-purple-200"
              />
            </label>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-category`}
              className="block text-[11px] text-stone-400 mb-1"
            >
              Catégorie d&apos;objet magique
            </label>
            <select
              id={`${idPrefix}-category`}
              value={effect.category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as CategoryKey)
              }
              className="w-full bg-stone-950 border border-purple-700/70 rounded-sm px-2.5 py-1.5 text-stone-100"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-lg bg-stone-950/80 border border-stone-800 space-y-3">
            {effect.category === "defense" ? (
              <MagicItemDefenseEditor effect={effect} onChange={setEffect} />
            ) : effect.category === "grimoire" ? (
              <MagicItemGrimoireEditor effect={effect} onChange={setEffect} />
            ) : (
              <MagicItemEffectEditor effect={effect} onChange={setEffect} />
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes, origine, histoire..."
            className="w-full bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-stone-200 focus:border-purple-500 focus:outline-none"
          />
        </div>

        <div className="px-5 py-3 bg-stone-950/90 border-t border-stone-800 flex justify-end gap-2">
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
            className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-sm"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};
