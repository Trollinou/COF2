import { describe, expect, it } from "vitest";
import type { PeopleData, StatBlock } from "../../../types/cof2";
import {
  areAllStatSlotsAssigned,
  assignmentsToBaseStats,
  countAssignedStatSlots,
  createEmptyAssignments,
  createPoolBadgesForPreset,
  getHumanLowestEligibleStats,
  getUnassignedPoolBadges,
  hydrateAssignmentsFromBaseStats,
  isPointBuyBaseComplete,
  peopleHasHumanAnyLowestChoice,
  placeBadgeOnStat,
  removeBadgeFromStat,
  resolveRacialChoiceSelections,
  stripHumanRacialChoice,
  updateRacialChoiceAt,
} from "../statPoolHelpers";

const HUMAN_PEOPLE: PeopleData = {
  id: "humain",
  name: "Humain",
  source: "base",
  description: "",
  statChoices: [{ value: 1, options: ["ANY_LOWEST"] }],
  reperes: "",
  startingAge: "18 ans",
  lifeExpectancy: "100 ans",
  heightRange: "",
  weightRange: "",
  physicalTraits: "",
  defaultLanguages: "Commun",
  racialPathId: "voie-de-l-humain",
  names: { masculine: [], feminine: [], namingTip: "" },
};

const DEMI_ELFE_PEOPLE: PeopleData = {
  id: "demi-elfe",
  name: "Demi-elfe",
  source: "base",
  description: "",
  statChoices: [
    { value: 1, options: ["PER", "CHA"] },
    { value: -1, options: ["FOR", "CON"] },
  ],
  reperes: "",
  startingAge: "18 ans",
  lifeExpectancy: "180 ans",
  heightRange: "",
  weightRange: "",
  physicalTraits: "",
  selectableRacialPaths: ["voie-de-l-humain"],
  racialPathId: "voie-de-l-humain",
  defaultLanguages: "Commun",
  names: { masculine: [], feminine: [], namingTip: "" },
};

function makeStats(values: Partial<StatBlock>): StatBlock {
  return {
    FOR: 0,
    AGI: 0,
    CON: 0,
    PER: 0,
    INT: 0,
    VOL: 0,
    CHA: 0,
    ...values,
  };
}

