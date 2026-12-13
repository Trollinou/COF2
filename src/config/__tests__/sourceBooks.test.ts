import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APP_OPTIONS,
  countActiveOptions,
  formatActiveSourcesSummary,
  getExtensionMeta,
  isSourceEnabled,
  parseAppOptions,
} from '../sourceBooks';

describe('sourceBooks config', () => {
  it('defaults to Livre de Base only (all extensions and Atlas rules disabled)', () => {
    expect(DEFAULT_APP_OPTIONS.enabledExtensions).toEqual([]);
    expect(DEFAULT_APP_OPTIONS.atlasRules).toEqual({
      pointBuy: false,
      optionalPaths: false,
      variableStartingAge: false,
      evilDeities: false,
    });
    expect(countActiveOptions(DEFAULT_APP_OPTIONS)).toBe(0);
    expect(formatActiveSourcesSummary(DEFAULT_APP_OPTIONS)).toBe('Livre de Base');
  });

  it('parses valid, invalid, partial, and unknown option payloads safely', () => {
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
          },
        }),
      ),
    ).toEqual({
      enabledExtensions: ['compagnon'],
      atlasRules: {
        pointBuy: true,
        optionalPaths: false,
        variableStartingAge: true,
        evilDeities: false,
      },
    });
  });

  it('checks source activation and metadata correctly', () => {
    expect(isSourceEnabled('base', [])).toBe(true);
    expect(isSourceEnabled('compagnon', [])).toBe(false);
    expect(isSourceEnabled('compagnon', ['compagnon'])).toBe(true);

    expect(getExtensionMeta('base')).toBeUndefined();
    expect(getExtensionMeta('compagnon')?.label).toBe('Compagnon');
  });

  it('formats active sources summary and counts active options', () => {
    const withCompagnon = {
      enabledExtensions: ['compagnon'] as const,
      atlasRules: {
        pointBuy: false,
        optionalPaths: false,
        variableStartingAge: false,
        evilDeities: false,
      },
    };
    expect(
      countActiveOptions({
        enabledExtensions: [...withCompagnon.enabledExtensions],
        atlasRules: withCompagnon.atlasRules,
      }),
    ).toBe(1);
    expect(
      formatActiveSourcesSummary({
        enabledExtensions: [...withCompagnon.enabledExtensions],
        atlasRules: withCompagnon.atlasRules,
      }),
    ).toBe('Base + Compagnon');

    const withAll = {
      enabledExtensions: ['compagnon' as const],
      atlasRules: {
        pointBuy: true,
        optionalPaths: true,
        variableStartingAge: true,
        evilDeities: true,
      },
    };
    expect(countActiveOptions(withAll)).toBe(5);
    expect(formatActiveSourcesSummary(withAll)).toBe(
      'Base + Compagnon + Atlas (4)',
    );
  });
});
