import type { CharacterWeaponInstance, WeaponItem } from "../types/cof2";

function generateWeaponId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `w_${crypto.randomUUID()}`;
  }
  return `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Construit une instance d'arme équipable à partir d'une référence du compendium.
 */
export function createWeaponInstance(
  weapon: WeaponItem,
  requiresTwoHands: boolean,
): CharacterWeaponInstance {
  return {
    id: generateWeaponId(),
    weaponRefId: weapon.id,
    name: weapon.name,
    damage: weapon.damage,
    range: weapon.range,
    category: weapon.category,
    bonusAttack: 0,
    bonusDamage: 0,
    requiresTwoHands,
    isEquipped: true,
    wieldMode: requiresTwoHands ? "two_hands" : "one_hand",
    tier: "standard",
    qualityTarget: "attack",
    magicBonus: 0,
    magicProperties: [],
    ammo: { kind: "standard" },
    identified: true,
  };
}
