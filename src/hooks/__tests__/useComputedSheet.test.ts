import { describe, expect, it } from 'vitest';
import type { CharacterSheet, ComputedCharacterStats } from '../../types/cof2';
import {
  clearComputedSheetCache,
  getMechanicalFingerprint,
  seedComputedSheetCache,
} from '../useComputedSheet';

function makeBaseCharacter(): CharacterSheet {
  return {
    id: 'char_fp_1',
    version: '1.0.0',
    updatedAt: '2026-01-01T00:00:00.000Z',
    creationCompleted: true,
    name: 'Aeliana',
    playerName: 'Etienne',
    sex: 'F',
    age: '22',
    startingAgeCategory: 'jeune',
    veryYoungBonus: null,
    height: '1m70',
    weight: '60kg',
    physicalTraits: '',
    languages: ['Commun'],
    secondaryTalents: [],
    background: '',
    ideal: '',
    flaw: '',
    notes: '',
    deity: null,
    divineAbilityReplacedPathId: null,
    useHistoricalPaths: false,
    wildElfAlias: false,
    expertProfession: null,
    expertSpecialTalent: null,
    peopleId: 'elfe-sylvain',
    profileId: 'rodeur',
    profileFamily: null,
    isHybrid: false,
    secondaryProfileId: null,
    level: 1,
    baseStats: { FOR: 0, AGI: 2, CON: 1, PER: 2, INT: 0, VOL: 0, CHA: 0 },
    statArrayPreset: 'polyvalent',
    racialStatChoices: [],
    racialStatModifiers: { FOR: 0, AGI: 1, CON: 0, PER: 1, INT: 0, VOL: 0, CHA: 0 },
    manualStatBonuses: { FOR: 0, AGI: 0, CON: 0, PER: 0, INT: 0, VOL: 0, CHA: 0 },
    selectedPathIds: ['voie-de-l-elfe-sylvain'],
    acquiredAbilities: [{ pathId: 'voie-de-l-elfe-sylvain', rank: 1 }],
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
    magicItems: [],
    coins: { pa: 5, pc: 0, po: 0, pp: 0 },
  };
}

describe('useComputedSheet helpers', () => {
  it('ignores narrative and live resource edits in getMechanicalFingerprint', () => {
    const base = makeBaseCharacter();
    const narrativeEdited: CharacterSheet = {
      ...base,
      name: 'Autre nom',
      notes: 'Notes de session',
      updatedAt: '2026-12-13T18:00:00.000Z',
      currentHp: 3,
      currentDr: 1,
      currentPc: 0,
      currentPm: 0,
      coins: { pa: 10, pc: 4, po: 2, pp: 1 },
    };

    expect(getMechanicalFingerprint(narrativeEdited)).toBe(
      getMechanicalFingerprint(base),
    );
  });

  it('detects changes to newly covered mechanical fields', () => {
    const base = makeBaseCharacter();
    const baseFp = getMechanicalFingerprint(base);

    expect(
      getMechanicalFingerprint({
        ...base,
        divineAbilityReplacedPathId: 'voie-de-la-priere',
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        useHistoricalPaths: true,
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        startingAgeCategory: 'mur',
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        wildElfAlias: true,
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        age: '19',
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        veryYoungBonus: 'pc',
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        magicItems: [
          {
            id: 'ring_1',
            name: 'Anneau +1',
            slot: 'ring',
            equipped: true,
            identified: true,
            effect: { category: 'defense', defenseBonus: 1 },
          },
        ],
      }),
    ).not.toBe(baseFp);

    expect(
      getMechanicalFingerprint({
        ...base,
        magicRules: {
          setting: 'high_fantasy',
          shieldOverflowCritRd: false,
          brulepeste: false,
        },
      }),
    ).not.toBe(baseFp);
  });

  it('handles null and partial inputs safely in seedComputedSheetCache', () => {
    expect(() => seedComputedSheetCache(null)).not.toThrow();
    expect(() => seedComputedSheetCache(undefined)).not.toThrow();
    expect(() =>
      seedComputedSheetCache({} as ComputedCharacterStats),
    ).not.toThrow();

    const base = makeBaseCharacter();
    expect(() =>
      seedComputedSheetCache({ record: base } as ComputedCharacterStats),
    ).not.toThrow();
    clearComputedSheetCache();
  });
});
