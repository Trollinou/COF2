import tablesData from "../../data/base/tables.json";
import { ALL_STAT_CODES } from "../../engine/compendium";
import type { PeopleData, StatBlock, StatCode } from "../../types/cof2";
import {
  POINT_BUY_COSTS,
  POINT_BUY_MAX_WEAK_STATS,
} from "../../utils/uiConstants";

export interface StatPoolBadge {
  id: string;
  value: number;
}

export type StatSlotAssignments = Record<StatCode, StatPoolBadge | null>;

const POINT_BUY_BASE_BUDGET = 7;
const POINT_BUY_MIN_VALUE = -1;
const POINT_BUY_MAX_VALUE = 4;

export function createEmptyAssignments(): StatSlotAssignments {
  return {
    FOR: null,
    AGI: null,
    CON: null,
    PER: null,
    INT: null,
    VOL: null,
    CHA: null,
  };
}

export function createPoolBadgesForPreset(presetId: string): StatPoolBadge[] {
  const arr = tablesData.characteristicArrays.find((a) => a.id === presetId);
  if (!arr) return [];
  const sorted = [...arr.values].sort((a, b) => b - a);
  return sorted.map((value, index) => ({
    id: `${presetId}-${index}`,
    value,
  }));
}

export function hydrateAssignmentsFromBaseStats(
  presetId: string,
  baseStats: StatBlock,
): StatSlotAssignments {
  const badges = createPoolBadgesForPreset(presetId);
  if (badges.length !== ALL_STAT_CODES.length) {
    return createEmptyAssignments();
  }

  const currentSorted = ALL_STAT_CODES.map((code) => baseStats[code]).sort(
    (a, b) => b - a,
  );
  const targetSorted = badges.map((b) => b.value);
  const matches = currentSorted.every((val, idx) => val === targetSorted[idx]);
  if (!matches) {
    return createEmptyAssignments();
  }

  const next = createEmptyAssignments();
  const usedIds = new Set<string>();
  for (const code of ALL_STAT_CODES) {
    const targetVal = baseStats[code];
    const badge = badges.find(
      (b) => b.value === targetVal && !usedIds.has(b.id),
    );
    if (!badge) {
      return createEmptyAssignments();
    }
    usedIds.add(badge.id);
    next[code] = badge;
  }
  return next;
}

export function getUnassignedPoolBadges(
  presetId: string,
  assignments: StatSlotAssignments,
): StatPoolBadge[] {
  const badges = createPoolBadgesForPreset(presetId);
  const assignedIds = new Set<string>();
  for (const code of ALL_STAT_CODES) {
    const slot = assignments[code];
    if (slot) assignedIds.add(slot.id);
  }
  return badges.filter((b) => !assignedIds.has(b.id));
}

export function countAssignedStatSlots(
  assignments: StatSlotAssignments,
): number {
  let count = 0;
  for (const code of ALL_STAT_CODES) {
    if (assignments[code] !== null) count += 1;
  }
  return count;
}

export function areAllStatSlotsAssigned(
  assignments: StatSlotAssignments,
): boolean {
  return ALL_STAT_CODES.every((code) => assignments[code] !== null);
}

export function assignmentsToBaseStats(
  assignments: StatSlotAssignments,
): StatBlock {
  return {
    FOR: assignments.FOR?.value ?? 0,
    AGI: assignments.AGI?.value ?? 0,
    CON: assignments.CON?.value ?? 0,
    PER: assignments.PER?.value ?? 0,
    INT: assignments.INT?.value ?? 0,
    VOL: assignments.VOL?.value ?? 0,
    CHA: assignments.CHA?.value ?? 0,
  };
}

export function placeBadgeOnStat(
  assignments: StatSlotAssignments,
  badge: StatPoolBadge,
  targetStat: StatCode,
): StatSlotAssignments {
  const sourceStat = ALL_STAT_CODES.find(
    (code) => assignments[code]?.id === badge.id,
  );
  if (sourceStat === targetStat) {
    return assignments;
  }
  const next: StatSlotAssignments = { ...assignments };
  if (sourceStat) {
    next[sourceStat] = assignments[targetStat];
    next[targetStat] = badge;
  } else {
    next[targetStat] = badge;
  }
  return next;
}

export function removeBadgeFromStat(
  assignments: StatSlotAssignments,
  stat: StatCode,
): StatSlotAssignments {
  if (assignments[stat] === null) return assignments;
  return { ...assignments, [stat]: null };
}

