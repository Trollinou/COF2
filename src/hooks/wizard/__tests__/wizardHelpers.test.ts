import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../../../types/cof2';
import { buildWizardValidationKey } from '../wizardHelpers';

function makeWizardCharacter(): CharacterSheet {
  return {
    id: 'char_wiz_1',
    version: '1.0.0',
    updatedAt: '2026-01-01T00:00:00.000Z',
    creationCompleted: false,
    name: 'Aeliana',
    playerName: 'Etienne',
    sex: 'Féminin',
    age: '22 ans',
    startingAgeCategory: 'jeune',
    veryYoungBonus: null,
    height: '1m70',
    weight: '60 kg',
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
    coins: { pa: 5, pc: 0, po: 0 },
  };
}

describe('buildWizardValidationKey', () => {
  it('changes when any validated identity field changes on step 6', () => {
    const base = makeWizardCharacter();
    const baseKey = buildWizardValidationKey(base, 6);

    const patches: Array<Partial<CharacterSheet>> = [
      { name: 'Lyra' },
      { playerName: 'Alice' },
      { sex: 'Masculin' },
      { age: '25 ans' },
      { height: '1m75' },
      { weight: '65 kg' },
      { languages: ['Commun', 'Elfique'] },
      { secondaryTalents: ['Botanique'] },
    ];

    for (const patch of patches) {
      expect(buildWizardValidationKey({ ...base, ...patch }, 6)).not.toBe(
        baseKey,
      );
    }
  });

  it('changes when step 4 historical choices or level change', () => {
    const base = makeWizardCharacter();
    const baseKey = buildWizardValidationKey(base, 4);

    expect(
      buildWizardValidationKey({ ...base, expertProfession: 'Forgeron' }, 4),
    ).not.toBe(baseKey);
    expect(
      buildWizardValidationKey({ ...base, expertSpecialTalent: 'Artisanat' }, 4),
    ).not.toBe(baseKey);
    expect(buildWizardValidationKey({ ...base, level: 2 }, 6)).not.toBe(
      buildWizardValidationKey(base, 6),
    );
  });
});
