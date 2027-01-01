import { describe, expect, it } from "vitest";
import basePeoplesData from "../../data/base/peoples.json";
import baseProfilesData from "../../data/base/profiles.json";
import bookManifest from "../../data/book-manifest.json";
import compagnonPeoplesData from "../../data/compagnon/peoples.json";
import compagnonProfilesData from "../../data/compagnon/profiles.json";
import couronnePeoplesData from "../../data/couronne/peoples.json";
import { ATLAS_PACK } from "../compendium/packs/atlas";
import { COMPAGNON_PACK } from "../compendium/packs/compagnon";
import { COURONNE_PACK } from "../compendium/packs/couronne";
import {
  ARMORS,
  DEITIES,
  DOMAIN_PATHS,
  HISTORICAL_GEO_PATHS,
  HISTORICAL_PRO_PATHS,
  PATHS,
  PEOPLES,
  PROFILES,
  WEAPONS,
  detectRequiredBooksFromRawJson,
  getAvailableDeities,
  getConflictingPathId,
  getDeityByName,
  getDomainPaths,
  getEffectivePathRank,
  getEffectivePeopleDisplayName,
  getEligibleSecondePeauArmors,
  getPathConflictReason,
  getPathById,
  getProfileById,
  getSpecialistDivineAbilityInfo,
  isGeoPathForbidden,
  isPathInProfilePool,
  mergeCompendiumPack,
  resolveDeityDivineAbility,
} from "../compendium";

mergeCompendiumPack("compagnon", COMPAGNON_PACK);
mergeCompendiumPack("atlas", ATLAS_PACK);
mergeCompendiumPack("couronne", COURONNE_PACK);

describe("compendium mutual path exclusions", () => {
  it("identifies voie-des-soins and voie-de-la-corruption as mutually exclusive", () => {
    expect(getConflictingPathId("voie-des-soins")).toBe(
      "voie-de-la-corruption",
    );
    expect(getConflictingPathId("voie-de-la-corruption")).toBe(
      "voie-des-soins",
    );
    expect(getConflictingPathId("voie-de-la-mort")).toBeNull();
    expect(getConflictingPathId("voie-de-la-foi")).toBeNull();
  });

  it("returns an incompatibility reason only when the conflicting path is active", () => {
    expect(
      getPathConflictReason("voie-de-la-corruption", ["voie-des-soins"]),
    ).toBe("Incompatible avec la Voie des soins");
    expect(
      getPathConflictReason("voie-des-soins", ["voie-de-la-corruption"]),
    ).toBe("Incompatible avec la Voie de la corruption");

    expect(
      getPathConflictReason("voie-de-la-corruption", [
        "voie-de-la-foi",
        "voie-de-la-mort",
      ]),
    ).toBeNull();
    expect(
      getPathConflictReason("voie-de-la-mort", ["voie-des-soins"]),
    ).toBeNull();
  });
});

