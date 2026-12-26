import { describe, expect, it } from "vitest";
import type {
  ArmorCustomization,
  CharacterWeaponInstance,
  MagicItem,
} from "../../../../types/cof2";
import {
  formatArmorCustomizationSummary,
  formatMagicItemForPrint,
  formatWeaponElementalSuffix,
  formatWeaponSecondaryNotes,
} from "../equipmentLabels";

function makeWeapon(
  overrides: Partial<CharacterWeaponInstance>,
): CharacterWeaponInstance {
  return {
    id: "w1",
    weaponRefId: "epee-longue",
    name: "Épée longue",
    damage: "1d8",
    range: "",
    category: "contact",
    ...overrides,
  };
}

function makeMagicItem(overrides: Partial<MagicItem>): MagicItem {
  return {
    id: "m1",
    name: "Objet test",
    slot: "none",
    equipped: true,
    identified: true,
    effect: { category: "skill", skillLabel: "Discrétion", skillBonus: 5 },
    ...overrides,
  };
}

describe("equipmentLabels helpers", () => {
  describe("formatWeaponElementalSuffix", () => {
    it("returns empty string for non-magic weapons", () => {
      const weapon = makeWeapon({
        tier: "quality",
        magicProperties: [{ kind: "elemental", element: "Feu", intensity: 1 }],
      });
      expect(formatWeaponElementalSuffix(weapon)).toBe("");
    });

    it("formats single and intense elemental properties", () => {
      expect(
        formatWeaponElementalSuffix(
          makeWeapon({
            tier: "magic",
            magicProperties: [{ kind: "elemental", element: "Feu" }],
          }),
        ),
      ).toBe("+ 1d4° Feu");

      expect(
        formatWeaponElementalSuffix(
          makeWeapon({
            tier: "magic",
            magicProperties: [
              { kind: "elemental", element: "Feu", intensity: 2 },
              { kind: "elemental", element: "Foudre", intensity: 1 },
            ],
          }),
        ),
      ).toBe("+ 2d4° Feu + 1d4° Foudre");
    });
  });

  describe("formatWeaponSecondaryNotes", () => {
    it("returns empty array for non-magic weapons", () => {
      expect(
        formatWeaponSecondaryNotes(
          makeWeapon({
            tier: "standard",
            magicProperties: [{ kind: "keen", intensity: 1 }],
          }),
        ),
      ).toEqual([]);
    });

    it("formats keen, bane, parrying, custom and skips elemental", () => {
      const weapon = makeWeapon({
        tier: "magic",
        magicProperties: [
          { kind: "elemental", element: "Feu", intensity: 1 },
          { kind: "keen", intensity: 2 },
          { kind: "bane", target: "Morts-vivants", intensity: 1 },
          { kind: "parrying", defenseBonus: 1 },
          {
            kind: "custom",
            label: "Lumière",
            description: "Éclaire à 10 m",
            magicLevel: 1,
          },
        ],
      });
      expect(formatWeaponSecondaryNotes(weapon)).toEqual([
        "+2d4° crit.",
        "+1d4° vs Morts-vivants",
        "+1 DEF",
        "Lumière",
      ]);
    });
  });

  describe("formatArmorCustomizationSummary", () => {
    it("returns empty string for null, undefined or standard armor", () => {
      expect(formatArmorCustomizationSummary(null)).toBe("");
      expect(formatArmorCustomizationSummary(undefined)).toBe("");
      expect(
        formatArmorCustomizationSummary({
          tier: "standard",
          magicBonus: 0,
          properties: [],
        }),
      ).toBe("");
    });

    it("formats quality armor", () => {
      const custom: ArmorCustomization = {
        tier: "quality",
        magicBonus: 0,
        properties: [],
      };
      expect(formatArmorCustomizationSummary(custom)).toBe("Qualité");
    });

    it("formats magic bonus and defense properties", () => {
      const custom: ArmorCustomization = {
        tier: "magic",
        magicBonus: 2,
        properties: [{ kind: "mobile" }, { kind: "shadow" }],
      };
      expect(formatArmorCustomizationSummary(custom)).toBe(
        "+2, Mobile (-4 malus), Ombre (+5)",
      );
    });
  });

  describe("formatMagicItemForPrint", () => {
    it("formats wand charges", () => {
      const item = makeMagicItem({
        name: "Baguette de feu",
        effect: {
          category: "wand",
          spellName: "Boule de feu",
          spellRank: 3,
          maxCharges: 10,
          currentCharges: 7,
        },
      });
      expect(formatMagicItemForPrint(item)).toBe(
        "Baguette de feu (Boule de feu (R3), 7/10 ch.)",
      );
    });

    it("formats power abilities with permanent or daily uses", () => {
      const perm = makeMagicItem({
        name: "Amulette",
        effect: {
          category: "power_ability",
          abilityLabel: "Vision nocturne",
          description: "",
          abilityRank: 1,
          permanent: true,
        },
      });
      const daily = makeMagicItem({
        name: "Anneau de saut",
        equipped: false,
        effect: {
          category: "power_ability",
          abilityLabel: "Bond",
          description: "",
          abilityRank: 2,
          permanent: false,
          usesPerDay: 3,
        },
      });
      expect(formatMagicItemForPrint(perm)).toBe(
        "Amulette (Vision nocturne (R1), permanent)",
      );
      expect(formatMagicItemForPrint(daily)).toBe(
        "Anneau de saut (Bond (R2), 3 u/jour) [rangé]",
      );
    });

    it("formats grimoire spells and consumable quantity", () => {
      const grimoire = makeMagicItem({
        name: "Grimoire des arcanes",
        effect: {
          category: "grimoire",
          school: "profane",
          spells: [
            {
              name: "Projectile magique",
              rank: 1,
              usesPerDay: 1,
              remainingUses: 1,
            },
            { name: "Bouclier", rank: 1, usesPerDay: 1, remainingUses: 1 },
          ],
        },
      });
      const potion = makeMagicItem({
        name: "Potion de soins",
        effect: {
          category: "consumable",
          kind: "potion",
          spellRank: 2,
          quantity: 3,
        },
      });
      expect(formatMagicItemForPrint(grimoire)).toBe(
        "Grimoire des arcanes (Projectile magique R1, Bouclier R1)",
      );
      expect(formatMagicItemForPrint(potion)).toBe(
        "Potion de soins (Sort rang 2 ×3)",
      );
    });
  });
});
