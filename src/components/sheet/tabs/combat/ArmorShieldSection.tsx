import type React from "react";
import { Suspense, lazy, useId } from "react";
import { AlertTriangle, SlidersHorizontal } from "lucide-react";
import type {
  ArmorCustomization,
  ArmorItem,
  CharacterSheet,
  ComputedCharacterStats,
  ProfileData,
} from "../../../../types/cof2";
import { formatDefensePropertyBadge } from "../equipmentLabels";

const ArmorCustomizerPanel = lazy(() =>
  import("../ArmorCustomizerPanel").then((m) => ({
    default: m.ArmorCustomizerPanel,
  })),
);

interface ArmorShieldSectionProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  profile?: ProfileData;
  summaryArmor: string;
  summaryShield: string;
  allowedArmors: ArmorItem[];
  allowedShields: ArmorItem[];
  equippedArmor?: ArmorItem;
  equippedShield?: ArmorItem;
  armorCustom: ArmorCustomization | null;
  shieldCustom: ArmorCustomization | null;
  armorMagicLevel: number;
  shieldMagicLevel: number;
  hasShield: boolean;
  hasTwoHandedWeapon: boolean;
  editingArmor: boolean;
  editingShield: boolean;
  onToggleEditingArmor: () => void;
  onToggleEditingShield: () => void;
  onSelectArmor: (nextId: string | undefined) => void;
  onSelectShield: (nextId: string | undefined) => void;
  onChangeCustom: (
    id: string | undefined,
    next: ArmorCustomization | null,
    isShield: boolean,
  ) => void;
  formatPieceOptionLabel: (piece: ArmorItem, includeMaxAgi: boolean) => string;
}

