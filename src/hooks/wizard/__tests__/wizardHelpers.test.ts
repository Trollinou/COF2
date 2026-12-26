import { describe, expect, it } from "vitest";
import type {
  CharacterSheet,
  PeopleData,
  ProfileData,
} from "../../../types/cof2";
import {
  buildWizardValidationKey,
  filterPeoplesList,
  filterProfilesList,
  peopleHasStatModifier,
} from "../wizardHelpers";

function makeWizardCharacter(): CharacterSheet {
  return {
    id: "char_wiz_1",
    version: "1.0.0",
    updatedAt: "2026-01-01T00:00:00.000Z",
    creationCompleted: false,
    name: "Aeliana",
    playerName: "Etienne",
    sex: "Féminin",
    age: "22 ans",
    startingAgeCategory: "jeune",
    veryYoungBonus: null,
    height: "1m70",
    weight: "60 kg",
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
    coins: { pa: 5, pc: 0, po: 0, pp: 0 },
  };
}

describe("buildWizardValidationKey", () => {
  it("changes when any validated identity field changes on step 6", () => {
    const base = makeWizardCharacter();
    const baseKey = buildWizardValidationKey(base, 6);

    const patches: Array<Partial<CharacterSheet>> = [
      { name: "Lyra" },
      { playerName: "Alice" },
      { sex: "Masculin" },
      { age: "25 ans" },
      { height: "1m75" },
      { weight: "65 kg" },
      { languages: ["Commun", "Elfique"] },
      { secondaryTalents: ["Botanique"] },
    ];

    for (const patch of patches) {
      expect(buildWizardValidationKey({ ...base, ...patch }, 6)).not.toBe(
        baseKey,
      );
    }
  });

  it("changes when step 4 historical choices or level change", () => {
    const base = makeWizardCharacter();
    const baseKey = buildWizardValidationKey(base, 4);

    expect(
      buildWizardValidationKey({ ...base, expertProfession: "Forgeron" }, 4),
    ).not.toBe(baseKey);
    expect(
      buildWizardValidationKey(
        { ...base, expertSpecialTalent: "Artisanat" },
        4,
      ),
    ).not.toBe(baseKey);
    expect(buildWizardValidationKey({ ...base, level: 2 }, 6)).not.toBe(
      buildWizardValidationKey(base, 6),
    );
  });
});

function makePeople(
  id: string,
  name: string,
  overrides: Partial<PeopleData> = {},
): PeopleData {
  return {
    id,
    name,
    source: "base",
    description: `Description de ${name}`,
    reperes: "",
    startingAge: "20",
    lifeExpectancy: "80",
    heightRange: "1m70",
    weightRange: "70kg",
    physicalTraits: "",
    defaultLanguages: "Commun",
    racialPathId: null,
    names: { masculine: [], feminine: [], namingTip: "" },
    ...overrides,
  };
}

function makeProfile(
  id: string,
  name: string,
  overrides: Partial<ProfileData> = {},
): ProfileData {
  return {
    id,
    name,
    source: "base",
    family: "Combattants",
    tagline: `Accroche de ${name}`,
    primaryStats: ["FOR", "CON"],
    description: `Description de ${name}`,
    weaponsAndArmor: "",
    startingEquipment: "",
    paths: [],
    ...overrides,
  };
}

describe("peopleHasStatModifier", () => {
  it("checks fixed stats and statChoices with optional sign mode", () => {
    const elf = makePeople("elfe-sylvain", "Elfe sylvain", {
      stats: { FOR: -1 },
      statChoices: [{ value: 1, options: ["AGI", "PER"] }],
    });

    expect(peopleHasStatModifier(elf, "FOR")).toBe(true);
    expect(peopleHasStatModifier(elf, "FOR", "malus")).toBe(true);
    expect(peopleHasStatModifier(elf, "FOR", "bonus")).toBe(false);

    expect(peopleHasStatModifier(elf, "AGI", "bonus")).toBe(true);
    expect(peopleHasStatModifier(elf, "AGI", "malus")).toBe(false);
    expect(peopleHasStatModifier(elf, "PER", "bonus")).toBe(true);
    expect(peopleHasStatModifier(elf, "INT")).toBe(false);
  });

  it("ignores ANY_LOWEST when matching a specific stat code", () => {
    const human = makePeople("humain", "Humain", {
      statChoices: [{ value: 1, options: ["ANY_LOWEST"] }],
    });

    expect(peopleHasStatModifier(human, "FOR")).toBe(false);
    expect(peopleHasStatModifier(human, "CHA", "bonus")).toBe(false);
  });
});

