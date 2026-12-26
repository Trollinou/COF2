import type { MagicItemEffect } from "../../../../types/cof2";

export type CategoryKey = MagicItemEffect["category"];

export const CATEGORY_OPTIONS: readonly { id: CategoryKey; label: string }[] = [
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

export function createDefaultEffect(category: CategoryKey): MagicItemEffect {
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
