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
    expect(DEFAULT_APP_OPTIONS.couronneRules).toEqual({
      peoples: false,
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
      couronneRules: {
        peoples: false,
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
      couronneRules: {
        peoples: false,
      },
    });
  });

  it("checks source activation and metadata correctly", () => {
    expect(isBookSourceEnabled("base", {})).toBe(true);
    expect(isBookSourceEnabled("compagnon", { compagnon: false })).toBe(false);
    expect(isBookSourceEnabled("compagnon", { compagnon: true })).toBe(true);
    expect(isBookSourceEnabled("couronne", { compagnon: true })).toBe(false);
    expect(
      isBookSourceEnabled("couronne", { compagnon: true, couronne: true }),
    ).toBe(true);

    expect(getExtensionMeta("base")).toBeUndefined();
    expect(getExtensionMeta("compagnon")?.label).toBe("Compagnon");
    expect(getExtensionMeta("couronne")?.label).toBe("Couronne");
  });

  it("formats active sources summary in Base -> Atlas -> Compagnon -> Couronne order", () => {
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
      couronneRules: {
        peoples: false,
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
      couronneRules: {
        peoples: false,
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
      couronneRules: {
        peoples: true,
      },
    };
    expect(countActiveOptions(withAll)).toBe(13);
    expect(formatActiveSourcesSummary(withAll)).toBe(
      "Base + Atlas + Compagnon + Couronne",
    );
  });

  it("parses unlocked books safely and enforces unlock gating on options", () => {
    expect(DEFAULT_UNLOCKED_BOOKS).toEqual({
      atlas: false,
      compagnon: false,
      couronne: false,
    });
    expect(parseUnlockedBooks(null)).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks("not-json")).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks("42")).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: true, compagnon: "yes" })),
    ).toEqual({ atlas: true, compagnon: false, couronne: false });
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: false, compagnon: true })),
    ).toEqual({ atlas: false, compagnon: true, couronne: false });
    expect(parseUnlockedBooks(JSON.stringify({ couronne: true }))).toEqual({
      atlas: false,
      compagnon: false,
      couronne: true,
    });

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
      couronneRules: {
        peoples: true,
      },
    };

    expect(
      sanitizeOptionsForUnlocks(allEnabled, {
        atlas: false,
        compagnon: false,
        couronne: false,
      }),
    ).toEqual(DEFAULT_APP_OPTIONS);
    expect(
      sanitizeOptionsForUnlocks(allEnabled, {
        atlas: true,
        compagnon: false,
        couronne: false,
      }),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: allEnabled.atlasRules,
      compagnonRules: DEFAULT_APP_OPTIONS.compagnonRules,
      couronneRules: DEFAULT_APP_OPTIONS.couronneRules,
    });
    expect(
      sanitizeOptionsForUnlocks(allEnabled, {
        atlas: false,
        compagnon: true,
        couronne: false,
      }),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: allEnabled.compagnonRules,
      couronneRules: DEFAULT_APP_OPTIONS.couronneRules,
    });
    expect(
      sanitizeOptionsForUnlocks(allEnabled, {
        atlas: false,
        compagnon: false,
        couronne: true,
      }),
    ).toEqual({
      baseRules: DEFAULT_APP_OPTIONS.baseRules,
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: DEFAULT_APP_OPTIONS.compagnonRules,
      couronneRules: allEnabled.couronneRules,
    });

    expect(getExtensionBookLabel("atlas")).toBe("Atlas");
    expect(getExtensionBookLabel("compagnon")).toBe("Compagnon");
    expect(getExtensionBookLabel("couronne")).toBe("Couronne");

    expect(
      mergeUnlockedBooks(
        { atlas: true, compagnon: false, couronne: false },
        { atlas: false, compagnon: false, couronne: false },
      ),
    ).toEqual({ atlas: true, compagnon: false, couronne: false });
    expect(
      mergeUnlockedBooks(
        { atlas: false, compagnon: true, couronne: false },
        { atlas: true, compagnon: false, couronne: true },
      ),
    ).toEqual({ atlas: true, compagnon: true, couronne: true });
    expect(
      mergeUnlockedBooks(
        { atlas: false, compagnon: false, couronne: false },
        { atlas: false, compagnon: false, couronne: false },
      ),
    ).toEqual({ atlas: false, compagnon: false, couronne: false });
  });
});
