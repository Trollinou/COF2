import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APP_OPTIONS,
  DEFAULT_UNLOCKED_BOOKS,
  countActiveOptions,
  formatActiveSourcesSummary,
  getExtensionBookLabel,
  getExtensionMeta,
  isBookSourceEnabled,
  parseAppOptions,
  parseUnlockedBooks,
  sanitizeOptionsForUnlocks,
} from '../sourceBooks';

describe('sourceBooks config', () => {
  it('defaults to Livre de Base only (all Atlas and Compagnon rules disabled)', () => {
    expect(DEFAULT_APP_OPTIONS.atlasRules).toEqual({
      pointBuy: false,
      optionalPaths: false,
      variableStartingAge: false,
      evilDeities: false,
      historicalPaths: false,
    });
    expect(DEFAULT_APP_OPTIONS.compagnonRules).toEqual({
      peoples: false,
      profiles: false,
      prestigePaths: false,
      priestDomains: false,
    });
    expect(countActiveOptions(DEFAULT_APP_OPTIONS)).toBe(0);
    expect(formatActiveSourcesSummary(DEFAULT_APP_OPTIONS)).toBe('Livre de Base');
  });

  it('parses valid, invalid, partial payloads and migrates legacy enabledExtensions safely', () => {
    expect(parseAppOptions(null)).toEqual(DEFAULT_APP_OPTIONS);
    expect(parseAppOptions('not-json')).toEqual(DEFAULT_APP_OPTIONS);
    expect(parseAppOptions('42')).toEqual(DEFAULT_APP_OPTIONS);

    expect(
      parseAppOptions(
        JSON.stringify({
          enabledExtensions: ['compagnon', 'unknown-ext', 'compagnon', 123],
        atlasRules: {
          pointBuy: true,
          optionalPaths: 'yes',
          variableStartingAge: true,
          historicalPaths: true,
        },
        }),
      ),
    ).toEqual({
      atlasRules: {
        pointBuy: true,
        optionalPaths: false,
        variableStartingAge: true,
        evilDeities: false,
        historicalPaths: true,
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
          atlasRules: {},
        }),
      ),
    ).toEqual(DEFAULT_APP_OPTIONS);

    expect(
      parseAppOptions(
        JSON.stringify({
          enabledExtensions: ['compagnon'],
          compagnonRules: {
            peoples: true,
            profiles: false,
            prestigePaths: 'yes',
            priestDomains: true,
          },
        }),
      ),
    ).toEqual({
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: {
        peoples: true,
        profiles: false,
        prestigePaths: false,
        priestDomains: true,
      },
    });
  });

  it('checks source activation and metadata correctly', () => {
    expect(isBookSourceEnabled('base', false)).toBe(true);
    expect(isBookSourceEnabled('compagnon', false)).toBe(false);
    expect(isBookSourceEnabled('compagnon', true)).toBe(true);

    expect(getExtensionMeta('base')).toBeUndefined();
    expect(getExtensionMeta('compagnon')?.label).toBe('Compagnon');
  });

  it('formats active sources summary in Base -> Atlas -> Compagnon order', () => {
    const partial = {
      atlasRules: {
        pointBuy: true,
        optionalPaths: false,
        variableStartingAge: true,
        evilDeities: false,
        historicalPaths: false,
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
      'Base + Atlas (2/5) + Compagnon (1/4)',
    );

    const withAllCompagnon = {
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
      'Base + Compagnon',
    );

    const withAll = {
      atlasRules: {
        pointBuy: true,
        optionalPaths: true,
        variableStartingAge: true,
        evilDeities: true,
        historicalPaths: true,
      },
      compagnonRules: {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      },
    };
    expect(countActiveOptions(withAll)).toBe(9);
    expect(formatActiveSourcesSummary(withAll)).toBe(
      'Base + Atlas + Compagnon',
    );
  });

  it('parses unlocked books safely and enforces unlock gating on options', () => {
    expect(DEFAULT_UNLOCKED_BOOKS).toEqual({ atlas: false, compagnon: false });
    expect(parseUnlockedBooks(null)).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks('not-json')).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(parseUnlockedBooks('42')).toEqual(DEFAULT_UNLOCKED_BOOKS);
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: true, compagnon: 'yes' })),
    ).toEqual({ atlas: true, compagnon: false });
    expect(
      parseUnlockedBooks(JSON.stringify({ atlas: false, compagnon: true })),
    ).toEqual({ atlas: false, compagnon: true });

    const allEnabled = {
      atlasRules: {
        pointBuy: true,
        optionalPaths: true,
        variableStartingAge: true,
        evilDeities: true,
        historicalPaths: true,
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
      atlasRules: allEnabled.atlasRules,
      compagnonRules: DEFAULT_APP_OPTIONS.compagnonRules,
    });
    expect(
      sanitizeOptionsForUnlocks(allEnabled, { atlas: false, compagnon: true }),
    ).toEqual({
      atlasRules: DEFAULT_APP_OPTIONS.atlasRules,
      compagnonRules: allEnabled.compagnonRules,
    });

    expect(getExtensionBookLabel('atlas')).toBe('Atlas');
    expect(getExtensionBookLabel('compagnon')).toBe('Compagnon');
  });
});
