import { afterEach, describe, expect, it, vi } from "vitest";
import type { CharacterRecord, ComputedCharacterSheet } from "../bindings";
import {
  APP_EDITOR,
  MAX_CHARACTER_FILE_BYTES,
  copyTextToClipboardWeb,
  loadCharacterFileWeb,
  pickPortraitImageFileWeb,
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
    expect(serialized).toContain(
      `"id": "test-1",\n  "editor": "${APP_EDITOR}",\n  "version": "${__APP_VERSION__}"`,
    );
    expect(JSON.parse(serialized)).toEqual({
      ...record,
      editor: APP_EDITOR,
      version: __APP_VERSION__,
    });
  });

  it("overrides a third-party editor and outdated version right after id on export", () => {
    const record = {
      ...makeMinimalRecord(),
      editor: "Roll20",
      version: "0.9.16",
    };
    const serialized = serializeCharacterForExport(record);
    expect(serialized).toContain(
      `"id": "test-1",\n  "editor": "${APP_EDITOR}",\n  "version": "${__APP_VERSION__}"`,
    );
    const parsed = JSON.parse(serialized) as CharacterRecord;
    expect(parsed.editor).toBe(APP_EDITOR);
    expect(parsed.version).toBe(__APP_VERSION__);
    expect(Object.keys(parsed).slice(0, 3)).toEqual([
      "id",
      "editor",
      "version",
    ]);
  });

  describe("copyTextToClipboardWeb", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("uses navigator.clipboard.writeText when available", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });

      const result = await copyTextToClipboardWeb('{"id":"test-1"}');
      expect(result).toEqual({ status: "ok", data: null });
      expect(writeText).toHaveBeenCalledWith('{"id":"test-1"}');
    });

    it("returns an Io error when clipboard API fails and no DOM fallback is available", async () => {
      const writeText = vi.fn().mockRejectedValue(new Error("denied"));
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      vi.stubGlobal("document", undefined);

      const result = await copyTextToClipboardWeb('{"id":"test-1"}');
      expect(result).toEqual({
        status: "error",
        error: {
          kind: "Io",
          message: "Impossible de copier dans le presse-papiers.",
        },
      });
    });
  });

  describe("loadCharacterFileWeb & pickPortraitImageFileWeb", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function stubFilePicker(file: File) {
      const listeners = new Map<string, () => void>();
      const fakeInput = {
        type: "",
        accept: "",
        style: { display: "" },
        files: [file],
        addEventListener: (event: string, fn: () => void) => {
          listeners.set(event, fn);
        },
        removeEventListener: vi.fn(),
        remove: vi.fn(),
        click: () => {
          const change = listeners.get("change");
          if (change) change();
        },
      };
      vi.stubGlobal("document", {
        createElement: () => fakeInput,
        body: { appendChild: vi.fn() },
      });
      vi.stubGlobal("window", {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      });
    }

    it("rejects imports marked isFatal without calling computeCharacter", async () => {
      const file = new File(["[]"], "bad.cof2", { type: "application/json" });
      stubFilePicker(file);

      const validateCharacter = vi.fn().mockResolvedValue({
        status: "ok",
        data: {
          isValid: false,
          isFatal: true,
          character: makeMinimalRecord(),
          warnings: [
            "Données invalides : un objet JSON de personnage COF2 est attendu.",
          ],
        },
      });
      const computeCharacter = vi.fn();

      const res = await loadCharacterFileWeb({
        validateCharacter,
        computeCharacter,
      });
      expect(res.status).toBe("error");
      if (res.status === "error") {
        expect(res.error.kind).toBe("InvalidFormat");
      }
      expect(computeCharacter).not.toHaveBeenCalled();
    });

    it("returns sheet and warnings for legitimate non-fatal migrations", async () => {
      const record = makeMinimalRecord();
      const file = new File(
        [JSON.stringify({ peopleId: "humain" })],
        "old.cof2",
        {
          type: "application/json",
        },
      );
      stubFilePicker(file);

      const fakeSheet = { record } as unknown as ComputedCharacterSheet;
      const validateCharacter = vi.fn().mockResolvedValue({
        status: "ok",
        data: {
          isValid: false,
          isFatal: false,
          character: record,
          warnings: ["Statistique FOR réinitialisée."],
        },
      });
      const computeCharacter = vi.fn().mockResolvedValue({
        status: "ok",
        data: fakeSheet,
      });

      const res = await loadCharacterFileWeb({
        validateCharacter,
        computeCharacter,
      });
      expect(res).toEqual({
        status: "ok",
        data: {
          sheet: fakeSheet,
          warnings: ["Statistique FOR réinitialisée."],
        },
      });
    });

    it("rejects portrait source files failing pre-decode header validation", async () => {
      const file = new File([new Uint8Array([1, 2, 3])], "bomb.png", {
        type: "image/png",
      });
      stubFilePicker(file);

      const validateSourceBytes = vi.fn().mockResolvedValue({
        status: "error",
        error: {
          kind: "InvalidFormat",
          message: "Dimensions d'image trop grandes.",
        },
      });

      const res = await pickPortraitImageFileWeb({ validateSourceBytes });
      expect(validateSourceBytes).toHaveBeenCalledTimes(1);
      expect(res).toEqual({
        status: "error",
        error: {
          kind: "InvalidFormat",
          message: "Dimensions d'image trop grandes.",
        },
      });
    });
  });
});
