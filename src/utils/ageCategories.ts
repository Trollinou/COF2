import type {
  PeopleData,
  StartingAgeCategory,
  StatCode,
  VeryYoungBonus,
} from '../types/cof2';

export interface AgeBounds {
  min: number;
  max: number;
}

export interface AgeCategoryBracket {
  id: StartingAgeCategory;
  label: string;
  minAge: number;
  maxAge: number;
  ageRangeLabel: string;
  suggestedAge: string;
  effectsSummary: string;
  statModifiers: Partial<Record<StatCode, number>>;
  bonusPoints: number;
  maxRank: number;
}

export interface AllowedAgeRange {
  min: number;
  max: number;
  label: string;
  suggestedAge: string;
}

export interface AgeValidationResult {
  valid: boolean;
  error?: string;
  min: number;
  max: number;
  rangeLabel: string;
  suggestedAge: string;
}

export function parseAgeBounds(raw: string): AgeBounds | null {
  const matches = raw.match(/\d+/g);
  if (!matches || matches.length === 0) return null;
  const first = Number.parseInt(matches[0], 10);
  if (Number.isNaN(first)) return null;
  const second =
    matches.length >= 2 ? Number.parseInt(matches[1], 10) : first;
  if (Number.isNaN(second)) return { min: first, max: first };
  return {
    min: Math.min(first, second),
    max: Math.max(first, second),
  };
}