/**
 * Miroir exact de `human_lowest_eligible_stats` côté Rust :
 * retourne les caractéristiques appartenant aux 2 plus faibles valeurs/rangs de `baseStats`
 * (ex-æquo inclus), strictement indépendamment des modificateurs d'âge variable.
 */
export function getHumanLowestEligibleStats(baseStats: StatBlock): StatCode[] {
  const sortedValues = ALL_STAT_CODES.map((code) => baseStats[code]).sort(
    (a, b) => a - b,
  );
  const threshold = sortedValues[1];
  return ALL_STAT_CODES.filter((code) => baseStats[code] <= threshold);
}

export function peopleHasHumanAnyLowestChoice(
  people: PeopleData | undefined,
): boolean {
  return Boolean(
    people?.statChoices?.some((choice) =>
      choice.options.includes("ANY_LOWEST"),
    ),
  );
}

function choiceAcceptsStat(
  options: ReadonlyArray<StatCode | "ANY_LOWEST">,
  stat: StatCode,
): boolean {
  return options.includes("ANY_LOWEST") || options.includes(stat);
}

/**
 * Miroir exact de `resolve_racial_stat_choices` côté Rust :
 * correspondance positionnelle puis indépendante de l'ordre pour les options fixes.
 */
export function resolveRacialChoiceSelections(
  people: PeopleData | undefined,
  currentChoices: readonly StatCode[],
): Array<StatCode | null> {
  const choices = people?.statChoices;
  if (!choices || choices.length === 0) return [];

  const resolved: Array<StatCode | null> = choices.map(() => null);
  const used: boolean[] = currentChoices.map(() => false);

  for (let idx = 0; idx < choices.length; idx += 1) {
    const chosen = currentChoices[idx];
    if (chosen && choiceAcceptsStat(choices[idx].options, chosen)) {
      resolved[idx] = chosen;
      used[idx] = true;
    }
  }

  for (let idx = 0; idx < choices.length; idx += 1) {
    if (resolved[idx] !== null) continue;
    const opts = choices[idx].options;
    for (let j = 0; j < currentChoices.length; j += 1) {
      if (used[j]) continue;
      const chosen = currentChoices[j];
      if (chosen && opts.includes(chosen)) {
        resolved[idx] = chosen;
        used[j] = true;
        break;
      }
    }
  }

  return resolved;
}

export function updateRacialChoiceAt(
  people: PeopleData,
  currentChoices: readonly StatCode[],
  choiceIndex: number,
  stat: StatCode | null,
): StatCode[] {
  const resolved = resolveRacialChoiceSelections(people, currentChoices);
  if (choiceIndex < 0 || choiceIndex >= resolved.length) {
    return [...currentChoices];
  }
  resolved[choiceIndex] = stat;
  const compacted: StatCode[] = [];
  for (const val of resolved) {
    if (val !== null) {
      compacted.push(val);
    }
  }
  return compacted;
}

export function stripHumanRacialChoice(
  people: PeopleData | undefined,
  currentChoices: readonly StatCode[],
): { nextChoices: StatCode[]; didReset: boolean } {
  const choices = people?.statChoices;
  if (!choices || choices.length === 0) {
    return { nextChoices: [...currentChoices], didReset: false };
  }
  const resolved = resolveRacialChoiceSelections(people, currentChoices);
  let didReset = false;
  const compacted: StatCode[] = [];

  for (let idx = 0; idx < choices.length; idx += 1) {
    const sel = resolved[idx];
    if (choices[idx].options.includes("ANY_LOWEST")) {
      if (sel !== null) {
        didReset = true;
      }
      continue;
    }
    if (sel !== null) {
      compacted.push(sel);
    }
  }

  return { nextChoices: compacted, didReset };
}

export function isPointBuyBaseComplete(baseStats: StatBlock): boolean {
  let weakCount = 0;
  let spent = 0;

  for (const code of ALL_STAT_CODES) {
    const val = baseStats[code];
    if (val < POINT_BUY_MIN_VALUE || val > POINT_BUY_MAX_VALUE) {
      return false;
    }
    if (val === -1) {
      weakCount += 1;
    } else if (val > 0) {
      const cost = POINT_BUY_COSTS[val];
      if (cost === undefined) return false;
      spent += cost;
    }
  }

  if (weakCount > POINT_BUY_MAX_WEAK_STATS) {
    return false;
  }
  const totalBudget = POINT_BUY_BASE_BUDGET + weakCount;
  return spent === totalBudget;
}
