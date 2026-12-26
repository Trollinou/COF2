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
  WeaponItem,
} from "../../../types/cof2";
import { ARMORS_MAP, WEAPONS_MAP } from "../../../engine/compendium";
import { ArmorShieldSection } from "./combat/ArmorShieldSection";
import { WeaponListSection } from "./combat/WeaponListSection";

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
      <ArmorShieldSection
        character={character}
        stats={stats}
        profile={profile}
        summaryArmor={profileRule.summaryArmor}
        summaryShield={profileRule.summaryShield}
        allowedArmors={allowedArmors}
        allowedShields={allowedShields}
        equippedArmor={equippedArmor}
        equippedShield={equippedShield}
        armorCustom={armorCustom}
        shieldCustom={shieldCustom}
        armorMagicLevel={armorMagicLevel}
        shieldMagicLevel={shieldMagicLevel}
        hasShield={hasShield}
        hasTwoHandedWeapon={hasTwoHandedWeapon}
        editingArmor={editingArmor}
        editingShield={editingShield}
        onToggleEditingArmor={() => setEditingArmor((v) => !v)}
        onToggleEditingShield={() => setEditingShield((v) => !v)}
        onSelectArmor={handleSelectArmor}
        onSelectShield={handleSelectShield}
        onChangeCustom={setArmorCustomForId}
        formatPieceOptionLabel={formatPieceOptionLabel}
      />

      <WeaponListSection
        character={character}
        stats={stats}
        people={people}
        summaryWeapons={profileRule.summaryWeapons}
        allowedWeapons={allowedWeapons}
        onAddWeapon={addWeapon}
        onEditWeapon={setEditingWeaponId}
        onRemoveWeapon={removeWeapon}
      />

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
