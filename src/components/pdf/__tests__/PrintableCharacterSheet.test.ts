import { describe, expect, it } from "vitest";
import { getPrintableLearnedPaths } from "../PrintableCharacterSheet";

describe("getPrintableLearnedPaths", () => {
  it("excludes the replaced racial path (R1 retained) when voie-du-mage is active", () => {
    const learned = getPrintableLearnedPaths(
      {
        selectedPathIds: [
          "voie-des-runes",
          "voie-de-la-magie-universelle",
          "voie-du-mage",
        ],
        acquiredAbilities: [
          { pathId: "voie-des-runes", rank: 1 },
          { pathId: "voie-de-la-magie-universelle", rank: 1 },
          { pathId: "voie-de-la-magie-universelle", rank: 2 },
          { pathId: "voie-de-l-elfe-haut", rank: 1 },
          { pathId: "voie-du-mage", rank: 1 },
        ],
      },
      "voie-du-mage",
      "voie-de-l-elfe-haut",
    );

    expect(learned.map((p) => p.id)).toEqual([
      "voie-des-runes",
      "voie-de-la-magie-universelle",
    ]);
  });

  it("excludes the replaced racial path when a Priest domain path is active", () => {
    const learned = getPrintableLearnedPaths(
      {
        selectedPathIds: [
          "voie-de-la-foi",
          "voie-de-la-priere",
          "voie-du-domaine-arcanna",
        ],
        acquiredAbilities: [
          { pathId: "voie-de-la-foi", rank: 1 },
          { pathId: "voie-de-la-priere", rank: 1 },
          { pathId: "voie-de-l-humain", rank: 1 },
          { pathId: "voie-du-domaine-arcanna", rank: 1 },
        ],
      },
      "voie-du-domaine-arcanna",
      "voie-de-l-humain",
    );

    expect(learned.map((p) => p.id)).toEqual([
      "voie-de-la-foi",
      "voie-de-la-priere",
    ]);
  });

  it("keeps a replaced racial path on Page 2 if rank 2+ was actually learned", () => {
    const learned = getPrintableLearnedPaths(
      {
        selectedPathIds: [
          "voie-des-runes",
          "voie-de-la-magie-universelle",
          "voie-du-mage",
        ],
        acquiredAbilities: [
          { pathId: "voie-des-runes", rank: 1 },
          { pathId: "voie-de-la-magie-universelle", rank: 1 },
          { pathId: "voie-de-l-elfe-haut", rank: 1 },
          { pathId: "voie-de-l-elfe-haut", rank: 2 },
          { pathId: "voie-du-mage", rank: 1 },
        ],
      },
      "voie-du-mage",
      "voie-de-l-elfe-haut",
    );

    expect(learned.map((p) => p.id)).toEqual([
      "voie-des-runes",
      "voie-de-la-magie-universelle",
      "voie-de-l-elfe-haut",
    ]);
  });

  it("keeps standard behavior when there is no replacement path", () => {
    const learned = getPrintableLearnedPaths(
      {
        selectedPathIds: [
          "voie-des-runes",
          "voie-de-la-magie-universelle",
          "voie-de-l-elfe-haut",
        ],
        acquiredAbilities: [
          { pathId: "voie-des-runes", rank: 1 },
          { pathId: "voie-de-la-magie-universelle", rank: 1 },
          { pathId: "voie-de-l-elfe-haut", rank: 1 },
        ],
      },
      "voie-de-l-elfe-haut",
      undefined,
    );

    expect(learned.map((p) => p.id)).toEqual([
      "voie-des-runes",
      "voie-de-la-magie-universelle",
    ]);
  });
});