describe("compendium deities & specialist divine abilities", () => {
  it("contains all 52 deities with resolvable divine abilities", () => {
    expect(DEITIES).toHaveLength(52);
    for (const deity of DEITIES) {
      const resolved = resolveDeityDivineAbility(deity);
      expect(resolved).not.toBeNull();
      expect(resolved?.rank).toBe(deity.divineAbility.rank);
    }
  });

  it("keeps all 32 base deities (including Hellion and Méphistère) in base list and reclassifies them only with Atlas evilDeities", () => {
    const baseOnly = getAvailableDeities({
      isCompagnonPriestDomainsEnabled: false,
      isEvilDeitiesEnabled: false,
    });
    expect(baseOnly.protective).toHaveLength(32);
    expect(baseOnly.protective.map((d) => d.name)).toContain("Hellion");
    expect(baseOnly.protective.map((d) => d.name)).toContain("Méphistère");
    expect(baseOnly.evil).toHaveLength(0);

    const compagnonOnly = getAvailableDeities({
      isCompagnonPriestDomainsEnabled: true,
      isEvilDeitiesEnabled: false,
    });
    expect(compagnonOnly.protective).toHaveLength(32);
    expect(compagnonOnly.protective.map((d) => d.name)).toContain("Hellion");
    expect(compagnonOnly.protective.map((d) => d.name)).toContain("Méphistère");
    expect(compagnonOnly.evil).toHaveLength(0);

    const withCurrentAtlas = getAvailableDeities({
      isCompagnonPriestDomainsEnabled: false,
      isEvilDeitiesEnabled: false,
      currentDeityName: "Khalima",
    });
    expect(withCurrentAtlas.protective).toHaveLength(32);
    expect(withCurrentAtlas.evil.map((d) => d.name)).toEqual(["Khalima"]);

    const allEnabled = getAvailableDeities({
      isCompagnonPriestDomainsEnabled: true,
      isEvilDeitiesEnabled: true,
    });
    expect(allEnabled.protective).toHaveLength(30);
    expect(allEnabled.evil).toHaveLength(22);
    expect(allEnabled.evil.map((d) => d.name)).toContain("Hellion");
    expect(allEnabled.evil.map((d) => d.name)).toContain("Méphistère");
    expect(allEnabled.evil.map((d) => d.name)).toContain("Khalima");
  });

  it("resolves effective replaced rank for specialist priests without domain path", () => {
    const khalima = getDeityByName("Khalima");
    expect(khalima?.sacredWeaponIds).toEqual(["stylet"]);

    const specialistChar = {
      profileId: "pretre",
      deity: "Méphistère",
      divineAbilityReplacedPathId: "voie-de-la-priere",
      selectedPathIds: [
        "voie-de-la-foi",
        "voie-de-la-priere",
        "voie-de-l-humain",
      ],
    };
    const info = getSpecialistDivineAbilityInfo(specialistChar);
    expect(info?.rankData.title).toBe("Discrétion");

    const effective = getEffectivePathRank(
      specialistChar,
      "voie-de-la-priere",
      1,
    );
    expect(effective.isDivineAbility).toBe(true);
    expect(effective.rankData?.title).toBe("Discrétion");
    expect(effective.replacedOriginalTitle).toBe("Bénédiction");

    const nonReplaced = getEffectivePathRank(
      specialistChar,
      "voie-de-la-foi",
      1,
    );
    expect(nonReplaced.isDivineAbility).toBe(false);
  });
});

describe("compendium historical paths (Atlas)", () => {
  it("loads 9 geographical paths and 8 professional paths", () => {
    expect(HISTORICAL_GEO_PATHS).toHaveLength(9);
    expect(HISTORICAL_PRO_PATHS).toHaveLength(8);
  });

  it("forbids Cités and Campagnes for wood elf or half-elf with wood elf path", () => {
    const elf = { peopleId: "elfe-sylvain", selectedPathIds: [] };
    expect(isGeoPathForbidden(elf, "voie-des-cites")).toBe(true);
    expect(isGeoPathForbidden(elf, "voie-des-campagnes")).toBe(true);
    expect(isGeoPathForbidden(elf, "voie-des-forets")).toBe(false);

    const halfElfWithWood = {
      peopleId: "demi-elfe",
      selectedPathIds: ["voie-de-l-elfe-sylvain"],
    };
    expect(isGeoPathForbidden(halfElfWithWood, "voie-des-cites")).toBe(true);
  });

  it("adapts Lumière des étoiles (+5) and Elfe sauvage alias and Seconde peau armors", () => {
    const wildElf = {
      peopleId: "elfe-sylvain",
      profileId: "rodeur",
      useHistoricalPaths: true,
      wildElfAlias: true,
      selectedPathIds: ["voie-de-l-elfe-sylvain", "voie-des-marais"],
    };
    expect(getEffectivePeopleDisplayName(wildElf, null)).toBe("Elfe sauvage");
    const eff = getEffectivePathRank(wildElf, "voie-de-l-elfe-sylvain", 1);
    expect(eff.rankData?.description).toContain("+5");
    expect(eff.rankData?.description).toContain("en marécages");

    const armors = getEligibleSecondePeauArmors("humain");
    expect(armors.some((a) => a.id === "chemise-mailles")).toBe(true);
    expect(armors.some((a) => a.id === "plaque-complete")).toBe(false);
    expect(armors.some((a) => a.id === "cotte-ecorce")).toBe(false);
  });
});

