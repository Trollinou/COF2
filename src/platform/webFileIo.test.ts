import { describe, expect, it } from "vitest";
import type { CharacterRecord } from "../bindings";
import {
  MAX_CHARACTER_FILE_BYTES,
  serializeCharacterForExport,
  stripUtf8Bom,
  validateCharacterFileSize,
} from "./webFileIo";

function makeMinimalRecord(): CharacterRecord {
  return {
    id: "test-1",
    version: "0.9.8",
    updatedAt: "2026-12-24T12:00:00Z",
    creationCompleted: true,
    name: "Éléonore",
    playerName: "Test",
    sex: "",
    age: "",
    height: "",
    weight: "",
    physicalTraits: "",
    languages: [],
    secondaryTalents: [],
    background: "",
    ideal: "",
    flaw: "",
    notes: "",
    peopleId: "humain",
    profileId: "guerrier",
    level: 1,
    baseStats: { FOR: 2, AGI: 1, CON: 1, PER: 0, INT: 0, VOL: 0, CHA: 0 },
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
    selectedPathIds: [],
    acquiredAbilities: [],
    pathRankChoices: {},
    externalAbilityChoices: {},
    progressionHistory: [],
    currentHp: 12,
    maxHpBonus: 0,
    levelUpHpGains: [],
    currentDr: 3,
    currentPc: 2,
    currentPm: 0,
    weapons: [],
    inventory: [],
    coins: { pa: 0, pc: 0, po: 0, pp: 0 },
  };
}

describe("webFileIo helpers", () => {
  it("strips UTF-8 BOM only when present", () => {
    expect(stripUtf8Bom('\uFEFF{"ok":true}')).toBe('{"ok":true}');
    expect(stripUtf8Bom('{"ok":true}')).toBe('{"ok":true}');
  });

  it("enforces the 10 MiB character file limit", () => {
    expect(validateCharacterFileSize(MAX_CHARACTER_FILE_BYTES)).toBeNull();
    const err = validateCharacterFileSize(MAX_CHARACTER_FILE_BYTES + 1);
    expect(err).not.toBeNull();
    expect(err?.kind).toBe("FileTooLarge");
  });

  it("serializes character records with 2-space indentation preserving UTF-8", () => {
    const record = makeMinimalRecord();
    const serialized = serializeCharacterForExport(record);
    expect(serialized).toContain('\n  "name": "Éléonore"');
    expect(JSON.parse(serialized)).toEqual(record);
  });
});
