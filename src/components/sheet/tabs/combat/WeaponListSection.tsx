import type React from "react";
import {
  AlertTriangle,
  Crosshair,
  Sparkles,
  Swords,
  Trash2,
} from "lucide-react";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  PeopleData,
  StatCode,
  WeaponItem,
} from "../../../../types/cof2";
import { WEAPONS } from "../../../../engine/compendium";
import { ScalingDiceText } from "../../../shared/ScalingDiceText";
import {
  formatWeaponElementalSuffix,
  formatWeaponPropertyBadge,
} from "../equipmentLabels";

interface WeaponListSectionProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  people?: PeopleData;
  summaryWeapons: string;
  allowedWeapons: Array<WeaponItem & { requiresTwoHands: boolean }>;
  onAddWeapon: (weaponId: string) => void;
  onEditWeapon: (weaponInstanceId: string) => void;
  onRemoveWeapon: (weaponInstanceId: string) => void;
}

export const WeaponListSection: React.FC<WeaponListSectionProps> = ({
  character,
  stats,
  people,
  summaryWeapons,
  allowedWeapons,
  onAddWeapon,
  onEditWeapon,
  onRemoveWeapon,
}) => (
  <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <h4 className="font-serif font-bold text-amber-200 text-sm">
          Armes du personnage
        </h4>
        <p className="text-[11px] text-stone-400">
          Maîtrise : {summaryWeapons}
        </p>
      </div>

      <select
        aria-label="Ajouter une arme maîtrisée"
        onChange={(e) => {
          if (e.target.value) {
            onAddWeapon(e.target.value);
            e.target.value = "";
          }
        }}
        className="bg-stone-800 border border-stone-700 text-xs text-stone-200 rounded-sm px-2 py-1.5 focus:outline-none"
        defaultValue=""
      >
        <option value="" disabled>
          + Ajouter une arme maîtrisée...
        </option>
        <optgroup label="Armes de contact autorisées">
          {allowedWeapons
            .filter((w) => w.category === "contact")
            .map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.damage})
                {w.requiresTwoHands &&
                people?.equipmentRules?.twoHandedMinDamageDice
                  ? ` [2 mains ${people.name}]`
                  : ""}
              </option>
            ))}
        </optgroup>
        <optgroup label="Armes à distance autorisées">
          {allowedWeapons
            .filter((w) => w.category === "distance")
            .map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.damage})
                {w.requiresTwoHands &&
                people?.equipmentRules?.twoHandedMinDamageDice
                  ? ` [2 mains ${people.name}]`
                  : ""}
              </option>
            ))}
        </optgroup>
      </select>
    </div>

    {people?.equipmentRules?.summary && (
      <div className="p-2.5 rounded-sm bg-stone-950 border border-amber-900/40 text-[11px] text-stone-300 space-y-1">
        <div className="text-amber-300 font-semibold flex items-center space-x-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          <span>Règles morphologiques ({people.name}) :</span>
        </div>
        <p className="text-stone-400">{people.equipmentRules.summary}</p>
      </div>
    )}

    <div className="space-y-2">
      {character.weapons.length === 0 ? (
        <div className="text-center py-6 text-stone-500 text-sm italic">
          Aucune arme équipée. Ajoutez une arme depuis le menu déroulant
          ci-dessus.
        </div>
      ) : (
        character.weapons.map((w) => {
          const isContact = w.category === "contact";
          const atkInfo = stats.computedWeapons?.find(
            (cw) => cw.weaponId === w.id,
          ) ?? {
            atkBonus: isContact
              ? stats.attacks.contact
              : stats.attacks.distance,
            statUsed: (isContact ? "FOR" : "AGI") as StatCode,
            sourceName: undefined,
            isSubstituted: false,
            dmBonus: "",
            critMin: 20,
            critRange: "20",
            effectiveDamage: w.damage,
            effectiveRange: w.range,
            extraDamageNotes: [] as string[],
            magicLevel: 0,
            estimatedPrice: "",
            qualityLabel: null,
          };
          const baseW = WEAPONS.find((item) => item.id === w.weaponRefId);
          const isRacial2H =
            Boolean(people?.equipmentRules?.twoHandedMinDamageDice) &&
            w.requiresTwoHands &&
            baseW?.hands === 1;
          const isEquipped = w.isEquipped !== false;
          const elemSuffix = formatWeaponElementalSuffix(w);

          return (
            <div
              key={w.id}
              className={`flex items-start justify-between gap-2 p-3 rounded-lg border transition ${
                isEquipped
                  ? "bg-stone-950/70 border-stone-800 hover:border-amber-700/50"
                  : "bg-stone-950/35 border-stone-800/60 opacity-65"
              }`}
            >
              <div className="flex items-start space-x-3 min-w-0">
                <div className="p-2 rounded-sm bg-stone-900 border border-stone-700 text-amber-400 shrink-0">
                  {isContact ? (
                    <Swords className="w-4 h-4" />
                  ) : (
                    <Crosshair className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="font-semibold text-stone-100 text-sm">
                      {w.name}
                    </span>
                    {!isEquipped && (
                      <span className="text-[10px] bg-stone-800 text-stone-400 px-1.5 py-0.5 rounded-sm">
                        Rangée
                      </span>
                    )}
                    {w.tier === "quality" && atkInfo.qualityLabel && (
                      <span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-700/70 px-1.5 py-0.5 rounded-sm">
                        {atkInfo.qualityLabel}
                      </span>
                    )}
                    {w.tier === "magic" && (
                      <span className="text-[10px] bg-purple-950/80 text-purple-200 border border-purple-700/70 px-1.5 py-0.5 rounded-sm font-mono">
                        Magie +{w.magicBonus ?? 0} (NM {atkInfo.magicLevel})
                      </span>
                    )}
                    {isRacial2H ? (
                      <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800/80 px-1.5 py-0.5 rounded-sm font-medium">
                        2 mains ({people?.name})
                      </span>
                    ) : w.requiresTwoHands ? (
                      <span className="text-[10px] bg-stone-800 text-stone-300 border border-stone-700 px-1.5 py-0.5 rounded-sm font-medium">
                        2 mains
                      </span>
                    ) : null}
                    {atkInfo.isSubstituted && atkInfo.sourceName && (
                      <span className="text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-700/70 px-1.5 py-0.5 rounded-sm font-medium">
                        {atkInfo.statUsed} [{atkInfo.sourceName}]
                      </span>
                    )}
                    {atkInfo.critMin < 20 && (
                      <span className="text-[10px] bg-rose-950/80 text-rose-300 border border-rose-700/70 px-1.5 py-0.5 rounded-sm font-mono font-bold">
                        Crit {atkInfo.critRange}
                      </span>
                    )}
                  </div>

                  {w.tier === "magic" &&
                    (w.magicProperties?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(w.magicProperties ?? []).map((p, idx) => (
                          <span
                            key={`${p.kind}-${idx}`}
                            className="text-[10px] px-1.5 py-0.2 rounded-sm bg-purple-950/50 text-purple-200 border border-purple-800/60"
                          >
                            {formatWeaponPropertyBadge(p)}
                          </span>
                        ))}
                      </div>
                    )}

                  <div className="text-xs text-stone-400">
                    Portée : {atkInfo.effectiveRange || w.range || "Contact"}
                    {w.ammo?.kind === "quality" &&
                      " • Munitions qualité (+1 DM)"}
                    {w.ammo?.kind === "magic" &&
                      ` • Munitions +${w.ammo.bonus}`}
                    {baseW?.notes ? (
                      <>
                        {" • "}
                        <ScalingDiceText
                          text={baseW.notes}
                          scalingDie={stats.scalingDie}
                        />
                      </>
                    ) : null}
                  </div>
                  {(atkInfo.extraDamageNotes?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-purple-300">
                      <ScalingDiceText
                        text={atkInfo.extraDamageNotes?.join(" • ") ?? ""}
                        scalingDie={stats.scalingDie}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-start space-x-2 shrink-0">
                <div className="text-right font-mono">
                  <div className="text-xs text-amber-400 font-bold">
                    d20{" "}
                    {atkInfo.atkBonus >= 0
                      ? `+ ${atkInfo.atkBonus}`
                      : `- ${Math.abs(atkInfo.atkBonus)}`}
                  </div>
                  <div className="text-xs text-stone-300">
                    <span className="font-semibold">
                      <ScalingDiceText
                        text={atkInfo.effectiveDamage || w.damage}
                        scalingDie={stats.scalingDie}
                      />
                    </span>{" "}
                    {atkInfo.dmBonus}
                    {elemSuffix && (
                      <span className="ml-1 text-purple-300 font-semibold">
                        <ScalingDiceText
                          text={elemSuffix}
                          scalingDie={stats.scalingDie}
                        />
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onEditWeapon(w.id)}
                  className="text-stone-400 hover:text-purple-300 p-1 rounded-sm"
                  title="Personnaliser cette arme"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveWeapon(w.id)}
                  className="text-stone-500 hover:text-red-400 p-1 rounded-sm"
                  title="Supprimer cette arme"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  </div>
);