describe("compendium alphabetical ordering", () => {
  it("sorts PEOPLES alphabetically in French regardless of source", () => {
    expect(PEOPLES).toHaveLength(
      basePeoplesData.length +
        compagnonPeoplesData.length +
        couronnePeoplesData.length,
    );
    expect(PEOPLES[0].id).toBe("ame-forgee");

    for (let i = 1; i < PEOPLES.length; i += 1) {
      expect(
        PEOPLES[i - 1].name.localeCompare(PEOPLES[i].name, "fr", {
          sensitivity: "base",
        }),
      ).toBeLessThanOrEqual(0);
    }

    const indexOf = (id: string) => PEOPLES.findIndex((p) => p.id === id);
    expect(indexOf("demi-elfe")).toBeLessThan(indexOf("demi-ogre"));
    expect(indexOf("demi-ogre")).toBeLessThan(indexOf("demi-orc"));
    expect(indexOf("elfe-profondeurs")).toBeLessThan(indexOf("elfe-haut"));
    expect(indexOf("farfadet")).toBeLessThan(indexOf("fee"));
    expect(indexOf("fee")).toBeLessThan(indexOf("felis"));
  });

  it("sorts PROFILES alphabetically in French regardless of source and family", () => {
    expect(PROFILES).toHaveLength(
      baseProfilesData.length + compagnonProfilesData.length,
    );

    for (let i = 1; i < PROFILES.length; i += 1) {
      expect(
        PROFILES[i - 1].name.localeCompare(PROFILES[i].name, "fr", {
          sensitivity: "base",
        }),
      ).toBeLessThanOrEqual(0);
    }

    const indexOf = (id: string) => PROFILES.findIndex((p) => p.id === id);
    expect(indexOf("arquebusier")).toBeLessThan(indexOf("barbare"));
    expect(indexOf("barbare")).toBeLessThan(indexOf("barde"));
    expect(indexOf("barde")).toBeLessThan(indexOf("caravanier"));
    expect(indexOf("caravanier")).toBeLessThan(indexOf("chamane"));
    expect(indexOf("chamane")).toBeLessThan(indexOf("chevalier"));
    expect(indexOf("pretre")).toBeLessThan(indexOf("primaliste"));
  });
});