describe("filterPeoplesList", () => {
  const human = makePeople("humain", "Humain", {
    description: "Peuple adaptable vivant près de la forêt.",
    statChoices: [{ value: 1, options: ["ANY_LOWEST"] }],
  });
  const elf = makePeople("elfe-sylvain", "Elfe sylvain", {
    description: "Gardien agile de la forêt.",
    stats: { FOR: -1 },
    statChoices: [{ value: 1, options: ["AGI", "PER"] }],
  });
  const highElf = makePeople("elfe-haut", "Elfe haut", {
    description: "Érudit noble.",
    stats: { FOR: -1 },
    statChoices: [{ value: 1, options: ["INT", "CHA"] }],
  });
  const dwarf = makePeople("nain", "Nain", {
    description: "Artisan robuste.",
    stats: { AGI: -1 },
    statChoices: [{ value: 1, options: ["CON", "VOL"] }],
  });
  const warforged = makePeople("ame-forgee", "Âme forgée", {
    description: "Créature mécanique.",
    stats: { CON: 1 },
    statChoices: [{ value: -1, options: ["CHA", "INT"] }],
  });
  const peoples = [human, elf, highElf, dwarf, warforged];

  it("filters by signed stat tokens (+FOR, -FOR, unicode −FOR) and +choix", () => {
    expect(filterPeoplesList(peoples, "-FOR").map((p) => p.id)).toEqual([
      "elfe-sylvain",
      "elfe-haut",
    ]);
    expect(filterPeoplesList(peoples, "−FOR").map((p) => p.id)).toEqual([
      "elfe-sylvain",
      "elfe-haut",
    ]);
    expect(filterPeoplesList(peoples, "+CON").map((p) => p.id)).toEqual([
      "nain",
      "ame-forgee",
    ]);
    expect(filterPeoplesList(peoples, "+choix").map((p) => p.id)).toEqual([
      "humain",
    ]);
  });

  it("filters by bare stat code without description false positives while still matching name", () => {
    // "for" matches FOR modifiers (elfe-sylvain, elfe-haut) and name "Âme forgée", NOT "forêt" in Humain description
    expect(filterPeoplesList(peoples, "for").map((p) => p.id)).toEqual([
      "elfe-sylvain",
      "elfe-haut",
      "ame-forgee",
    ]);
    expect(filterPeoplesList(peoples, "AGI PER").map((p) => p.id)).toEqual([
      "elfe-sylvain",
    ]);
  });

  it("combines multi-criteria tokens and chip filters with logical AND", () => {
    expect(filterPeoplesList(peoples, "+AGI -FOR").map((p) => p.id)).toEqual([
      "elfe-sylvain",
    ]);
    expect(filterPeoplesList(peoples, "elfe +INT").map((p) => p.id)).toEqual([
      "elfe-haut",
    ]);
    expect(
      filterPeoplesList(peoples, "elfe", { FOR: "malus", INT: "bonus" }).map(
        (p) => p.id,
      ),
    ).toEqual(["elfe-haut"]);
  });
});

describe("filterProfilesList", () => {
  const warrior = makeProfile("guerrier", "Guerrier", {
    family: "Combattants",
    primaryStats: ["FOR", "CON"],
  });
  const mage = makeProfile("magicien", "Magicien", {
    family: "Mages",
    primaryStats: ["INT", "VOL"],
  });
  const forgesort = makeProfile("forgesort", "Forgesort", {
    family: "Mages",
    primaryStats: ["INT", "CON"],
  });
  const bard = makeProfile("barde", "Barde", {
    family: "Aventuriers",
    primaryStats: ["CHA", "AGI"],
  });
  const profiles = [warrior, mage, forgesort, bard];

  it("filters by family, primaryStats search tokens (+INT, FOR, FOR CON) and name match", () => {
    expect(
      filterProfilesList(profiles, "all", "+INT").map((p) => p.id),
    ).toEqual(["magicien", "forgesort"]);
    // "for" matches primaryStats FOR (guerrier) and name "Forgesort"
    expect(filterProfilesList(profiles, "all", "for").map((p) => p.id)).toEqual(
      ["guerrier", "forgesort"],
    );
    expect(
      filterProfilesList(profiles, "all", "FOR CON").map((p) => p.id),
    ).toEqual(["guerrier"]);
    expect(
      filterProfilesList(profiles, "Mages", "+CON").map((p) => p.id),
    ).toEqual(["forgesort"]);
  });

  it("combines multiple chip stat filters with logical AND and search text", () => {
    expect(
      filterProfilesList(profiles, "all", "", ["INT", "CON"]).map((p) => p.id),
    ).toEqual(["forgesort"]);
    expect(
      filterProfilesList(profiles, "all", "magic", ["INT"]).map((p) => p.id),
    ).toEqual(["magicien"]);
  });
});
