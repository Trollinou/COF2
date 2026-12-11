import { describe, expect, it } from 'vitest';
import {
  formatAgeWithUnit,
  formatHeightWithUnit,
  formatWeightWithUnit,
} from '../measurements';

describe('measurements formatters', () => {
  it('formats age with singular/plural unit without doubling', () => {
    expect(formatAgeWithUnit('')).toBe('');
    expect(formatAgeWithUnit('120')).toBe('120 ans');
    expect(formatAgeWithUnit('1')).toBe('1 an');
    expect(formatAgeWithUnit('120 ans')).toBe('120 ans');
    expect(formatAgeWithUnit(' 25AN ')).toBe('25 ans');
    expect(formatAgeWithUnit('15 à 18 ans')).toBe('15 à 18 ans');
  });

  it('formats weight with kg by default and preserves kg/g units', () => {
    expect(formatWeightWithUnit('')).toBe('');
    expect(formatWeightWithUnit('75')).toBe('75 kg');
    expect(formatWeightWithUnit('75.5')).toBe('75,5 kg');
    expect(formatWeightWithUnit('75,5 kg')).toBe('75,5 kg');
    expect(formatWeightWithUnit('800g')).toBe('800 g');
    expect(formatWeightWithUnit('40 à 80 kg')).toBe('40 à 80 kg');
  });

  it('formats height intelligently with m/cm detection and people-friendly cm handling', () => {
    expect(formatHeightWithUnit('')).toBe('');
    // Small peoples (Fée, Lutin, Gnome)
    expect(formatHeightWithUnit('0,3')).toBe('30 cm');
    expect(formatHeightWithUnit('0.25')).toBe('25 cm');
    expect(formatHeightWithUnit('0,90')).toBe('90 cm');
    expect(formatHeightWithUnit('30')).toBe('30 cm');
    expect(formatHeightWithUnit('90')).toBe('90 cm');
    expect(formatHeightWithUnit('175')).toBe('175 cm');
    expect(formatHeightWithUnit('0m30')).toBe('30 cm');

    // Meter values & compact French notation
    expect(formatHeightWithUnit('1,75')).toBe('1,75 m');
    expect(formatHeightWithUnit('1.75')).toBe('1,75 m');
    expect(formatHeightWithUnit('2')).toBe('2 m');
    expect(formatHeightWithUnit('1m75')).toBe('1,75 m');
    expect(formatHeightWithUnit('1m7')).toBe('1,70 m');

    // Explicit units preserved & idempotent
    expect(formatHeightWithUnit('1,75 m')).toBe('1,75 m');
    expect(formatHeightWithUnit('30 cm')).toBe('30 cm');
    expect(formatHeightWithUnit('1,50 m à 1,90 m')).toBe('1,50 m à 1,90 m');
  });
});