export function parseCharacterAge(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const numericPart = lower.endsWith('ans')
    ? lower.slice(0, -3).trim()
    : lower.endsWith('an')
      ? lower.slice(0, -2).trim()
      : lower;
  if (!numericPart || !/^\d+$/.test(numericPart)) {
    return null;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function formatAgeRange(min: number, max: number): string {
  return min === max ? `${min} ans` : `${min} à ${max} ans`;
}

export function computePeopleAgeBrackets(
  people: Pick<PeopleData, 'startingAge' | 'lifeExpectancy'>,
): AgeCategoryBracket[] {
  const start = parseAgeBounds(people.startingAge) ?? { min: 18, max: 18 };
  const life = parseAgeBounds(people.lifeExpectancy) ?? { min: 100, max: 100 };

  const startRef = start.min > 0 ? start.min : start.max;
  const lifeMax = Math.max(life.max, startRef + 2);
  const oneThird = Math.max(startRef, Math.floor(lifeMax / 3));
  const twoThirds = Math.max(oneThird + 1, Math.floor((lifeMax * 2) / 3));

  const tjMin = start.min === 0 ? 0 : 1;
  const tjMax = Math.max(tjMin, startRef - 1);
  const tjSuggested = Math.max(
    tjMin,
    tjMax - Math.round(tjMax * 0.15),
  );

  const jeMin = startRef;
  const jeMax = oneThird;

  const murMin = oneThird + 1;
  const murMax = twoThirds;
  const murSuggested = Math.floor((murMin + murMax) / 2);

  const venMin = twoThirds + 1;
  const venMax = lifeMax;
  const venSuggested = Math.min(
    venMax,
    venMin + Math.max(1, Math.floor((venMax - venMin) / 4)),
  );

  return [
    {
      id: 'tres_jeune',
      label: 'Très jeune',
      minAge: tjMin,
      maxAge: tjMax,
      ageRangeLabel: formatAgeRange(tjMin, tjMax),
      suggestedAge: `${tjSuggested} ans`,
      effectsSummary: '-1 INT, +1 PC ou +1 DR',
      statModifiers: { INT: -1 },
      bonusPoints: 0,
      maxRank: 1,
    },
    {
      id: 'jeune',
      label: 'Jeune',
      minAge: jeMin,
      maxAge: jeMax,
      ageRangeLabel: formatAgeRange(jeMin, jeMax),
      suggestedAge: `${jeMin} ans`,
      effectsSummary: 'Aucune modification',
      statModifiers: {},
      bonusPoints: 0,
      maxRank: 1,
    },
    {
      id: 'mur',
      label: 'Mûr',
      minAge: murMin,
      maxAge: murMax,
      ageRangeLabel: formatAgeRange(murMin, murMax),
      suggestedAge: `${murSuggested} ans`,
      effectsSummary: '+2 pts capacité (rang 2 max), -1 AGI',
      statModifiers: { AGI: -1 },
      bonusPoints: 2,
      maxRank: 2,
    },
    {
      id: 'venerable',
      label: 'Vénérable',
      minAge: venMin,
      maxAge: venMax,
      ageRangeLabel: formatAgeRange(venMin, venMax),
      suggestedAge: `${venSuggested} ans`,
      effectsSummary: '+4 pts capacité (rang 3 max), -1 AGI, -1 CON',
      statModifiers: { AGI: -1, CON: -1 },
      bonusPoints: 4,
      maxRank: 3,
    },
  ];
}

export function getAllowedAgeRange(
  people: Pick<PeopleData, 'startingAge' | 'lifeExpectancy'>,
  category?: StartingAgeCategory | null,
): AllowedAgeRange {
  if (category) {
    const bracket = computePeopleAgeBrackets(people).find(
      (b) => b.id === category,
    );
    if (bracket) {
      return {
        min: bracket.minAge,
        max: bracket.maxAge,
        label: bracket.ageRangeLabel,
        suggestedAge: bracket.suggestedAge,
      };
    }
  }

  const start = parseAgeBounds(people.startingAge) ?? { min: 18, max: 18 };
  const life = parseAgeBounds(people.lifeExpectancy) ?? { min: 100, max: 100 };
  const min = start.min;
  const max = Math.max(min, life.max);
  return {
    min,
    max,
    label: formatAgeRange(min, max),
    suggestedAge: `${min} ans`,
  };
}

export function validateCharacterAge(
  rawAge: string,
  people: Pick<PeopleData, 'name' | 'startingAge' | 'lifeExpectancy'>,
  category?: StartingAgeCategory | null,
): AgeValidationResult {
  const allowed = getAllowedAgeRange(people, category);
  if (!rawAge.trim()) {
    return {
      valid: false,
      error: "Veuillez saisir l'âge du personnage.",
      min: allowed.min,
      max: allowed.max,
      rangeLabel: allowed.label,
      suggestedAge: allowed.suggestedAge,
    };
  }

  const parsed = parseCharacterAge(rawAge);
  if (parsed === null) {
    return {
      valid: false,
      error: 'Saisissez un nombre entier (ex. 25 ou 25 ans).',
      min: allowed.min,
      max: allowed.max,
      rangeLabel: allowed.label,
      suggestedAge: allowed.suggestedAge,
    };
  }

  if (parsed < allowed.min || parsed > allowed.max) {
    const scope = category
      ? `${people.name} (${getAgeCategoryLabel(category)})`
      : people.name;
    return {
      valid: false,
      error: `L'âge doit être compris entre ${allowed.min} et ${allowed.max} ans pour un ${scope}.`,
      min: allowed.min,
      max: allowed.max,
      rangeLabel: allowed.label,
      suggestedAge: allowed.suggestedAge,
    };
  }

  return {
    valid: true,
    min: allowed.min,
    max: allowed.max,
    rangeLabel: allowed.label,
    suggestedAge: allowed.suggestedAge,
  };
}

const AGE_CATEGORY_LABELS: Record<StartingAgeCategory, string> = {
  tres_jeune: 'Très jeune',
  jeune: 'Jeune',
  mur: 'Mûr',
  venerable: 'Vénérable',
};

export function getAgeCategoryLabel(
  cat?: StartingAgeCategory | null,
): string {
  if (!cat) return 'Standard (Jeune)';
  return AGE_CATEGORY_LABELS[cat];
}

export function getAgeCreationBonusPoints(
  cat?: StartingAgeCategory | null,
): number {
  if (cat === 'mur') return 2;
  if (cat === 'venerable') return 4;
  return 0;
}

export function getAgeCreationMaxRank(
  cat?: StartingAgeCategory | null,
): number {
  if (cat === 'mur') return 2;
  if (cat === 'venerable') return 3;
  return 1;
}

export function getAgeStatModifiers(
  cat?: StartingAgeCategory | null,
): Partial<Record<StatCode, number>> {
  if (cat === 'tres_jeune') return { INT: -1 };
  if (cat === 'mur') return { AGI: -1 };
  if (cat === 'venerable') return { AGI: -1, CON: -1 };
  return {};
}

export function getAgeCategoryEffectsSummary(
  cat?: StartingAgeCategory | null,
  veryYoungBonus?: VeryYoungBonus | null,
): string {
  if (cat === 'tres_jeune') {
    if (veryYoungBonus === 'pc') return '-1 INT • +1 PC';
    if (veryYoungBonus === 'dr') return '-1 INT • +1 DR';
    return '-1 INT • +1 PC ou +1 DR';
  }
  if (cat === 'jeune') return 'Aucune modification';
  if (cat === 'mur') return '-1 AGI • +2 pts de capacité (rang 2 max)';
  if (cat === 'venerable') {
    return '-1 AGI, -1 CON • +4 pts de capacité (rang 3 max)';
  }
  return '';
}
