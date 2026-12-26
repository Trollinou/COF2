import { describe, expect, it } from "vitest";
import {
  DEFAULT_APP_OPTIONS,
  DEFAULT_UNLOCKED_BOOKS,
  countActiveOptions,
  formatActiveSourcesSummary,
  getExtensionBookLabel,
  getExtensionMeta,
  isBookSourceEnabled,
  mergeUnlockedBooks,
  parseAppOptions,
  parseUnlockedBooks,
  sanitizeOptionsForUnlocks,
} from "../sourceBooks";

describe("sourceBooks config", () => {
  it("defaults to Livre de Base only (all Atlas and Compagnon rules disabled)", () => {
    expect(DEFAULT_APP_OPTIONS.baseRules).toEqual({
      shieldOverflowCritRd: false,
      brulepeste: false,
      brulepesteThresholdOverride: null,
    });
    expect(DEFAULT_APP_OPTIONS.atlasRules).toEqual({
      pointBuy: false,
      optionalPaths: false,
      variableStartingAge: false,
      evilDeities: false,
      historicalPaths: false,
      magicSetting: "classic",
    });
    expect(DEFAULT_APP_OPTIONS.compagnonRules).toEqual({
      peoples: false,
      profiles: false,
      prestigePaths: false,
      priestDomains: false,
    });
    expect(countActiveOptions(DEFAULT_APP_OPTIONS)).toBe(0);
    expect(formatActiveSourcesSummary(DEFAULT_APP_OPTIONS)).toBe(
      "Livre de Base",
    );
  });

  it("parses valid, invalid, partial payloads and migrates legacy enabledExtensions safely", () => {
    expect(parseAppOptions(null)).toEqual(DEFAULT_APP_OPTIONS);
    expect(parseAppOptions("not-json")).toEqual(DEFAULT_APP_OPTIONS);
    expect(parseAppOptions("42")).toEqual(DEFAULT_APP_OPTIONS);

    expect(
      parseAppOptions(
        JSON.stringify({
          baseRules: {
            shieldOverflowCritRd: true,
            brulepeste: true,
            brulepesteThresholdOverride: 8,
          },
          enabledExtensions: ["compagnon", "unknown-ext", "compagnon", 123],
          atlasRules: {
            pointBuy: true,
            optionalPaths: "yes",
            variableStartingAge: true,
            historicalPaths: true,
            magicSetting: "high_fantasy",
          },
        }),
      ),
    ).toEqual({
      baseRules: {
        shieldOverflowCritRd: true,
        brulepeste: true,
        brulepesteThresholdOverride: 8,
      },
      atlasRules: {
        pointBuy: true,
        optionalPaths: false,
        variableStartingAge: true,
        evilDeities: false,
        historicalPaths: true,
        magicSetting: "high_fantasy",
      },
      compagnonRules: {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      },
    });

    expect(
      parseAppOptions(
        JSON.stringify({
          enabledExtensions: [],
          atlasRules: { magicSetting: "invalid_value" },
        }),
      ),
    ).toEqual(DEFAULT_APP_OPTIONS);

    expect(
      parseAppOptions(
        JSON.stringify({
          enabledExtensions: ["compagnon"],
          compagnonRules: {
            peoples: true,
            profiles: false,
            prestigePaths: "yes",
            priestDomains: true,
          },
        }),
      ),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: {
        peoples: true,
        profiles: false,
        prestigePaths: false,
        priestDomains: true,
      },
    });
  });

  it("checks source activation and metadata correctly", () => {
    expect(isBookSourceEnabled("base", false)).toBe(true);
    expect(isBookSourceEnabled("compagnon", false)).toBe(false);
    expect(isBookSourceEnabled("compagnon", true)).toBe(true);

    expect(getExtensionMeta("base")).toBeUndefined();
    expect(getExtensionMeta("compagnon")?.label).toBe("Compagnon");
  });

  it("formats active sources summary in Base -> Atlas -> Compagnon order", () => {
    const partial = {
      baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
      atlasRules: {
        pointBuy: true,
        optionalPaths: false,
        variableStartingAge: true,
        evilDeities: false,
        historicalPaths: false,
        magicSetting: "classic" as const,
      },
      compagnonRules: {
        peoples: true,
        profiles: false,
        prestigePaths: false,
        priestDomains: false,
      },
    };
    expect(countActiveOptions(partial)).toBe(3);
    expect(formatActiveSourcesSummary(partial)).toBe(
      "Base + Atlas (2/6) + Compagnon (1/4)",
    );

    const withAllCompagnon = {
      baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      compagnonRules: {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      },
    };
    expect(countActiveOptions(withAllCompagnon)).toBe(4);
    expect(formatActiveSourcesSummary(withAllCompagnon)).toBe(
      "Base + Compagnon",
    );

    const withAll = {
      baseRules: {
        shieldOverflowCritRd: true,
        brulepeste: true,
        brulepesteThresholdOverride: null,
      },
      atlasRules: {
        pointBuy: true,
        optionalPaths: true,
        variableStartingAge: true,
        evilDeities: true,
        historicalPaths: true,
        magicSetting: "high_fantasy" as const,
      },
      compagnonRules: {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      },
    };
    expect(countActiveOptions(withAll)).toBe(12);
    expect(formatActiveSourcesSummary(withAll)).toBe(
      "Base + Atlas + Compagnon",
    );
  });

  it("parses unlocked books safely and enforces unlock gating on options", () => {
    expect(DEFAULT_UNLOCKED_BOOKS).toEqual({ atlas: false, compagnon: false });
    expect(parseUnlockedBooks(null)).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks("not-json")).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks("42")).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: true, compagnon: "yes" })),
    ).toEqual({ atlas: true, compagnon: false });
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: false, compagnon: true })),
    ).toEqual({ atlas: false, compagnon: true });

    const allEnabled = {
      baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
      atlasRules: {
        pointBuy: true,
        optionalPaths: true,
        variableStartingAge: true,
        evilDeities: true,
        historicalPaths: true,
        magicSetting: "low_fantasy" as const,
      },
      compagnonRules: {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      },
    };

    expect(
      sanitizeOptionsForUnlocks(allEnabled, { atlas: false, compagnon: false }),
    ).toEqual(DEFAULT_APP_OPTIONS);
    expect(
      sanitizeOptionsForUnlocks(allEnabled, { atlas: true, compagnon: false }),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: allEnabled.atlasRules,
      compagnonRules: DEFAULT_APP_OPTIONS.compagnonRules,
    });
    expect(
      sanitizeOptionsForUnlocks(allEnabled, { atlas: false, compagnon: true }),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: allEnabled.compagnonRules,
    });

    expect(getExtensionBookLabel("atlas")).toBe("Atlas");
    expect(getExtensionBookLabel("compagnon")).toBe("Compagnon");

    expect(
      mergeUnlockedBooks(
        { atlas: true, compagnon: false },
        { atlas: false, compagnon: false },
      ),
    ).toEqual({ atlas: true, compagnon: false });
    expect(
      mergeUnlockedBooks(
        { atlas: false, compagnon: true },
        { atlas: true, compagnon: false },
      ),
    ).toEqual({ atlas: true, compagnon: true });
    expect(
      mergeUnlockedBooks(
        { atlas: false, compagnon: false },
        { atlas: false, compagnon: false },
      ),
    ).toEqual({ atlas: false, compagnon: false });
  });
});