describe("statPoolHelpers", () => {
  it("creates unique badge ids even for duplicate values", () => {
    const poly = createPoolBadgesForPreset("polyvalent");
    expect(poly).toHaveLength(7);
    expect(new Set(poly.map((b) => b.id)).size).toBe(7);
    expect(poly.map((b) => b.value)).toEqual([2, 2, 2, 1, 1, 0, -1]);

    const spec = createPoolBadgesForPreset("specialiste");
    expect(spec.map((b) => b.value)).toEqual([4, 2, 1, 0, 0, -1, -1]);
    expect(new Set(spec.map((b) => b.id)).size).toBe(7);
  });

  it("places, replaces, swaps, removes, and tracks duplicate badges accurately", () => {
    const poly = createPoolBadgesForPreset("polyvalent");
    let slots = createEmptyAssignments();

    // Place first +2 on FOR and second +2 on AGI
    slots = placeBadgeOnStat(slots, poly[0], "FOR");
    slots = placeBadgeOnStat(slots, poly[1], "AGI");
    expect(countAssignedStatSlots(slots)).toBe(2);
    expect(getUnassignedPoolBadges("polyvalent", slots)).toHaveLength(5);

    // Replace FOR (+2) with -1 from pool -> displaced +2 returns to pool
    const minusOne = poly[6];
    slots = placeBadgeOnStat(slots, minusOne, "FOR");
    expect(slots.FOR?.id).toBe(minusOne.id);
    expect(
      getUnassignedPoolBadges("polyvalent", slots).map((b) => b.id),
    ).toContain(poly[0].id);

    // Mutual swap between FOR (-1) and AGI (+2)
    slots = placeBadgeOnStat(slots, minusOne, "AGI");
    expect(slots.AGI?.id).toBe(minusOne.id);
    expect(slots.FOR?.id).toBe(poly[1].id);

    // Move AGI (-1) to empty CON
    slots = placeBadgeOnStat(slots, minusOne, "CON");
    expect(slots.CON?.id).toBe(minusOne.id);
    expect(slots.AGI).toBeNull();

    // Remove back to pool
    slots = removeBadgeFromStat(slots, "CON");
    expect(slots.CON).toBeNull();
    expect(countAssignedStatSlots(slots)).toBe(1);
    expect(areAllStatSlotsAssigned(slots)).toBe(false);
  });

  it("hydrates assignments only when baseStats match the preset multiset", () => {
    const validPoly = makeStats({
      FOR: 2,
      AGI: 2,
      CON: 2,
      PER: 1,
      INT: 1,
      VOL: 0,
      CHA: -1,
    });
    const hydrated = hydrateAssignmentsFromBaseStats("polyvalent", validPoly);
    expect(areAllStatSlotsAssigned(hydrated)).toBe(true);
    expect(assignmentsToBaseStats(hydrated)).toEqual(validPoly);
    expect(getUnassignedPoolBadges("polyvalent", hydrated)).toHaveLength(0);

    const incomplete = hydrateAssignmentsFromBaseStats(
      "polyvalent",
      makeStats({ FOR: 2 }),
    );
    expect(countAssignedStatSlots(incomplete)).toBe(0);
  });

  it("computes the 2 lowest base stats (with ties) for Human ANY_LOWEST", () => {
    expect(
      getHumanLowestEligibleStats(
        makeStats({ FOR: 2, AGI: 2, CON: 2, PER: 1, INT: 1, VOL: 0, CHA: -1 }),
      ),
    ).toEqual(["VOL", "CHA"]);

    expect(
      getHumanLowestEligibleStats(
        makeStats({ FOR: 3, AGI: 2, CON: 1, PER: 1, INT: 0, VOL: 0, CHA: -1 }),
      ),
    ).toEqual(["INT", "VOL", "CHA"]);

    expect(
      getHumanLowestEligibleStats(
        makeStats({ FOR: 4, AGI: 2, CON: 1, PER: 0, INT: 0, VOL: -1, CHA: -1 }),
      ),
    ).toEqual(["VOL", "CHA"]);

    expect(
      getHumanLowestEligibleStats(
        makeStats({ FOR: 3, AGI: 2, CON: 1, PER: 0, INT: 0, VOL: 0, CHA: 0 }),
      ),
    ).toEqual(["PER", "INT", "VOL", "CHA"]);
  });

  it("resolves and updates partial/out-of-order racial stat choices cleanly", () => {
    expect(peopleHasHumanAnyLowestChoice(HUMAN_PEOPLE)).toBe(true);
    expect(peopleHasHumanAnyLowestChoice(DEMI_ELFE_PEOPLE)).toBe(false);

    // Choose malus (index 1) first -> compacted array holds ["FOR"]
    const malusOnly = updateRacialChoiceAt(DEMI_ELFE_PEOPLE, [], 1, "FOR");
    expect(malusOnly).toEqual(["FOR"]);
    expect(resolveRacialChoiceSelections(DEMI_ELFE_PEOPLE, malusOnly)).toEqual([
      null,
      "FOR",
    ]);

    // Then choose bonus (index 0) -> compacted array is ordered ["CHA", "FOR"]
    const both = updateRacialChoiceAt(DEMI_ELFE_PEOPLE, malusOnly, 0, "CHA");
    expect(both).toEqual(["CHA", "FOR"]);
    expect(resolveRacialChoiceSelections(DEMI_ELFE_PEOPLE, both)).toEqual([
      "CHA",
      "FOR",
    ]);

    // Toggle off bonus
    const backToMalus = updateRacialChoiceAt(DEMI_ELFE_PEOPLE, both, 0, null);
    expect(backToMalus).toEqual(["FOR"]);

    // Strip human choice
    expect(stripHumanRacialChoice(HUMAN_PEOPLE, ["CHA"])).toEqual({
      nextChoices: [],
      didReset: true,
    });
    expect(stripHumanRacialChoice(DEMI_ELFE_PEOPLE, ["CHA", "FOR"])).toEqual({
      nextChoices: ["CHA", "FOR"],
      didReset: false,
    });
  });

  it("validates point-buy completeness strictly", () => {
    expect(isPointBuyBaseComplete(makeStats({ FOR: 3, AGI: 2, CON: 1 }))).toBe(
      true,
    );
    expect(isPointBuyBaseComplete(makeStats({ FOR: 3, AGI: 2 }))).toBe(false);
    expect(
      isPointBuyBaseComplete(
        makeStats({ FOR: 4, AGI: 2, CON: 1, INT: -1, VOL: -1 }),
      ),
    ).toBe(true);
    expect(
      isPointBuyBaseComplete(
        makeStats({ FOR: 4, AGI: 2, CON: 2, INT: -1, VOL: -1, CHA: -1 }),
      ),
    ).toBe(false);
  });
});