export const ArmorShieldSection: React.FC<ArmorShieldSectionProps> = ({
  character,
  stats,
  profile,
  summaryArmor,
  summaryShield,
  allowedArmors,
  allowedShields,
  equippedArmor,
  equippedShield,
  armorCustom,
  shieldCustom,
  armorMagicLevel,
  shieldMagicLevel,
  hasShield,
  hasTwoHandedWeapon,
  editingArmor,
  editingShield,
  onToggleEditingArmor,
  onToggleEditingShield,
  onSelectArmor,
  onSelectShield,
  onChangeCustom,
  formatPieceOptionLabel,
}) => {
  const idPrefix = useId();

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800 pb-2">
        <h4 className="font-serif font-bold text-amber-200 text-sm">
          Armure et Bouclier équipés
        </h4>
        <span className="text-xs text-stone-400">
          Règles : <strong className="text-amber-300">{summaryArmor}</strong> •{" "}
          <strong className="text-amber-300">{summaryShield}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <div>
          <div className="flex items-center justify-between mb-1">
            {allowedArmors.length === 0 ? (
              <span className="block text-xs text-stone-400">
                Armure portée
              </span>
            ) : (
              <label
                htmlFor={`${idPrefix}-armor`}
                className="block text-xs text-stone-400"
              >
                Armure portée
              </label>
            )}
            {equippedArmor && (
              <button
                type="button"
                onClick={onToggleEditingArmor}
                className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>
                  {editingArmor ? "Masquer options" : "Personnaliser"}
                </span>
              </button>
            )}
          </div>
          {allowedArmors.length === 0 ? (
            <div className="p-2.5 rounded-sm bg-stone-950 border border-stone-800 text-xs text-stone-400 italic">
              Aucune armure permise pour le profil {profile?.name || "choisi"}.
            </div>
          ) : (
            <>
              <select
                id={`${idPrefix}-armor`}
                value={character.equippedArmorId || ""}
                onChange={(e) => onSelectArmor(e.target.value || undefined)}
                className="w-full bg-stone-950 border border-stone-700 rounded-md px-3 py-2 text-sm text-stone-200 focus:border-amber-500 focus:outline-none"
              >
                <option value="">Aucune armure (DEF +0)</option>
                {allowedArmors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {formatPieceOptionLabel(a, true)}
                  </option>
                ))}
              </select>
              {equippedArmor && armorCustom && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {armorCustom.tier === "quality" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-900/50 text-amber-200 border border-amber-700/60 font-medium">
                      Qualité (-1 malus)
                    </span>
                  )}
                  {armorCustom.tier === "magic" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
                      DEF +{equippedArmor.def} + {armorCustom.magicBonus} mag.
                      (NM {armorMagicLevel})
                    </span>
                  )}
                  {armorCustom.properties.map((p, idx) => (
                    <span
                      key={`${p.kind}-${idx}`}
                      className="text-[10px] px-1.5 py-0.5 rounded-sm bg-stone-800 text-purple-200 border border-stone-700"
                    >
                      {formatDefensePropertyBadge(p)}
                    </span>
                  ))}
                </div>
              )}
              {(stats.baseArmorPenalty ?? 0) > 0 && (
                <p className="text-[11px] text-sky-300/90 bg-sky-950/30 border border-sky-800/50 rounded-sm px-2 py-1 mt-1.5">
                  Malus d&apos;armure (tests AGI/CON) :{" "}
                  <strong>-{stats.armorPenalty ?? 0}</strong>
                  {(stats.armorPenalty ?? 0) <
                    (stats.baseArmorPenalty ?? 0) && (
                    <span className="text-emerald-300">
                      {" "}
                      (réduit depuis -{stats.baseArmorPenalty ?? 0})
                    </span>
                  )}
                </p>
              )}
              {equippedArmor?.notes && (
                <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-800/50 rounded-sm px-2 py-1 mt-1.5">
                  {equippedArmor.notes}
                </p>
              )}
              {editingArmor && equippedArmor && (
                <Suspense fallback={null}>
                  <ArmorCustomizerPanel
                    key={equippedArmor.id}
                    kind="armor"
                    baseName={equippedArmor.name}
                    baseArmorId={equippedArmor.id}
                    custom={armorCustom}
                    magicLevel={armorMagicLevel}
                    estimatedPrice={
                      stats.magicSummary?.armorEstimatedPrice ?? null
                    }
                    onChange={(next) =>
                      onChangeCustom(equippedArmor.id, next, false)
                    }
                    onClose={onToggleEditingArmor}
                  />
                </Suspense>
              )}
            </>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            {allowedShields.length === 0 ? (
              <span className="block text-xs text-stone-400">
                Bouclier porté
              </span>
            ) : (
              <label
                htmlFor={`${idPrefix}-shield`}
                className="block text-xs text-stone-400"
              >
                Bouclier porté
              </label>
            )}
            {equippedShield && (
              <button
                type="button"
                onClick={onToggleEditingShield}
                className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>
                  {editingShield ? "Masquer options" : "Personnaliser"}
                </span>
              </button>
            )}
          </div>
          {allowedShields.length === 0 ? (
            <div className="p-2.5 rounded-sm bg-stone-950 border border-stone-800 text-xs text-stone-400 italic">
              Aucun bouclier permis pour le profil {profile?.name || "choisi"}.
            </div>
          ) : (
            <>
              <select
                id={`${idPrefix}-shield`}
                value={character.equippedShieldId || ""}
                onChange={(e) => onSelectShield(e.target.value || undefined)}
                className="w-full bg-stone-950 border border-stone-700 rounded-md px-3 py-2 text-sm text-stone-200 focus:border-amber-500 focus:outline-none"
              >
                <option value="">Aucun bouclier (DEF +0)</option>
                {allowedShields.map((a) => (
                  <option key={a.id} value={a.id}>
                    {formatPieceOptionLabel(a, false)}
                  </option>
                ))}
              </select>
              {equippedShield && shieldCustom && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {shieldCustom.tier === "magic" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
                      DEF +{equippedShield.def} + {shieldCustom.magicBonus} mag.
                      (NM {shieldMagicLevel})
                    </span>
                  )}
                  {shieldCustom.properties.map((p, idx) => (
                    <span
                      key={`${p.kind}-${idx}`}
                      className="text-[10px] px-1.5 py-0.5 rounded-sm bg-stone-800 text-purple-200 border border-stone-700"
                    >
                      {formatDefensePropertyBadge(p)}
                    </span>
                  ))}
                </div>
              )}
              {editingShield && equippedShield && (
                <Suspense fallback={null}>
                  <ArmorCustomizerPanel
                    key={equippedShield.id}
                    kind="shield"
                    baseName={equippedShield.name}
                    baseArmorId={equippedShield.id}
                    custom={shieldCustom}
                    magicLevel={shieldMagicLevel}
                    estimatedPrice={
                      stats.magicSummary?.shieldEstimatedPrice ?? null
                    }
                    onChange={(next) =>
                      onChangeCustom(equippedShield.id, next, true)
                    }
                    onClose={onToggleEditingShield}
                  />
                </Suspense>
              )}
            </>
          )}
        </div>
      </div>

      {hasShield && hasTwoHandedWeapon && (
        <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 flex items-center space-x-2 text-xs text-amber-300">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>Attention combat :</strong> Vous avez équipé un bouclier et
            au moins une arme à deux mains. Le bonus de bouclier ne
            s&apos;applique pas lorsqu&apos;une arme est maniée à deux mains.
          </span>
        </div>
      )}
    </div>
  );
};
