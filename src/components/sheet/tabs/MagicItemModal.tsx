import type React from "react";
import { useEffect, useState } from "react";
import { Plus, Sparkles, Trash2, X } from "lucide-react";
import type {
  ConsumableKind,
  DefenseMagicProperty,
  EquipmentSlot,
  GrimoireSchool,
  GrimoireSpellEntry,
  MagicItem,
  MagicItemEffect,
  MagicResourceTarget,
  StatCode,
} from "../../../types/cof2";
import { ALL_STAT_CODES, STAT_NAMES } from "../../../engine/compendium";
import {
  CONSUMABLE_KIND_LABELS,
  DEFENSE_SUBSTANCES,
  DEFENSE_TOGGLE_PROPERTIES,
  EQUIPMENT_SLOT_OPTIONS,
  MAGIC_RESOURCE_LABELS,
  formatDefensePropertyBadge,
  generateItemId,
} from "./equipmentLabels";

interface MagicItemModalProps {
  initialItem: MagicItem | null;
  onSave: (item: MagicItem) => void;
  onClose: () => void;
}

type CategoryKey = MagicItemEffect["category"];

const CATEGORY_OPTIONS: readonly { id: CategoryKey; label: string }[] = [
  { id: "defense", label: "Objet de défense (anneau, cape, robe, bracelets)" },
  { id: "power_stat", label: "Objet de puissance (caractéristique)" },
  { id: "power_resource", label: "Objet mineur de puissance (PV/DR/PC/PM)" },
  { id: "scepter", label: "Sceptre de magie (sorts)" },
  { id: "skill", label: "Objet de compétence (+5)" },
  { id: "power_ability", label: "Objet de pouvoir (capacité)" },
  { id: "wand", label: "Baguette magique (charges)" },
  { id: "grimoire", label: "Grimoire de pouvoir (sorts/jour)" },
  { id: "consumable", label: "Consommable (potion, parchemin, projectiles)" },
];

function createDefaultEffect(category: CategoryKey): MagicItemEffect {
  switch (category) {
    case "defense":
      return {
        category: "defense",
        defenseBonus: 1,
        replacesArmorDef: false,
        properties: [],
      };
    case "power_stat":
      return { category: "power_stat", stat: "FOR", bonus: 1 };
    case "power_resource":
      return { category: "power_resource", resource: "hp", bonus: 5 };
    case "scepter":
      return {
        category: "scepter",
        magicAttackBonus: 1,
        magicDamageBonus: 1,
        elementRestriction: null,
      };
    case "skill":
      return { category: "skill", skillLabel: "Discrétion", skillBonus: 5 };
    case "power_ability":
      return {
        category: "power_ability",
        abilityLabel: "",
        description: "",
        abilityRank: 1,
        permanent: false,
        usesPerDay: 1,
        remainingUses: 1,
      };
    case "wand":
      return {
        category: "wand",
        spellName: "",
        spellRank: 1,
        maxCharges: 20,
        currentCharges: 20,
        commandWord: null,
      };
    case "grimoire":
      return {
        category: "grimoire",
        school: "profane",
        spells: [{ name: "", rank: 1, usesPerDay: 1, remainingUses: 1 }],
      };
    case "consumable":
      return {
        category: "consumable",
        kind: "potion",
        spellRank: 1,
        quantity: 1,
        description: "",
      };
  }
}

