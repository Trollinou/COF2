import type React from "react";
import { Suspense, lazy, useMemo, useState } from "react";
import type {
  ArmorCustomization,
  ArmorItem,
  CharacterSheet,
  CharacterWeaponInstance,
  ComputedCharacterStats,
  PeopleData,
  ProfileData,
  StatCode,
  WeaponItem,
} from "../../../types/cof2";
import { ARMORS_MAP, WEAPONS, WEAPONS_MAP } from "../../../engine/compendium";
import { ScalingDiceText } from "../../shared/ScalingDiceText";
import {
  AlertTriangle,
  Crosshair,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trash2,
} from "lucide-react";
import {
  formatDefensePropertyBadge,
  formatWeaponElementalSuffix,
  formatWeaponPropertyBadge,
} from "./equipmentLabels";

const ArmorCustomizerPanel = lazy(() =>
  import("./ArmorCustomizerPanel").then((m) => ({
    default: m.ArmorCustomizerPanel,
  })),
);
const WeaponEditorModal = lazy(() =>
  import("./WeaponEditorModal").then((m) => ({
    default: m.WeaponEditorModal,
  })),
);

interface CombatTabProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  people?: PeopleData;
  profile?: ProfileData;
  updateCharacter: (partial: Partial<CharacterSheet>) => void;
  addWeapon: (weaponId: string) => void;
  removeWeapon: (instanceId: string) => void;
}

