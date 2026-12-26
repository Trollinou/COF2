import type React from "react";
import type {
  ConsumableKind,
  MagicItemEffect,
  MagicResourceTarget,
  StatCode,
} from "../../../../types/cof2";
import { ALL_STAT_CODES, STAT_NAMES } from "../../../../engine/compendium";
import {
  CONSUMABLE_KIND_LABELS,
  MAGIC_RESOURCE_LABELS,
} from "../equipmentLabels";

interface MagicItemEffectEditorProps {
  effect: MagicItemEffect;
  onChange: (next: MagicItemEffect) => void;
}

export const MagicItemEffectEditor: React.FC<MagicItemEffectEditorProps> = ({
  effect,
  onChange,
}) => {
  if (effect.category === "power_stat") {
    return (
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Caractéristique</span>
          <select
            value={effect.stat}
            onChange={(e) =>
              onChange({ ...effect, stat: e.target.value as StatCode })
            }
            className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          >
            {ALL_STAT_CODES.map((code) => (
              <option key={code} value={code}>
                {code} — {STAT_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Bonus (NM = ×3)</span>
          <select
            value={effect.bonus}
            onChange={(e) =>
              onChange({
                ...effect,
                bonus: Number.parseInt(e.target.value, 10) || 1,
              })
            }
            className="w-full bg-stone-900 border border-purple-700 rounded-sm px-2 py-1.5 font-mono text-purple-200"
          >
            {[1, 2, 3].map((b) => (
              <option key={b} value={b}>
                +{b} (NM {b * 3})
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  if (effect.category === "power_resource") {
    return (
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Ressource</span>
          <select
            value={effect.resource}
            onChange={(e) =>
              onChange({
                ...effect,
                resource: e.target.value as MagicResourceTarget,
              })
            }
            className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          >
            {(["hp", "dr", "pc", "pm"] as MagicResourceTarget[]).map((r) => (
              <option key={r} value={r}>
                {MAGIC_RESOURCE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Bonus</span>
          <input
            type="number"
            min={1}
            value={effect.bonus}
            onChange={(e) =>
              onChange({
                ...effect,
                bonus: Number.parseInt(e.target.value, 10) || 1,
              })
            }
            className="w-full bg-stone-900 border border-purple-700 rounded-sm px-2 py-1.5 font-mono text-purple-200"
          />
        </label>
      </div>
    );
  }

  if (effect.category === "scepter") {
    return (
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">ATQ magique +</span>
          <input
            type="number"
            min={0}
            value={effect.magicAttackBonus}
            onChange={(e) =>
              onChange({
                ...effect,
                magicAttackBonus: Number.parseInt(e.target.value, 10) || 0,
              })
            }
            className="w-full bg-stone-900 border border-purple-700 rounded-sm px-2 py-1.5 font-mono text-purple-200"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">DM sorts +</span>
          <input
            type="number"
            min={0}
            value={effect.magicDamageBonus}
            onChange={(e) =>
              onChange({
                ...effect,
                magicDamageBonus: Number.parseInt(e.target.value, 10) || 0,
              })
            }
            className="w-full bg-stone-900 border border-purple-700 rounded-sm px-2 py-1.5 font-mono text-purple-200"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Élément (opt.)</span>
          <input
            type="text"
            placeholder="Tous"
            value={effect.elementRestriction ?? ""}
            onChange={(e) =>
              onChange({
                ...effect,
                elementRestriction: e.target.value || null,
              })
            }
            className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          />
        </label>
      </div>
    );
  }

  if (effect.category === "skill") {
    return (
      <div className="grid grid-cols-3 gap-2">
        <label className="col-span-2 space-y-1">
          <span className="text-[11px] text-stone-400">Type de test</span>
          <input
            type="text"
            value={effect.skillLabel}
            onChange={(e) =>
              onChange({ ...effect, skillLabel: e.target.value })
            }
            placeholder="ex. Discrétion, Détection de danger"
            className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-stone-400">Bonus +</span>
          <input
            type="number"
            min={1}
            value={effect.skillBonus ?? 5}
            onChange={(e) =>
              onChange({
                ...effect,
                skillBonus: Number.parseInt(e.target.value, 10) || 5,
              })
            }
            className="w-full bg-stone-900 border border-purple-700 rounded-sm px-2 py-1.5 font-mono text-purple-200"
          />
        </label>
      </div>
    );
  }

  if (effect.category === "power_ability") {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Capacité reproduite"
            value={effect.abilityLabel}
            onChange={(e) =>
              onChange({ ...effect, abilityLabel: e.target.value })
            }
            className="col-span-2 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          />
          <label className="flex items-center gap-1.5 text-stone-400">
            <span>Rang</span>
            <input
              type="number"
              min={1}
              max={8}
              value={effect.abilityRank}
              onChange={(e) =>
                onChange({
                  ...effect,
                  abilityRank: Number.parseInt(e.target.value, 10) || 1,
                })
              }
              className="w-12 bg-stone-900 border border-purple-700 rounded-sm px-1.5 py-1 text-center font-mono text-purple-200"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(effect.permanent)}
              onChange={(e) =>
                onChange({ ...effect, permanent: e.target.checked })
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
                  onChange({
                    ...effect,
                    usesPerDay: u,
                    remainingUses: u,
                  });
                }}
                className="w-14 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-stone-200"
              />
            </label>
          )}
        </div>
        <textarea
          rows={2}
          placeholder="Effet du pouvoir..."
          value={effect.description}
          onChange={(e) => onChange({ ...effect, description: e.target.value })}
          className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
        />
      </div>
    );
  }

  if (effect.category === "wand") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          placeholder="Sort contenu"
          value={effect.spellName}
          onChange={(e) => onChange({ ...effect, spellName: e.target.value })}
          className="col-span-2 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
        />
        <label className="flex items-center justify-between gap-2 text-stone-300">
          <span>Rang du sort</span>
          <input
            type="number"
            min={1}
            max={5}
            value={effect.spellRank}
            onChange={(e) =>
              onChange({
                ...effect,
                spellRank: Number.parseInt(e.target.value, 10) || 1,
              })
            }
            className="w-14 bg-stone-900 border border-purple-700 rounded-sm px-2 py-1 text-center font-mono text-purple-200"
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
              const c = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
              onChange({
                ...effect,
                maxCharges: c,
                currentCharges: Math.min(effect.currentCharges, c),
              });
            }}
            className="w-16 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-center font-mono text-stone-200"
          />
        </label>
        <input
          type="text"
          placeholder="Mot de commande (optionnel)"
          value={effect.commandWord ?? ""}
          onChange={(e) =>
            onChange({
              ...effect,
              commandWord: e.target.value || null,
            })
          }
          className="col-span-2 bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
        />
      </div>
    );
  }

  if (effect.category === "consumable") {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <select
            value={effect.kind}
            onChange={(e) =>
              onChange({
                ...effect,
                kind: e.target.value as ConsumableKind,
              })
            }
            className="bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
          >
            {(["potion", "scroll", "ammo"] as ConsumableKind[]).map((k) => (
              <option key={k} value={k}>
                {CONSUMABLE_KIND_LABELS[k]}
              </option>
            ))}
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
                onChange({ ...effect, spellRank: r > 0 ? r : null });
              }}
              className="w-12 bg-stone-900 border border-stone-700 rounded-sm px-1 py-1 text-center font-mono text-stone-200"
            />
          </label>
          <label className="flex items-center justify-between gap-1 text-stone-300">
            <span>Qté</span>
            <input
              type="number"
              min={1}
              value={effect.quantity ?? 1}
              onChange={(e) =>
                onChange({
                  ...effect,
                  quantity: Math.max(
                    1,
                    Number.parseInt(e.target.value, 10) || 1,
                  ),
                })
              }
              className="w-12 bg-stone-900 border border-stone-700 rounded-sm px-1 py-1 text-center font-mono text-stone-200"
            />
          </label>
        </div>
        <input
          type="text"
          placeholder="Effet / description"
          value={effect.description ?? ""}
          onChange={(e) => onChange({ ...effect, description: e.target.value })}
          className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1.5 text-stone-200"
        />
      </div>
    );
  }

  return null;
};