describe("compendium pool & precomputed optimizations", () => {
  it("includes both core and optional paths in isPathInProfilePool", () => {
    const profileWithOptional = PROFILES.find(
      (p) => (p.optionalPaths?.length ?? 0) > 0,
    );
    expect(profileWithOptional).toBeDefined();
    if (!profileWithOptional) return;

    const corePathId = profileWithOptional.paths[0];
    const optionalPathId = profileWithOptional.optionalPaths?.[0] as string;
    expect(isPathInProfilePool(profileWithOptional, corePathId)).toBe(true);
    expect(isPathInProfilePool(profileWithOptional, optionalPathId)).toBe(true);
    expect(isPathInProfilePool(profileWithOptional, "voie-inexistante")).toBe(
      false,
    );
    expect(isPathInProfilePool(undefined, corePathId)).toBe(false);
    expect(getProfileById(profileWithOptional.id)).toBe(profileWithOptional);
  });

  it("returns precomputed DOMAIN_PATHS from getDomainPaths()", () => {
    expect(getDomainPaths()).toBe(DOMAIN_PATHS);
    expect(DOMAIN_PATHS).toHaveLength(32);
    expect(
      DOMAIN_PATHS.every((p) => p.type === "domain" && Boolean(p.deity)),
    ).toBe(true);
    expect(getPathById("voie-du-mage")?.type).toBe("mage");
    expect(DOMAIN_PATHS.some((p) => p.id === "voie-du-mage")).toBe(false);
  });

  it("produces identical results when precomputedDivineInfo is passed to getEffectivePathRank", () => {
    const specialistChar = {
      profileId: "pretre",
      deity: "Méphistère",
      divineAbilityReplacedPathId: "voie-de-la-priere",
      selectedPathIds: [
        "voie-de-la-foi",
        "voie-de-la-priere",
        "voie-de-l-humain",
      ],
    };
    const info = getSpecialistDivineAbilityInfo(specialistChar);
    expect(
      getEffectivePathRank(specialistChar, "voie-de-la-priere", 1, info),
    ).toEqual(getEffectivePathRank(specialistChar, "voie-de-la-priere", 1));
    expect(
      getEffectivePathRank(specialistChar, "voie-de-la-foi", 1, info),
    ).toEqual(getEffectivePathRank(specialistChar, "voie-de-la-foi", 1));
  });

  it("matches src/data/book-manifest.json across every loaded entity collection", () => {
    const toSortedRecord = <T extends { id: string; source?: string }>(
      items: readonly T[],
    ): Record<string, string> => {
      const entries = items
        .map((item) => [item.id, item.source ?? ""] as const)
        .sort(([a], [b]) => a.localeCompare(b));
      return Object.fromEntries(entries);
    };

    expect(
      basePeoplesData.length +
        compagnonPeoplesData.length +
        couronnePeoplesData.length,
    ).toBe(PEOPLES.length);
    expect(baseProfilesData.length + compagnonProfilesData.length).toBe(
      PROFILES.length,
    );
    const deityAliases: Record<string, string> = {};
    for (const d of DEITIES) {
      const idKey = d.id.toLowerCase();
      if (!(idKey in deityAliases)) deityAliases[idKey] = d.source;
      const nameKey = d.name.toLowerCase();
      if (!(nameKey in deityAliases)) deityAliases[nameKey] = d.source;
      if (d.domainPathId) {
        const dpKey = d.domainPathId.toLowerCase();
        if (!(dpKey in deityAliases)) deityAliases[dpKey] = d.source;
      }
    }

    expect({
      books: ["base", "compagnon", "atlas", "couronne"],
      peoples: toSortedRecord(PEOPLES),
      profiles: toSortedRecord(PROFILES),
      paths: toSortedRecord(PATHS),
      deities: toSortedRecord(DEITIES),
      deityAliases,
      armors: toSortedRecord(ARMORS),
      weapons: toSortedRecord(WEAPONS),
    }).toEqual(bookManifest);
  });

  it("detects required extension books from raw JSON using book-manifest.json", () => {
    expect(detectRequiredBooksFromRawJson("not-json")).toEqual([]);
    expect(detectRequiredBooksFromRawJson("[]")).toEqual([]);
    expect(
      detectRequiredBooksFromRawJson(
        '\uFEFF{"peopleId":"humain","profileId":"guerrier"}',
      ),
    ).toEqual([]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "humain",
          profileId: "pretre",
          deity: "Méphistère",
        }),
      ),
    ).toEqual([]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "humain",
          profileId: "pretre",
          deity: "Maëdra",
        }),
      ),
    ).toEqual(["atlas"]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "ame-forgee",
          profileId: "guerrier",
          magicRules: { setting: "high_fantasy" },
        }),
      ),
    ).toEqual(["atlas", "compagnon"]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "humain",
          profileId: "guerrier",
          progressionHistory: [{ selectedPathIds: ["voie-des-campagnes"] }],
        }),
      ),
    ).toEqual(["atlas"]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "automaton",
          profileId: "guerrier",
        }),
      ),
    ).toEqual(["couronne"]);
    expect(
      detectRequiredBooksFromRawJson(
        JSON.stringify({
          peopleId: "kobold",
          profileId: "roublard",
          selectedPathIds: ["voie-du-kobold-couronne"],
        }),
      ),
    ).toEqual(["compagnon", "couronne"]);
  });
});