export const MagicItemModal: React.FC<MagicItemModalProps> = ({
  initialItem,
  onSave,
  onClose,
}) => {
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
  const [resSub, setResSub] = useState<string>(DEFENSE_SUBSTANCES[0]);
  const [resAmt, setResAmt] = useState<number>(10);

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

  const updateDefenseProps = (nextProps: DefenseMagicProperty[]) => {
    if (effect.category !== "defense") return;
    setEffect({ ...effect, properties: nextProps });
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
        className="fixed inset-0 bg-black/80 backdrop-blur-sm cursor-default"
      />
      <div className="relative z-10 bg-stone-900 border border-purple-700/60 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-gradient-to-r from-purple-950/90 via-stone-900 to-purple-950/90 border-b border-purple-900/50 flex items-center justify-between gap-2">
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
            className="text-stone-400 hover:text-stone-100 p-1 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">
                Nom
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Anneau de protection +1"
                className="w-full bg-stone-950 border border-stone-700 rounded px-2.5 py-1.5 text-stone-100 focus:border-purple-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">
                Emplacement
              </label>
              <select
                value={slot}
                onChange={(e) => setSlot(e.target.value as EquipmentSlot)}
                className="w-full bg-stone-950 border border-stone-700 rounded px-2.5 py-1.5 text-stone-200"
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
                className="w-16 bg-stone-950 border border-stone-700 rounded px-2 py-1 text-center font-mono text-purple-200"
              />
            </label>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">
              Catégorie d&apos;objet magique
            </label>
            <select
              value={effect.category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as CategoryKey)
              }
              className="w-full bg-stone-950 border border-purple-700/70 rounded px-2.5 py-1.5 text-stone-100"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Dynamic effect editor */}
          <div className="p-3 rounded-lg bg-stone-950/80 border border-stone-800 space-y-3">
            {effect.category === "defense" && (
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
                        setEffect({
                          ...effect,
                          defenseBonus:
                            Number.parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-16 bg-stone-900 border border-purple-700 rounded px-2 py-1 font-mono text-center text-purple-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-stone-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(effect.replacesArmorDef)}
                      onChange={(e) =>
                        setEffect({
                          ...effect,
                          replacesArmorDef: e.target.checked,
                        })
                      }
                      className="accent-purple-500"
                    />
                    <span>
                      Remplace l&apos;armure (ex. Bracelets de défense)
                    </span>
                  </label>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-stone-400">
                    Réduction des DM (exclusif) :
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(() => {
                      const props = effect.properties ?? [];
                      const rdMode = props.some(
                        (p) => p.kind === "superior_defense_rd",
                      )
                        ? "superior"
                        : props.some((p) => p.kind === "defense_rd")
                          ? "normal"
                          : "none";
                      return (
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
                            const filtered: DefenseMagicProperty[] =
                              props.filter(
                                (p) =>
                                  p.kind !== "defense_rd" &&
                                  p.kind !== "superior_defense_rd",
                              );
                            if (opt.id === "normal") {
                              filtered.push({ kind: "defense_rd" });
                            }
                            if (opt.id === "superior") {
                              filtered.push({ kind: "superior_defense_rd" });
                            }
                            updateDefenseProps(filtered);
                          }}
                          className={`px-1.5 py-1 rounded border text-[10px] font-medium transition ${
                            rdMode === opt.id
                              ? "bg-purple-900/70 border-purple-500 text-purple-100"
                              : "bg-stone-900 border-stone-800 text-stone-400 hover:border-stone-700"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ));
                    })()}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEFENSE_TOGGLE_PROPERTIES.filter((p) => !p.armorOnly).map(
                    (prop) => {
                      const props = effect.properties ?? [];
                      const checked = props.some((x) => x.kind === prop.kind);
                      return (
                        <label
                          key={prop.kind}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer ${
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
                    },
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={resSub}
                    onChange={(e) => setResSub(e.target.value)}
                    className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-[11px] text-stone-200"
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
                    onChange={(e) =>
                      setResAmt(Number.parseInt(e.target.value, 10) || 10)
                    }
                    className="w-14 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-center font-mono text-stone-200"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateDefenseProps([
                        ...(effect.properties ?? []),
                        {
                          kind: "substance_resistance",
                          substance: resSub,
                          amount: Math.max(1, resAmt),
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-[11px] text-purple-200"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter</span>
                  </button>
                </div>
                {(effect.properties ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {(effect.properties ?? []).map((p, idx) => (
                      <span
                        key={`${p.kind}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-950/70 border border-purple-700/60 text-[10px] text-purple-200"
                      >
                        {formatDefensePropertyBadge(p)}
                        <button
                          type="button"
                          onClick={() =>
                            updateDefenseProps(
                              (effect.properties ?? []).filter(
                                (_, i) => i !== idx,
                              ),
                            )
                          }
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}

            {effect.category === "power_stat" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">
                    Caractéristique
                  </span>
                  <select
                    value={effect.stat}
                    onChange={(e) =>
                      setEffect({ ...effect, stat: e.target.value as StatCode })
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  >
                    {ALL_STAT_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code} — {STAT_NAMES[code]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">
                    Bonus (NM = ×3)
                  </span>
                  <select
                    value={effect.bonus}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        bonus: Number.parseInt(e.target.value, 10) || 1,
                      })
                    }
                    className="w-full bg-stone-900 border border-purple-700 rounded px-2 py-1.5 font-mono text-purple-200"
                  >
                    {[1, 2, 3].map((b) => (
                      <option key={b} value={b}>
                        +{b} (NM {b * 3})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {effect.category === "power_resource" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">Ressource</span>
                  <select
                    value={effect.resource}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        resource: e.target.value as MagicResourceTarget,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  >
                    {(["hp", "dr", "pc", "pm"] as MagicResourceTarget[]).map(
                      (r) => (
                        <option key={r} value={r}>
                          {MAGIC_RESOURCE_LABELS[r]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">Bonus</span>
                  <input
                    type="number"
                    min={1}
                    value={effect.bonus}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        bonus: Number.parseInt(e.target.value, 10) || 1,
                      })
                    }
                    className="w-full bg-stone-900 border border-purple-700 rounded px-2 py-1.5 font-mono text-purple-200"
                  />
                </label>
              </div>
            )}

            {effect.category === "scepter" && (
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">
                    ATQ magique +
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={effect.magicAttackBonus}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        magicAttackBonus:
                          Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full bg-stone-900 border border-purple-700 rounded px-2 py-1.5 font-mono text-purple-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">DM sorts +</span>
                  <input
                    type="number"
                    min={0}
                    value={effect.magicDamageBonus}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        magicDamageBonus:
                          Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full bg-stone-900 border border-purple-700 rounded px-2 py-1.5 font-mono text-purple-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">
                    Élément (opt.)
                  </span>
                  <input
                    type="text"
                    placeholder="Tous"
                    value={effect.elementRestriction ?? ""}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        elementRestriction: e.target.value || null,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  />
                </label>
              </div>
            )}

            {effect.category === "skill" && (
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 space-y-1">
                  <span className="text-[11px] text-stone-400">
                    Type de test
                  </span>
                  <input
                    type="text"
                    value={effect.skillLabel}
                    onChange={(e) =>
                      setEffect({ ...effect, skillLabel: e.target.value })
                    }
                    placeholder="ex. Discrétion, Détection de danger"
                    className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-stone-400">Bonus +</span>
                  <input
                    type="number"
                    min={1}
                    value={effect.skillBonus ?? 5}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        skillBonus: Number.parseInt(e.target.value, 10) || 5,
                      })
                    }
                    className="w-full bg-stone-900 border border-purple-700 rounded px-2 py-1.5 font-mono text-purple-200"
                  />
                </label>
              </div>
            )}

            {effect.category === "power_ability" && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Capacité reproduite"
                    value={effect.abilityLabel}
                    onChange={(e) =>
                      setEffect({ ...effect, abilityLabel: e.target.value })
                    }
                    className="col-span-2 bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  />
                  <label className="flex items-center gap-1.5 text-stone-400">
                    <span>Rang</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={effect.abilityRank}
                      onChange={(e) =>
                        setEffect({
                          ...effect,
                          abilityRank: Number.parseInt(e.target.value, 10) || 1,
                        })
                      }
                      className="w-12 bg-stone-900 border border-purple-700 rounded px-1.5 py-1 text-center font-mono text-purple-200"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(effect.permanent)}
                      onChange={(e) =>
                        setEffect({ ...effect, permanent: e.target.checked })
                      }
                      className="accent-purple-500"
                    />
                    <span>Permanent</span>
                  </label>
                  {!effect.permanent && (
                    <label className="flex items-center gap-1.5 text-stone-300">
                      <span>Utilisations / jour :</span>
                      <input
                        type="number"
                        min={1}
                        value={effect.usesPerDay ?? 1}
                        onChange={(e) => {
                          const u = Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1,
                          );
                          setEffect({
                            ...effect,
                            usesPerDay: u,
                            remainingUses: u,
                          });
                        }}
                        className="w-14 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-center font-mono text-stone-200"
                      />
                    </label>
                  )}
                </div>
                <textarea
                  rows={2}
                  placeholder="Effet du pouvoir..."
                  value={effect.description}
                  onChange={(e) =>
                    setEffect({ ...effect, description: e.target.value })
                  }
                  className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                />
              </div>
            )}

            {effect.category === "wand" && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Sort contenu"
                  value={effect.spellName}
                  onChange={(e) =>
                    setEffect({ ...effect, spellName: e.target.value })
                  }
                  className="col-span-2 bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                />
                <label className="flex items-center justify-between gap-2 text-stone-300">
                  <span>Rang du sort</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={effect.spellRank}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        spellRank: Number.parseInt(e.target.value, 10) || 1,
                      })
                    }
                    className="w-14 bg-stone-900 border border-purple-700 rounded px-2 py-1 text-center font-mono text-purple-200"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-stone-300">
                  <span>Charges max</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={effect.maxCharges}
                    onChange={(e) => {
                      const c = Math.max(
                        1,
                        Number.parseInt(e.target.value, 10) || 1,
                      );
                      setEffect({
                        ...effect,
                        maxCharges: c,
                        currentCharges: Math.min(effect.currentCharges, c),
                      });
                    }}
                    className="w-16 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-center font-mono text-stone-200"
                  />
                </label>
                <input
                  type="text"
                  placeholder="Mot de commande (optionnel)"
                  value={effect.commandWord ?? ""}
                  onChange={(e) =>
                    setEffect({
                      ...effect,
                      commandWord: e.target.value || null,
                    })
                  }
                  className="col-span-2 bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                />
              </div>
            )}

            {effect.category === "grimoire" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <select
                    value={effect.school}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        school: e.target.value as GrimoireSchool,
                      })
                    }
                    className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-stone-200"
                  >
                    <option value="profane">
                      Magie profane (Mages / Bardes)
                    </option>
                    <option value="divine">
                      Magie divine (Mystiques / Bardes)
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setEffect({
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
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-purple-200"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Sort</span>
                  </button>
                </div>
                {(effect.spells ?? []).map(
                  (sp: GrimoireSpellEntry, idx: number) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-1.5 items-center"
                    >
                      <input
                        type="text"
                        placeholder="Nom du sort"
                        value={sp.name}
                        onChange={(e) => {
                          const next = [...(effect.spells ?? [])];
                          next[idx] = { ...sp, name: e.target.value };
                          setEffect({ ...effect, spells: next });
                        }}
                        className="col-span-7 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-stone-200"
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
                          setEffect({ ...effect, spells: next });
                        }}
                        className="col-span-2 bg-stone-900 border border-purple-700 rounded px-1 py-1 text-center font-mono text-purple-200"
                      />
                      <input
                        type="number"
                        min={1}
                        title="Utilisations/jour"
                        value={sp.usesPerDay}
                        onChange={(e) => {
                          const u = Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1,
                          );
                          const next = [...(effect.spells ?? [])];
                          next[idx] = {
                            ...sp,
                            usesPerDay: u,
                            remainingUses: u,
                          };
                          setEffect({ ...effect, spells: next });
                        }}
                        className="col-span-2 bg-stone-900 border border-stone-700 rounded px-1 py-1 text-center font-mono text-stone-200"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEffect({
                            ...effect,
                            spells: (effect.spells ?? []).filter(
                              (_, i) => i !== idx,
                            ),
                          })
                        }
                        className="col-span-1 text-stone-500 hover:text-red-400 flex justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ),
                )}
              </div>
            )}

            {effect.category === "consumable" && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={effect.kind}
                    onChange={(e) =>
                      setEffect({
                        ...effect,
                        kind: e.target.value as ConsumableKind,
                      })
                    }
                    className="bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                  >
                    {(["potion", "scroll", "ammo"] as ConsumableKind[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {CONSUMABLE_KIND_LABELS[k]}
                        </option>
                      ),
                    )}
                  </select>
                  <label className="flex items-center justify-between gap-1 text-stone-300">
                    <span>Rang</span>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={effect.spellRank ?? 0}
                      onChange={(e) => {
                        const r = Number.parseInt(e.target.value, 10) || 0;
                        setEffect({ ...effect, spellRank: r > 0 ? r : null });
                      }}
                      className="w-12 bg-stone-900 border border-stone-700 rounded px-1 py-1 text-center font-mono text-stone-200"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1 text-stone-300">
                    <span>Qté</span>
                    <input
                      type="number"
                      min={1}
                      value={effect.quantity ?? 1}
                      onChange={(e) =>
                        setEffect({
                          ...effect,
                          quantity: Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1,
                          ),
                        })
                      }
                      className="w-12 bg-stone-900 border border-stone-700 rounded px-1 py-1 text-center font-mono text-stone-200"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  placeholder="Effet / description"
                  value={effect.description ?? ""}
                  onChange={(e) =>
                    setEffect({ ...effect, description: e.target.value })
                  }
                  className="w-full bg-stone-900 border border-stone-700 rounded px-2 py-1.5 text-stone-200"
                />
              </div>
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes, origine, histoire..."
            className="w-full bg-stone-950 border border-stone-700 rounded px-2.5 py-1.5 text-stone-200 focus:border-purple-500 focus:outline-none"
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
            className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};
