import { describe, expect, it, vi } from "vitest";
import type { CharacterSheet, ComputedCharacterStats } from "../../types/cof2";
import {
  clearComputedSheetCache,
  fetchComputedSheetDeduplicated,
  getMechanicalFingerprint,
  seedComputedSheetCache,
  selectComputedSheetResult,
} from "../useComputedSheet";

function makeBaseCharacter(): CharacterSheet {
  return {
    id: "char_fp_1",
    version: "1.0.0",
    updatedAt: "2026-01-01T00:00:00.000Z",
    creationCompleted: true,
    name: "Aeliana",
    playerName: "Etienne",
    sex: "F",
    age: "22",
    startingAgeCategory: "jeune",
    veryYoungBonus: null,
    height: "1m70",
    weight: "60kg",
    physicalTraits: "",
    languages: ["Commun"],
    secondaryTalents: [],
    background: "",
    ideal: "",
    flaw: "",
    notes: "",
    deity: null,
    divineAbilityReplacedPathId: null,
    useHistoricalPaths: false,
    wildElfAlias: false,
    expertProfession: null,
    expertSpecialTalent: null,
    peopleId: "elfe-sylvain",
    profileId: "rodeur",
    profileFamily: null,
    isHybrid: false,
    secondaryProfileId: null,
    level: 1,
    baseStats: { FOR: 0, AGI: 2, CON: 1, PER: 2, INT: 0, VOL: 0, CHA: 0 },
    statArrayPreset: "polyvalent",
    racialStatChoices: [],
    racialStatModifiers: {
      FOR: 0,
      AGI: 1,
      CON: 0,
      PER: 1,
      INT: 0,
      VOL: 0,
      CHA: 0,
    },
    manualStatBonuses: {
      FOR: 0,
      AGI: 0,
      CON: 0,
      PER: 0,
      INT: 0,
      VOL: 0,
      CHA: 0,
    },
    selectedPathIds: ["voie-de-l-elfe-sylvain"],
    acquiredAbilities: [{ pathId: "voie-de-l-elfe-sylvain", rank: 1 }],
    pathRankChoices: {},
    externalAbilityChoices: {},
    humanDiversity: null,
    progressionHistory: [],
    currentHp: 12,
    maxHpBonus: 0,
    levelUpHpGains: [],
    currentDr: 3,
    currentPc: 2,
    currentPm: 0,
    equippedArmorId: null,
    equippedShieldId: null,
    weapons: [],
    inventory: [],
    magicItems: [],
    coins: { pa: 5, pc: 0, po: 0, pp: 0 },
  };
}

