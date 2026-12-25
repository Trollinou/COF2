import { describe, expect, it } from 'vitest';
import type { ScalingDieInfo } from '../../types/cof2';
import {
  isScalingDieUpgraded,
  resolveScalingDiceExpression,
  tokenizeScalingDice,
} from '../scalingDie';

const d4: ScalingDieInfo = {
  label: 'd4',
  diceCount: 1,
  diceSides: 4,
  baseStep: 0,
  baseLabel: 'd4',
  tierRange: '1-5',
  bonusSteps: 0,
  effectiveStep: 0,
  bonusSources: [],
  nextTierLevel: 6,
  nextTierLabel: 'd6',
};

const d6: ScalingDieInfo = {
  ...d4,
  label: 'd6',
  diceSides: 6,
  baseStep: 1,
  baseLabel: 'd6',
  tierRange: '6-8',
  effectiveStep: 1,
  nextTierLevel: 9,
  nextTierLabel: 'd8',
};

const d8: ScalingDieInfo = {
  ...d4,
  label: 'd8',
  diceSides: 8,
  baseStep: 2,
  baseLabel: 'd8',
  tierRange: '9-11',
  effectiveStep: 2,
  nextTierLevel: 12,
  nextTierLabel: 'd10',
};

const twoD6: ScalingDieInfo = {
  label: '2d6',
  diceCount: 2,
  diceSides: 6,
  baseStep: 4,
  baseLabel: 'd12',
  tierRange: '15+',
  bonusSteps: 1,
  effectiveStep: 5,
  bonusSources: [{ label: "Capacité d'apprentissage", steps: 1 }],
  nextTierLevel: null,
  nextTierLabel: null,
};

describe('scalingDie utils', () => {
  it('detects whether scaling die is upgraded beyond d4', () => {
    expect(isScalingDieUpgraded(undefined)).toBe(false);
    expect(isScalingDieUpgraded(null)).toBe(false);
    expect(isScalingDieUpgraded(d4)).toBe(false);
    expect(isScalingDieUpgraded(d6)).toBe(true);
    expect(isScalingDieUpgraded(twoD6)).toBe(true);
  });

  it('resolves single and multiple dice expressions including 2d6', () => {
    expect(resolveScalingDiceExpression(1, d6)).toBe('1d6');
    expect(resolveScalingDiceExpression(2, d8)).toBe('2d8');
    expect(resolveScalingDiceExpression(4, d8)).toBe('4d8');
    expect(resolveScalingDiceExpression(1, twoD6)).toBe('2d6');
    expect(resolveScalingDiceExpression(2, twoD6)).toBe('4d6');
    expect(resolveScalingDiceExpression(4, twoD6)).toBe('8d6');
  });

  it('uses fast path when die is still d4 or text has no d4°', () => {
    expect(tokenizeScalingDice('Inflige 2d4° DM.', d4)).toEqual([
      { type: 'text', value: 'Inflige 2d4° DM.' },
    ]);
    expect(tokenizeScalingDice('Inflige 2d4° DM.', undefined)).toEqual([
      { type: 'text', value: 'Inflige 2d4° DM.' },
    ]);
    expect(tokenizeScalingDice('Inflige 2d6 DM.', d8)).toEqual([
      { type: 'text', value: 'Inflige 2d6 DM.' },
    ]);
  });

  it('tokenizes multiple dice, brackets, modifiers, and bare d4°', () => {
    expect(
      tokenizeScalingDice(
        'Inflige [2d4° + CHA] DM, puis 1d4°+5 ou d4°.',
        d8,
      ),
    ).toEqual([
      { type: 'text', value: 'Inflige [' },
      { type: 'die', raw: '2d4°', resolved: '2d8' },
      { type: 'text', value: ' + CHA] DM, puis ' },
      { type: 'die', raw: '1d4°', resolved: '1d8' },
      { type: 'text', value: '+5 ou ' },
      { type: 'die', raw: 'd4°', resolved: '1d8' },
      { type: 'text', value: '.' },
    ]);
  });

  it('multiplies counts for Demi-elfe level 15+ (2d6)', () => {
    expect(
      tokenizeScalingDice('Explosion : 4d4° DM, bonus +2d4°.', twoD6),
    ).toEqual([
      { type: 'text', value: 'Explosion : ' },
      { type: 'die', raw: '4d4°', resolved: '8d6' },
      { type: 'text', value: ' DM, bonus +' },
      { type: 'die', raw: '2d4°', resolved: '4d6' },
      { type: 'text', value: '.' },
    ]);
  });
});
