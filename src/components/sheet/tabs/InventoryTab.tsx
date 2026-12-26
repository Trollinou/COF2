import type React from "react";
import { Suspense, lazy, useId, useState } from "react";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  MagicItem,
} from "../../../types/cof2";
import { ADVENTURER_GEAR } from "../../../engine/compendium";
import { Edit2, Plus, Sparkles, Trash2 } from "lucide-react";
import { MagicSummaryBanner } from "./MagicSummaryBanner";

const MagicItemModal = lazy(() =>
  import("./MagicItemModal").then((m) => ({ default: m.MagicItemModal })),
);
import { ScalingDiceText } from "../../shared/ScalingDiceText";
import {
  EQUIPMENT_SLOT_LABELS,
  formatMagicItemCategoryLabel,
  generateItemId,
  summarizeMagicItemEffect,
} from "./equipmentLabels";

interface InventoryTabProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  updateCharacter: (partial: Partial<CharacterSheet>) => void;
}

export const InventoryTab: React.FC<InventoryTabProps> = ({
  character,
  stats,
  updateCharacter,
}) => {
  const idPrefix = useId();
  const [editingItem, setEditingItem] = useState<MagicItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const magicItems = character.magicItems ?? [];
  const magicSummary = stats.magicSummary;

  const saveMagicItem = (item: MagicItem) => {
    const exists = magicItems.some((m) => m.id === item.id);
    const next = exists
      ? magicItems.map((m) => (m.id === item.id ? item : m))
      : [...magicItems, item];
    updateCharacter({ magicItems: next });
  };

  const toggleEquipped = (id: string) => {
    updateCharacter({
      magicItems: magicItems.map((m) =>
        m.id === id ? { ...m, equipped: !(m.equipped ?? true) } : m,
      ),
    });
  };

  const adjustChargesOrQty = (id: string, delta: number) => {
    updateCharacter({
      magicItems: magicItems.map((m) => {
        if (m.id !== id) return m;
        if (m.effect.category === "wand") {
          const nextCharges = Math.min(
            m.effect.maxCharges,
            Math.max(0, m.effect.currentCharges + delta),
          );
          return { ...m, effect: { ...m.effect, currentCharges: nextCharges } };
        }
        if (m.effect.category === "consumable") {
          const nextQty = Math.max(0, (m.effect.quantity ?? 1) + delta);
          return { ...m, effect: { ...m.effect, quantity: nextQty } };
        }
        if (m.effect.category === "power_ability" && !m.effect.permanent) {
          const maxUses = m.effect.usesPerDay ?? 1;
          const cur = m.effect.remainingUses ?? maxUses;
          const nextUses = Math.min(maxUses, Math.max(0, cur + delta));
          return { ...m, effect: { ...m.effect, remainingUses: nextUses } };
        }
        return m;
      }),
    });
  };

  const removeMagicItem = (id: string) => {
    updateCharacter({
      magicItems: magicItems.filter((m) => m.id !== id),
    });
  };

  const addCatalogGear = (gearId: string) => {
    const ref = ADVENTURER_GEAR.find((g) => g.id === gearId);
    if (!ref) return;
    updateCharacter({
      inventory: [
        ...character.inventory,
        {
          id: generateItemId("inv"),
          name: ref.name,
          quantity: 1,
          notes: ref.notes ?? ref.price,
        },
      ],
    });
  };

  return (
    <div className="space-y-6">
      {/* Money Purse */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-3">
        <h4 className="font-serif font-bold text-amber-200 text-sm">
          Bourse &amp; Pièces
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-stone-950 p-2.5 rounded-lg border border-stone-800 text-center">
            <label
              htmlFor={`${idPrefix}-pp`}
              className="block text-[10px] text-sky-300 font-semibold mb-1"
            >
              Platine (pp)
            </label>
            <input
              id={`${idPrefix}-pp`}
              type="number"
              value={character.coins.pp ?? 0}
              onChange={(e) =>
                updateCharacter({
                  coins: {
                    ...character.coins,
                    pp: Number.parseInt(e.target.value, 10) || 0,
                  },
                })
              }
              className="w-full text-center bg-transparent font-mono text-lg font-bold text-sky-200 focus:outline-none"
            />
          </div>

          <div className="bg-stone-950 p-2.5 rounded-lg border border-stone-800 text-center">
            <label
              htmlFor={`${idPrefix}-po`}
              className="block text-[10px] text-yellow-500 font-semibold mb-1"
            >
              Or (po)
            </label>
            <input
              id={`${idPrefix}-po`}
              type="number"
              value={character.coins.po}
              onChange={(e) =>
                updateCharacter({
                  coins: {
                    ...character.coins,
                    po: Number.parseInt(e.target.value, 10) || 0,
                  },
                })
              }
              className="w-full text-center bg-transparent font-mono text-lg font-bold text-yellow-300 focus:outline-none"
            />
          </div>

          <div className="bg-stone-950 p-2.5 rounded-lg border border-stone-800 text-center">
            <label
              htmlFor={`${idPrefix}-pa`}
              className="block text-[10px] text-amber-500 font-semibold mb-1"
            >
              Argent (pa)
            </label>
            <input
              id={`${idPrefix}-pa`}
              type="number"
              value={character.coins.pa}
              onChange={(e) =>
                updateCharacter({
                  coins: {
                    ...character.coins,
                    pa: Number.parseInt(e.target.value, 10) || 0,
                  },
                })
              }
              className="w-full text-center bg-transparent font-mono text-lg font-bold text-amber-300 focus:outline-none"
            />
          </div>

          <div className="bg-stone-950 p-2.5 rounded-lg border border-stone-800 text-center">
            <label
              htmlFor={`${idPrefix}-pc`}
              className="block text-[10px] text-orange-400 font-semibold mb-1"
            >
              Cuivre (pc)
            </label>
            <input
              id={`${idPrefix}-pc`}
              type="number"
              value={character.coins.pc}
              onChange={(e) =>
                updateCharacter({
                  coins: {
                    ...character.coins,
                    pc: Number.parseInt(e.target.value, 10) || 0,
                  },
                })
              }
              className="w-full text-center bg-transparent font-mono text-lg font-bold text-orange-300 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Magic Summary Banner */}
      {magicSummary && <MagicSummaryBanner summary={magicSummary} />}

      {/* Magic Items List */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <h4 className="font-serif font-bold text-amber-200 text-sm">
              Objets magiques
            </h4>
            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-stone-800 text-purple-300 font-mono">
              {magicItems.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setIsModalOpen(true);
            }}
            className="flex items-center space-x-1 text-xs bg-purple-900/50 hover:bg-purple-800/70 text-purple-100 px-2.5 py-1 rounded-sm border border-purple-700/70"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>

        {magicItems.length === 0 ? (
          <div className="text-center py-4 text-stone-500 text-xs italic">
            Aucun objet magique enregistré.
          </div>
        ) : (
          <div className="space-y-2">
            {magicItems.map((item) => {
              const nm = magicSummary?.itemMagicLevels?.[item.id] ?? 0;
              const estPrice = magicSummary?.itemEstimatedPrices?.[item.id];
              const isEquipped = item.equipped !== false;
              const slotLabel =
                EQUIPMENT_SLOT_LABELS[item.slot ?? "none"] ?? "—";

              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border transition ${
                    isEquipped
                      ? "bg-stone-950/75 border-purple-900/50"
                      : "bg-stone-950/35 border-stone-800 opacity-65"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isEquipped}
                      onChange={() => toggleEquipped(item.id)}
                      title="Équipé / actif"
                      className="mt-1 accent-purple-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-xs text-stone-100">
                          <ScalingDiceText
                            text={item.name}
                            scalingDie={stats.scalingDie}
                          />
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-sm bg-stone-800 text-stone-300 border border-stone-700">
                          {formatMagicItemCategoryLabel(item)}
                        </span>
                        {item.slot && item.slot !== "none" && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-sm bg-amber-950/60 text-amber-300 border border-amber-800/60">
                            {slotLabel}
                          </span>
                        )}
                        <span className="text-[10px] px-1.5 py-0.2 rounded-sm bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
                          NM {nm}
                        </span>
                        {estPrice && (
                          <span className="text-[10px] text-stone-400 font-mono">
                            ~{estPrice}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-purple-200/90">
                        <ScalingDiceText
                          text={summarizeMagicItemEffect(item)}
                          scalingDie={stats.scalingDie}
                        />
                      </div>
                      {item.notes && (
                        <div className="text-[10px] text-stone-400 italic">
                          <ScalingDiceText
                            text={item.notes}
                            scalingDie={stats.scalingDie}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.effect.category === "wand" && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-mono bg-stone-900 border border-stone-700 rounded-sm px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => adjustChargesOrQty(item.id, -1)}
                          className="text-stone-400 hover:text-amber-300 px-0.5"
                        >
                          -
                        </button>
                        <span className="text-purple-200">
                          {item.effect.currentCharges}/{item.effect.maxCharges}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustChargesOrQty(item.id, 1)}
                          className="text-stone-400 hover:text-amber-300 px-0.5"
                        >
                          +
                        </button>
                      </div>
                    )}
                    {item.effect.category === "consumable" && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-mono bg-stone-900 border border-stone-700 rounded-sm px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => adjustChargesOrQty(item.id, -1)}
                          className="text-stone-400 hover:text-amber-300 px-0.5"
                        >
                          -
                        </button>
                        <span className="text-amber-200">
                          ×{item.effect.quantity ?? 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustChargesOrQty(item.id, 1)}
                          className="text-stone-400 hover:text-amber-300 px-0.5"
                        >
                          +
                        </button>
                      </div>
                    )}
                    {item.effect.category === "power_ability" &&
                      !item.effect.permanent &&
                      item.effect.usesPerDay && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-mono bg-stone-900 border border-stone-700 rounded-sm px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => adjustChargesOrQty(item.id, -1)}
                            className="text-stone-400 hover:text-amber-300 px-0.5"
                          >
                            -
                          </button>
                          <span className="text-purple-200">
                            {item.effect.remainingUses ??
                              item.effect.usesPerDay}
                            /{item.effect.usesPerDay}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustChargesOrQty(item.id, 1)}
                            className="text-stone-400 hover:text-amber-300 px-0.5"
                          >
                            +
                          </button>
                        </div>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setIsModalOpen(true);
                      }}
                      className="text-stone-400 hover:text-amber-300 p-1"
                      title="Modifier"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMagicItem(item.id)}
                      className="text-stone-500 hover:text-red-400 p-1"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Items Inventory */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-serif font-bold text-amber-200 text-sm">
            Inventaire d&apos;équipement
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            {ADVENTURER_GEAR.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addCatalogGear(e.target.value);
                    e.target.value = "";
                  }
                }}
                className="bg-stone-800 border border-stone-700 text-xs text-stone-200 rounded-sm px-2 py-1 focus:outline-none"
              >
                <option value="" disabled>
                  + Catalogue LDB...
                </option>
                <optgroup label="Matériel d'aventurier">
                  {ADVENTURER_GEAR.filter((g) => g.category === "materiel").map(
                    (g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.price})
                      </option>
                    ),
                  )}
                </optgroup>
                <optgroup label="Montures & véhicules">
                  {ADVENTURER_GEAR.filter((g) => g.category === "monture").map(
                    (g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.price})
                      </option>
                    ),
                  )}
                </optgroup>
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                const newItem = {
                  id: generateItemId("item"),
                  name: "Nouvel objet",
                  quantity: 1,
                };
                updateCharacter({
                  inventory: [...character.inventory, newItem],
                });
              }}
              className="flex items-center space-x-1 text-xs bg-stone-800 hover:bg-stone-700 text-amber-300 px-2.5 py-1 rounded-sm border border-stone-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Libre</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {character.inventory.map((item, idx) => (
            <div
              key={item.id || idx}
              className="flex items-center space-x-2 p-2 rounded-sm bg-stone-950/60 border border-stone-800"
            >
              <input
                type="number"
                min="1"
                value={item.quantity}
                onChange={(e) => {
                  const updated = [...character.inventory];
                  updated[idx] = {
                    ...item,
                    quantity: Number.parseInt(e.target.value, 10) || 1,
                  };
                  updateCharacter({ inventory: updated });
                }}
                className="w-12 bg-stone-900 border border-stone-700 rounded-sm px-1.5 py-1 text-center font-mono text-xs text-amber-300 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-0.5">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => {
                    const updated = [...character.inventory];
                    updated[idx] = { ...item, name: e.target.value };
                    updateCharacter({ inventory: updated });
                  }}
                  className="w-full bg-transparent border-b border-transparent hover:border-stone-700 focus:border-amber-500 px-1.5 py-0.5 text-xs text-stone-200 focus:outline-none"
                />
                <input
                  type="text"
                  value={item.notes ?? ""}
                  placeholder="Note / prix..."
                  onChange={(e) => {
                    const updated = [...character.inventory];
                    updated[idx] = {
                      ...item,
                      notes: e.target.value || undefined,
                    };
                    updateCharacter({ inventory: updated });
                  }}
                  className="w-full bg-transparent px-1.5 text-[10px] text-stone-400 focus:text-stone-200 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  updateCharacter({
                    inventory: character.inventory.filter((_, i) => i !== idx),
                  });
                }}
                className="text-stone-500 hover:text-red-400 p-1 shrink-0"
                title="Supprimer cet objet"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {isModalOpen && (
        <Suspense fallback={null}>
          <MagicItemModal
            initialItem={editingItem}
            onSave={saveMagicItem}
            onClose={() => {
              setIsModalOpen(false);
              setEditingItem(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