export const CombatTab: React.FC<CombatTabProps> = ({
  character,
  stats,
  people,
  profile,
  updateCharacter,
  addWeapon,
  removeWeapon,
}) => {
  const [editingArmor, setEditingArmor] = useState(false);
  const [editingShield, setEditingShield] = useState(false);
  const [editingWeaponId, setEditingWeaponId] = useState<string | null>(null);

  const equipmentOptions = stats.equipmentOptions;
  const profileRule = profile?.equipmentRules || {
    maxArmorId: "chemise-mailles",
    shieldPermission: "any",
    summaryArmor: "Armure standard",
    summaryShield: "Boucliers autorisés",
    summaryWeapons: "Armes courantes",
  };

  const allowedArmors = useMemo(
    () =>
      (equipmentOptions?.allowedArmorIds ?? [])
        .map((id) => ARMORS_MAP.get(id))
        .filter((a): a is ArmorItem => Boolean(a)),
    [equipmentOptions],
  );
  const equippedArmor = allowedArmors.find(
    (a) => a.id === character.equippedArmorId,
  );
  const allowedShields = useMemo(
    () =>
      (equipmentOptions?.allowedShieldIds ?? [])
        .map((id) => ARMORS_MAP.get(id))
        .filter((s): s is ArmorItem => Boolean(s)),
    [equipmentOptions],
  );
  const equippedShield = allowedShields.find(
    (s) => s.id === character.equippedShieldId,
  );
  const allowedWeapons = useMemo(
    () =>
      (equipmentOptions?.allowedWeapons ?? [])
        .map((opt) => {
          const w = WEAPONS_MAP.get(opt.weaponId);
          return w ? { ...w, requiresTwoHands: opt.requiresTwoHands } : null;
        })
        .filter((w): w is WeaponItem & { requiresTwoHands: boolean } =>
          Boolean(w),
        ),
    [equipmentOptions],
  );

  const hasTwoHandedWeapon = character.weapons.some(
    (w) => w.isEquipped !== false && w.requiresTwoHands,
  );
  const hasShield = Boolean(character.equippedShieldId);

  const editingWeapon = editingWeaponId
    ? (character.weapons.find((w) => w.id === editingWeaponId) ?? null)
    : null;
  const editingWeaponBase = editingWeapon
    ? WEAPONS_MAP.get(editingWeapon.weaponRefId)
    : undefined;
  const editingWeaponInfo = editingWeapon
    ? stats.computedWeapons?.find((cw) => cw.weaponId === editingWeapon.id)
    : undefined;

  const handleSaveWeapon = (updated: CharacterWeaponInstance) => {
    updateCharacter({
      weapons: character.weapons.map((w) =>
        w.id === updated.id ? updated : w,
      ),
    });
  };

  const armorCustomMap = character.armorCustomizations ?? {};
  const armorCustom =
    character.equippedArmorCustom ??
    (character.equippedArmorId
      ? (armorCustomMap[character.equippedArmorId] ?? null)
      : null);
  const shieldCustom =
    character.equippedShieldCustom ??
    (character.equippedShieldId
      ? (armorCustomMap[character.equippedShieldId] ?? null)
      : null);
  const armorMagicLevel = stats.magicSummary?.armorMagicLevel ?? 0;
  const shieldMagicLevel = stats.magicSummary?.shieldMagicLevel ?? 0;

  const setArmorCustomForId = (
    id: string | undefined,
    next: ArmorCustomization | null,
    isShield: boolean,
  ) => {
    const nextMap = { ...(character.armorCustomizations ?? {}) };
    if (id) {
      if (next) {
        nextMap[id] = next;
      } else {
        delete nextMap[id];
      }
    }
    if (isShield) {
      updateCharacter({
        equippedShieldCustom: next,
        armorCustomizations: nextMap,
      });
    } else {
      updateCharacter({
        equippedArmorCustom: next,
        armorCustomizations: nextMap,
      });
    }
  };

  const handleSelectArmor = (nextId: string | undefined) => {
    const prevId = character.equippedArmorId;
    const nextMap = { ...(character.armorCustomizations ?? {}) };
    if (prevId) {
      if (armorCustom) {
        nextMap[prevId] = armorCustom;
      } else {
        delete nextMap[prevId];
      }
    }
    updateCharacter({
      equippedArmorId: nextId,
      equippedArmorCustom: nextId ? (nextMap[nextId] ?? null) : null,
      armorCustomizations: nextMap,
    });
    setEditingArmor(false);
  };

  const handleSelectShield = (nextId: string | undefined) => {
    const prevId = character.equippedShieldId;
    const nextMap = { ...(character.armorCustomizations ?? {}) };
    if (prevId) {
      if (shieldCustom) {
        nextMap[prevId] = shieldCustom;
      } else {
        delete nextMap[prevId];
      }
    }
    updateCharacter({
      equippedShieldId: nextId,
      equippedShieldCustom: nextId ? (nextMap[nextId] ?? null) : null,
      armorCustomizations: nextMap,
    });
    setEditingShield(false);
  };

  const formatPieceOptionLabel = (piece: ArmorItem, includeMaxAgi: boolean) => {
    const saved = armorCustomMap[piece.id];
    const displayName = saved?.customName?.trim() || piece.name;
    let suffix = "";
    if (saved?.tier === "magic") {
      suffix = ` ★ +${saved.magicBonus}`;
    } else if (saved?.tier === "quality") {
      suffix = " ★ Qualité";
    }
    const defPart =
      saved?.tier === "magic" && saved.magicBonus > 0
        ? `DEF +${piece.def} +${saved.magicBonus} mag.`
        : `DEF +${piece.def}`;
    const agiPart = includeMaxAgi ? `, AGI max ${piece.maxAgi ?? "—"}` : "";
    return `${displayName}${suffix} (${defPart}${agiPart})`;
  };

  return (
    <div className="space-y-6">
      {/* Armors selection */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800 pb-2">
          <h4 className="font-serif font-bold text-amber-200 text-sm">
            Armure et Bouclier équipés
          </h4>
          <span className="text-xs text-stone-400">
            Règles :{" "}
            <strong className="text-amber-300">
              {profileRule.summaryArmor}
            </strong>{" "}
            •{" "}
            <strong className="text-amber-300">
              {profileRule.summaryShield}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {/* Armor Selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs text-stone-400">
                Armure portée
              </label>
              {equippedArmor && (
                <button
                  type="button"
                  onClick={() => setEditingArmor((v) => !v)}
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
              <div className="p-2.5 rounded bg-stone-950 border border-stone-800 text-xs text-stone-400 italic">
                Aucune armure permise pour le profil {profile?.name || "choisi"}
                .
              </div>
            ) : (
              <>
                <select
                  value={character.equippedArmorId || ""}
                  onChange={(e) =>
                    handleSelectArmor(e.target.value || undefined)
                  }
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
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/50 text-amber-200 border border-amber-700/60 font-medium">
                        Qualité (-1 malus)
                      </span>
                    )}
                    {armorCustom.tier === "magic" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
                        DEF +{equippedArmor.def} + {armorCustom.magicBonus} mag.
                        (NM {armorMagicLevel})
                      </span>
                    )}
                    {armorCustom.properties.map((p, idx) => (
                      <span
                        key={`${p.kind}-${idx}`}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 text-purple-200 border border-stone-700"
                      >
                        {formatDefensePropertyBadge(p)}
                      </span>
                    ))}
                  </div>
                )}
                {(stats.baseArmorPenalty ?? 0) > 0 && (
                  <p className="text-[11px] text-sky-300/90 bg-sky-950/30 border border-sky-800/50 rounded px-2 py-1 mt-1.5">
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
                  <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-800/50 rounded px-2 py-1 mt-1.5">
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
                        setArmorCustomForId(equippedArmor.id, next, false)
                      }
                      onClose={() => setEditingArmor(false)}
                    />
                  </Suspense>
                )}
              </>
            )}
          </div>

          {/* Shield Selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs text-stone-400">
                Bouclier porté
              </label>
              {equippedShield && (
                <button
                  type="button"
                  onClick={() => setEditingShield((v) => !v)}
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
              <div className="p-2.5 rounded bg-stone-950 border border-stone-800 text-xs text-stone-400 italic">
                Aucun bouclier permis pour le profil {profile?.name || "choisi"}
                .
              </div>
            ) : (
              <>
                <select
                  value={character.equippedShieldId || ""}
                  onChange={(e) =>
                    handleSelectShield(e.target.value || undefined)
                  }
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
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
                        DEF +{equippedShield.def} + {shieldCustom.magicBonus}{" "}
                        mag. (NM {shieldMagicLevel})
                      </span>
                    )}
                    {shieldCustom.properties.map((p, idx) => (
                      <span
                        key={`${p.kind}-${idx}`}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 text-purple-200 border border-stone-700"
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
                        setArmorCustomForId(equippedShield.id, next, true)
                      }
                      onClose={() => setEditingShield(false)}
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
              <strong>Attention combat :</strong> Vous avez équipé un bouclier
              et au moins une arme à deux mains. Le bonus de bouclier ne
              s&apos;applique pas lorsqu&apos;une arme est maniée à deux mains.
            </span>
          </div>
        )}
      </div>

      {/* Weapons list */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-serif font-bold text-amber-200 text-sm">
              Armes du personnage
            </h4>
            <p className="text-[11px] text-stone-400">
              Maîtrise : {profileRule.summaryWeapons}
            </p>
          </div>

          <select
            onChange={(e) => {
              if (e.target.value) {
                addWeapon(e.target.value);
                e.target.value = "";
              }
            }}
            className="bg-stone-800 border border-stone-700 text-xs text-stone-200 rounded px-2 py-1.5 focus:outline-none"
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
          <div className="p-2.5 rounded bg-stone-950 border border-amber-900/40 text-[11px] text-stone-300 space-y-1">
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
                    <div className="p-2 rounded bg-stone-900 border border-stone-700 text-amber-400 shrink-0">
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
                          <span className="text-[10px] bg-stone-800 text-stone-400 px-1.5 py-0.5 rounded">
                            Rangée
                          </span>
                        )}
                        {w.tier === "quality" && atkInfo.qualityLabel && (
                          <span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-700/70 px-1.5 py-0.5 rounded">
                            {atkInfo.qualityLabel}
                          </span>
                        )}
                        {w.tier === "magic" && (
                          <span className="text-[10px] bg-purple-950/80 text-purple-200 border border-purple-700/70 px-1.5 py-0.5 rounded font-mono">
                            Magie +{w.magicBonus ?? 0} (NM {atkInfo.magicLevel})
                          </span>
                        )}
                        {isRacial2H ? (
                          <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800/80 px-1.5 py-0.5 rounded font-medium">
                            2 mains ({people?.name})
                          </span>
                        ) : w.requiresTwoHands ? (
                          <span className="text-[10px] bg-stone-800 text-stone-300 border border-stone-700 px-1.5 py-0.5 rounded font-medium">
                            2 mains
                          </span>
                        ) : null}
                        {atkInfo.isSubstituted && atkInfo.sourceName && (
                          <span className="text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-700/70 px-1.5 py-0.5 rounded font-medium">
                            {atkInfo.statUsed} [{atkInfo.sourceName}]
                          </span>
                        )}
                        {atkInfo.critMin < 20 && (
                          <span className="text-[10px] bg-rose-950/80 text-rose-300 border border-rose-700/70 px-1.5 py-0.5 rounded font-mono font-bold">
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
                                className="text-[10px] px-1.5 py-0.2 rounded bg-purple-950/50 text-purple-200 border border-purple-800/60"
                              >
                                {formatWeaponPropertyBadge(p)}
                              </span>
                            ))}
                          </div>
                        )}

                      <div className="text-xs text-stone-400">
                        Portée :{" "}
                        {atkInfo.effectiveRange || w.range || "Contact"}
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
                      onClick={() => setEditingWeaponId(w.id)}
                      className="text-stone-400 hover:text-purple-300 p-1 rounded"
                      title="Personnaliser cette arme"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeWeapon(w.id)}
                      className="text-stone-500 hover:text-red-400 p-1 rounded"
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

      {editingWeapon && (
        <Suspense fallback={null}>
          <WeaponEditorModal
            weapon={editingWeapon}
            baseWeapon={editingWeaponBase}
            magicLevel={editingWeaponInfo?.magicLevel ?? 0}
            estimatedPrice={editingWeaponInfo?.estimatedPrice ?? ""}
            isRacialTwoHanded={Boolean(
              people?.equipmentRules?.twoHandedMinDamageDice &&
                editingWeaponBase?.hands === 1 &&
                editingWeapon.requiresTwoHands,
            )}
            onSave={handleSaveWeapon}
            onClose={() => setEditingWeaponId(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
