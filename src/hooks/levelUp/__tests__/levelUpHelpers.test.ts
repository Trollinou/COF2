import { describe, expect, it } from "vitest";
import type { CharacterSheet, ProfileData } from "../../../types/cof2";
import { buildLevelUpConfirmPayload } from "../levelUpHelpers";

function makeShaman(): CharacterSheet {
  return {
    id: "char_shaman_1",
    editor: "Le Grimoire d'Osgild",
    version: "1.0.0",
    updatedAt: "2026-12-29T21:00:00.000Z",
    creationCompleted: true,
    name: "Kael",
    playerName: "Etienne",
    sex: "Masculin",
    age: "25 ans",
    height: "1m75",
    weight: "70 kg",
    physicalTraits: "",
    languages: ["Commun"],
    secondaryTalents: [],
    background: "",
    ideal: "",
    flaw: "",
    notes: "",
    peopleId: "humain",
    profileId: "chamane",
    level: 1,
    baseStats: { FOR: 0, AGI: 0, CON: 1, PER: 2, INT: 0, VOL: 2, CHA: 0 },
    racialStatChoices: [],
    racialStatModifiers: {
      FOR: 0,
      AGI: 0,
      CON: 0,
      PER: 0,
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
    selectedPathIds: ["voie-de-l-esprit-animal"],
    acquiredAbilities: [{ pathId: "voie-de-l-esprit-animal", rank: 1 }],
    pathRankChoices: {},
    externalAbilityChoices: {},
    progressionHistory: [],
    currentHp: 9,
    maxHpBonus: 0,
    levelUpHpGains: [],
    currentDr: 4,
    currentPc: 2,
    currentPm: 0,
    weapons: [],
    inventory: [],
    coins: { pa: 10, pc: 0, po: 0, pp: 0 },
  };
}

describe("buildLevelUpConfirmPayload", () => {
  it("stores baseHp (excluding CON) in step.hpGain", () => {
    const character = makeShaman();
    const profile: ProfileData = {
      id: "chamane",
      name: "Chamane",
      source: "compagnon",
      family: "Mystiques",
      tagline: "",
      primaryStats: ["PER", "VOL", "CON"],
      description: "",
      weaponsAndArmor: "",
      startingEquipment: "",
      paths: ["voie-de-l-esprit-animal"],
    };

    const { step } = buildLevelUpConfirmPayload({
      character,
      profile,
      newLevel: 2,
      acquired: [{ pathId: "voie-de-l-esprit-animal", rank: 1 }],
      newlyAcquired: [],
      modalPathIds: ["voie-de-l-esprit-animal"],
      prestigePathId: undefined,
      draftPathRankChoices: {},
      draftExternalChoices: {},
      draftDivineReplacedPathId: null,
      languagesLearned: [],
      talentsLearned: [],
      levelUpHpResult: {
        hpGain: 5,
        baseHp: 4,
        conBonus: 1,
        newHalfHpPending: false,
        details: "4 base (Mystiques) + 1 CON",
      },
    });

    expect(step.hpGain).toBe(4);
  });

  it("includes only new or changed pathRankChoices in step payload", () => {
    const character = makeShaman();
    character.pathRankChoices = {
      "voie-de-l-erudit_1": "histoire-geographie",
      "voie-de-l-homme-d-armes_2": "cuir-renforce",
    };
    const profile: ProfileData = {
      id: "chamane",
      name: "Chamane",
      source: "compagnon",
      family: "Mystiques",
      tagline: "",
      primaryStats: ["PER", "VOL", "CON"],
      description: "",
      weaponsAndArmor: "",
      startingEquipment: "",
      paths: ["voie-de-l-esprit-animal"],
    };

    const { step } = buildLevelUpConfirmPayload({
      character,
      profile,
      newLevel: 2,
      acquired: [{ pathId: "voie-de-l-esprit-animal", rank: 1 }],
      newlyAcquired: [],
      modalPathIds: ["voie-de-l-esprit-animal"],
      prestigePathId: undefined,
      draftPathRankChoices: {
        "voie-de-l-erudit_1": "histoire-geographie",
        "voie-de-l-homme-d-armes_2": "cuir-cloute",
        "voie-de-l-erudit_3": "occultisme-magie",
      },
      draftExternalChoices: {},
      draftDivineReplacedPathId: null,
      languagesLearned: [],
      talentsLearned: [],
      levelUpHpResult: {
        hpGain: 5,
        baseHp: 4,
        conBonus: 1,
        newHalfHpPending: false,
        details: "4 base (Mystiques) + 1 CON",
      },
    });

    expect(step.pathRankChoices).toEqual({
      "voie-de-l-homme-d-armes_2": "cuir-cloute",
      "voie-de-l-erudit_3": "occultisme-magie",
    });
  });
});