describe("useComputedSheet helpers", () => {
  it("ignores narrative and live resource edits in getMechanicalFingerprint", () => {
    const base = makeBaseCharacter();
    const narrativeEdited: CharacterSheet = {
      ...base,
      name: "Autre nom",
      notes: "Notes de session",
      updatedAt: "2026-12-13T18:00:00.000Z",
      currentHp: 3,
      currentDr: 1,
      currentPc: 0,
      currentPm: 0,
      coins: { pa: 10, pc: 4, po: 2, pp: 1 },
    };

    expect(getMechanicalFingerprint(narrativeEdited)).toBe(
      getMechanicalFingerprint(base),
    );
  });

  it("detects changes to newly covered mechanical fields", () => {
    const base = makeBaseCharacter();
    const baseFp = getMechanicalFingerprint(base);

    expect(
      getMechanicalFingerprint({
        ...base,
        divineAbilityReplacedPathId: "voie-de-la-priere",
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        useHistoricalPaths: true,
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        startingAgeCategory: "mur",
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        wildElfAlias: true,
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        age: "19",
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        veryYoungBonus: "pc",
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        magicItems: [
          {
            id: "ring_1",
            name: "Anneau +1",
            slot: "ring",
            equipped: true,
            identified: true,
            effect: { category: "defense", defenseBonus: 1 },
          },
        ],
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        magicRules: {
          setting: "high_fantasy",
          shieldOverflowCritRd: false,
          brulepeste: false,
        },
      }),
    ).not.toBe(baseFp);
  });

  it("handles null and partial inputs safely in seedComputedSheetCache", () => {
    expect(() => seedComputedSheetCache(null)).not.toThrow();
    expect(() => seedComputedSheetCache(undefined)).not.toThrow();
    expect(() =>
      seedComputedSheetCache({} as ComputedCharacterStats),
    ).not.toThrow();

    const base = makeBaseCharacter();
    expect(() =>
      seedComputedSheetCache({ record: base } as ComputedCharacterStats),
    ).not.toThrow();
    clearComputedSheetCache();
  });

  it("detects isolated changes in progressionHistory", () => {
    const base = makeBaseCharacter();
    const withHistory: CharacterSheet = {
      ...base,
      progressionHistory: [
        {
          level: 2,
          hpGain: 8,
          selectedPathIds: ["voie-du-baroudeur"],
          abilitiesLearned: [{ pathId: "voie-du-baroudeur", rank: 1 }],
          pathRankChoices: {},
          externalAbilityChoices: {},
          manualStatBonuses: {},
          timestamp: "2026-01-02T00:00:00.000Z",
        },
      ],
    };

    expect(getMechanicalFingerprint(withHistory)).not.toBe(
      getMechanicalFingerprint(base),
    );
  });

  it("includes unknown future fields by default and excludes non-mechanical fields", () => {
    const base = makeBaseCharacter();
    const baseFp = getMechanicalFingerprint(base);

    const nonMechanicalEdited: CharacterSheet = {
      ...base,
      version: "9.9.9",
      updatedAt: "2099-01-01T00:00:00.000Z",
      creationCompleted: false,
      name: "Héros renommé",
      playerName: "Autre joueur",
      sex: "M",
      height: "1m90",
      weight: "90kg",
      physicalTraits: "Cicatrice",
      background: "Long historique",
      ideal: "Justice",
      flaw: "Orgueil",
      notes: "Note privée",
      currentHp: 1,
      currentDr: 0,
      currentPc: 0,
      currentPm: 0,
      inventory: [{ id: "inv_1", name: "Torche", quantity: 2 }],
      coins: { pa: 100, pc: 50, po: 20, pp: 5 },
    };
    expect(getMechanicalFingerprint(nonMechanicalEdited)).toBe(baseFp);

    const withFutureField = {
      ...base,
      futureMechanicalTrait: "alpha",
    } as CharacterSheet;
    expect(getMechanicalFingerprint(withFutureField)).not.toBe(baseFp);

    const optionalOmitted = { ...base };
    delete optionalOmitted.deity;
    delete optionalOmitted.magicItems;
    delete optionalOmitted.useHistoricalPaths;
    expect(getMechanicalFingerprint(optionalOmitted)).toBe(baseFp);
  });

  it("rejects stale rustStats when mechanicalKey does not match even with same id", () => {
    const base = makeBaseCharacter();
    const staleSheet = {
      record: { ...base, weapons: [] },
      maxHp: 12,
    } as unknown as ComputedCharacterStats;
    const oldKey = getMechanicalFingerprint(base);
    const updated: CharacterSheet = {
      ...base,
      level: 2,
      name: "Aeliana la Brave",
    };
    const newKey = getMechanicalFingerprint(updated);

    expect(
      selectComputedSheetResult({
        character: updated,
        mechanicalKey: newKey,
        cachedHit: null,
        rustStats: { key: oldKey, data: staleSheet },
      }),
    ).toBeNull();

    const freshSheet = {
      record: {
        ...updated,
        weapons: [
          {
            id: "w1",
            weaponRefId: "dague",
            name: "Dague",
            damage: "1d4",
            range: "Contact",
            category: "contact",
          },
        ],
      },
      maxHp: 18,
    } as unknown as ComputedCharacterStats;

    const selected = selectComputedSheetResult({
      character: updated,
      mechanicalKey: newKey,
      cachedHit: null,
      rustStats: { key: newKey, data: freshSheet },
    });

    expect(selected).not.toBeNull();
    expect(selected?.maxHp).toBe(18);
    expect(selected?.record.name).toBe("Aeliana la Brave");
    expect(selected?.record.weapons).toHaveLength(1);
  });

  it("keeps previous rustStats for the same character when keepPreviousData is true", () => {
    const base = makeBaseCharacter();
    const prevSheet = {
      record: { ...base, weapons: [] },
      maxHp: 12,
    } as unknown as ComputedCharacterStats;
    const oldKey = getMechanicalFingerprint(base);

    const withNewLang: CharacterSheet = {
      ...base,
      languages: ["Commun", "Elfique"],
    };
    const newKey = getMechanicalFingerprint(withNewLang);
    expect(newKey).not.toBe(oldKey);

    const kept = selectComputedSheetResult({
      character: withNewLang,
      mechanicalKey: newKey,
      cachedHit: null,
      rustStats: { key: oldKey, data: prevSheet },
      keepPreviousData: true,
    });
    expect(kept).not.toBeNull();
    expect(kept?.maxHp).toBe(12);
    expect(kept?.record.languages).toEqual(["Commun", "Elfique"]);

    const otherChar: CharacterSheet = {
      ...withNewLang,
      id: "char_other_2",
    };
    expect(
      selectComputedSheetResult({
        character: otherChar,
        mechanicalKey: getMechanicalFingerprint(otherChar),
        cachedHit: null,
        rustStats: { key: oldKey, data: prevSheet },
        keepPreviousData: true,
      }),
    ).toBeNull();
  });

  it("deduplicates in-flight computations and cleans up on rejection", async () => {
    clearComputedSheetCache();
    const base = makeBaseCharacter();
    const key = getMechanicalFingerprint(base);
    const resolvedSheet = {
      record: base,
      maxHp: 12,
    } as unknown as ComputedCharacterStats;

    let resolveDeferred!: (value: ComputedCharacterStats) => void;
    const deferred = new Promise<ComputedCharacterStats>((resolve) => {
      resolveDeferred = resolve;
    });
    const fetcher = vi.fn(() => deferred);

    const p1 = fetchComputedSheetDeduplicated(key, base, fetcher);
    const p2 = fetchComputedSheetDeduplicated(key, base, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);

    resolveDeferred(resolvedSheet);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(resolvedSheet);
    expect(r2).toBe(resolvedSheet);

    const r3 = await fetchComputedSheetDeduplicated(key, base, fetcher);
    expect(r3).toBe(resolvedSheet);
    expect(fetcher).toHaveBeenCalledTimes(1);

    clearComputedSheetCache();
    const failingKey = `${key}_fail`;
    const failOnce = vi
      .fn<(c: CharacterSheet) => Promise<ComputedCharacterStats>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(resolvedSheet);

    await expect(
      fetchComputedSheetDeduplicated(failingKey, base, failOnce),
    ).rejects.toThrow("boom");
    const recovered = await fetchComputedSheetDeduplicated(
      failingKey,
      base,
      failOnce,
    );
    expect(recovered).toBe(resolvedSheet);
    expect(failOnce).toHaveBeenCalledTimes(2);
    clearComputedSheetCache();
  });

  it("canonicalizes nested object key order and ignores undefined nested keys", () => {
    const base = makeBaseCharacter();
    const variantA: CharacterSheet = {
      ...base,
      baseStats: { FOR: 0, AGI: 2, CON: 1, PER: 2, INT: 0, VOL: 0, CHA: 0 },
      pathRankChoices: {
        "voie-b:1": "alpha",
        "voie-a:2": "option-2",
        "voie-a:1": "option-1",
      },
      magicRules: {
        setting: "high_fantasy",
        shieldOverflowCritRd: false,
        brulepeste: false,
      },
      armorCustomizations: {
        "cuir-simple": {
          defBonus: 1,
          quality: "maitre",
          notes: undefined,
        } as unknown as NonNullable<
          CharacterSheet["armorCustomizations"]
        >[string],
      },
      weapons: [
        {
          id: "w1",
          weaponRefId: "dague",
          name: "Dague",
          damage: "1d4",
          range: "Contact",
          category: "contact",
        },
      ],
    };

    const variantB: CharacterSheet = {
      ...base,
      baseStats: { CHA: 0, VOL: 0, INT: 0, PER: 2, CON: 1, AGI: 2, FOR: 0 },
      pathRankChoices: {
        "voie-a:1": "option-1",
        "voie-a:2": "option-2",
        "voie-b:1": "alpha",
      },
      magicRules: {
        brulepeste: false,
        shieldOverflowCritRd: false,
        setting: "high_fantasy",
      },
      armorCustomizations: {
        "cuir-simple": {
          quality: "maitre",
          defBonus: 1,
        } as unknown as NonNullable<
          CharacterSheet["armorCustomizations"]
        >[string],
      },
      weapons: [
        {
          category: "contact",
          range: "Contact",
          damage: "1d4",
          name: "Dague",
          weaponRefId: "dague",
          id: "w1",
        },
      ],
    };

    expect(getMechanicalFingerprint(variantA)).toBe(
      getMechanicalFingerprint(variantB),
    );
  });
});
