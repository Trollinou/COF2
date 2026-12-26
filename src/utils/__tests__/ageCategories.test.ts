import { describe, expect, it } from "vitest";
import {
  computePeopleAgeBrackets,
  getAgeCategoryEffectsSummary,
  getAgeCategoryLabel,
  getAgeCreationBonusPoints,
  getAgeCreationMaxRank,
  getAllowedAgeRange,
  parseAgeBounds,
  parseCharacterAge,
  validateCharacterAge,
} from "../ageCategories";

describe("ageCategories utilities", () => {
  it("parses single and range age strings correctly", () => {
    expect(parseAgeBounds("18 ans")).toEqual({ min: 18, max: 18 });
    expect(parseAgeBounds("0 à 5 ans")).toEqual({ min: 0, max: 5 });
    expect(parseAgeBounds("90 à 180 ans")).toEqual({ min: 90, max: 180 });
    expect(parseAgeBounds("inconnu")).toBeNull();
  });

  it("parses player-entered ages with or without ans suffix", () => {
    expect(parseCharacterAge("120")).toBe(120);
    expect(parseCharacterAge("120 ans")).toBe(120);
    expect(parseCharacterAge(" 25an ")).toBe(25);
    expect(parseCharacterAge("")).toBeNull();
    expect(parseCharacterAge("vieux")).toBeNull();
    expect(parseCharacterAge("100 à 150 ans")).toBeNull();
  });

  it("computes disjoint 1/3 and 2/3 life expectancy brackets capped at lifeExpectancy", () => {
    const halfElf = computePeopleAgeBrackets({
      startingAge: "20 ans",
      lifeExpectancy: "150 ans",
    });
    expect(halfElf.map((b) => [b.id, b.ageRangeLabel])).toEqual([
      ["tres_jeune", "1 à 19 ans"],
      ["jeune", "20 à 50 ans"],
      ["mur", "51 à 100 ans"],
      ["venerable", "101 à 150 ans"],
    ]);

    const human = computePeopleAgeBrackets({
      startingAge: "18 ans",
      lifeExpectancy: "100 ans",
    });
    expect(human.map((b) => [b.id, b.ageRangeLabel])).toEqual([
      ["tres_jeune", "1 à 17 ans"],
      ["jeune", "18 à 33 ans"],
      ["mur", "34 à 66 ans"],
      ["venerable", "67 à 100 ans"],
    ]);

    const highElf = computePeopleAgeBrackets({
      startingAge: "80 ans",
      lifeExpectancy: "450 ans",
    });
    expect(highElf.map((b) => [b.id, b.ageRangeLabel])).toEqual([
      ["tres_jeune", "1 à 79 ans"],
      ["jeune", "80 à 150 ans"],
      ["mur", "151 à 300 ans"],
      ["venerable", "301 à 450 ans"],
    ]);
  });

  it("handles range-based startingAge and lifeExpectancy cleanly", () => {
    const cambion = computePeopleAgeBrackets({
      startingAge: "15 à 18 ans",
      lifeExpectancy: "90 à 180 ans",
    });
    expect(cambion.find((b) => b.id === "tres_jeune")?.ageRangeLabel).toBe(
      "1 à 14 ans",
    );
    expect(cambion.find((b) => b.id === "jeune")?.ageRangeLabel).toBe(
      "15 à 60 ans",
    );
    expect(cambion.find((b) => b.id === "mur")?.ageRangeLabel).toBe(
      "61 à 120 ans",
    );
    expect(cambion.find((b) => b.id === "venerable")?.ageRangeLabel).toBe(
      "121 à 180 ans",
    );

    const forged = computePeopleAgeBrackets({
      startingAge: "0 à 5 ans",
      lifeExpectancy: "150 ans",
    });
    expect(forged.find((b) => b.id === "tres_jeune")?.ageRangeLabel).toBe(
      "0 à 4 ans",
    );
  });

  it("validates age against both variable categories and standard bounds", () => {
    const halfElf = {
      name: "Demi-elfe",
      startingAge: "20 ans",
      lifeExpectancy: "150 ans",
    };

    expect(getAllowedAgeRange(halfElf, null)).toEqual({
      min: 20,
      max: 150,
      label: "20 à 150 ans",
      suggestedAge: "20 ans",
    });
    expect(getAllowedAgeRange(halfElf, "venerable")).toEqual({
      min: 101,
      max: 150,
      label: "101 à 150 ans",
      suggestedAge: "113 ans",
    });

    expect(validateCharacterAge("120 ans", halfElf, "venerable").valid).toBe(
      true,
    );
    expect(validateCharacterAge("120", halfElf, "venerable").valid).toBe(true);
    expect(validateCharacterAge("100 ans", halfElf, "venerable").valid).toBe(
      false,
    );
    expect(validateCharacterAge("151 ans", halfElf, "venerable").valid).toBe(
      false,
    );
    expect(validateCharacterAge("vieux", halfElf, "venerable").valid).toBe(
      false,
    );
    expect(validateCharacterAge("", halfElf, "venerable").valid).toBe(false);

    // Standard mode
    expect(validateCharacterAge("19", halfElf, null).valid).toBe(false);
    expect(validateCharacterAge("20 ans", halfElf, null).valid).toBe(true);
    expect(validateCharacterAge("150 ans", halfElf, null).valid).toBe(true);
    expect(validateCharacterAge("151 ans", halfElf, null).valid).toBe(false);
  });

  it("returns labels, bonus points, and max rank per category", () => {
    expect(getAgeCategoryLabel(null)).toBe("Standard (Jeune)");
    expect(getAgeCategoryLabel("venerable")).toBe("Vénérable");
    expect(getAgeCreationBonusPoints("mur")).toBe(2);
    expect(getAgeCreationBonusPoints("venerable")).toBe(4);
    expect(getAgeCreationMaxRank("mur")).toBe(2);
    expect(getAgeCreationMaxRank("venerable")).toBe(3);
    expect(getAgeCreationMaxRank("tres_jeune")).toBe(1);

    expect(getAgeCategoryEffectsSummary(null)).toBe("");
    expect(getAgeCategoryEffectsSummary("tres_jeune", "pc")).toBe(
      "-1 INT • +1 PC",
    );
    expect(getAgeCategoryEffectsSummary("tres_jeune", "dr")).toBe(
      "-1 INT • +1 DR",
    );
    expect(getAgeCategoryEffectsSummary("jeune")).toBe("Aucune modification");
    expect(getAgeCategoryEffectsSummary("mur")).toBe(
      "-1 AGI • +2 pts de capacité (rang 2 max)",
    );
    expect(getAgeCategoryEffectsSummary("venerable")).toBe(
      "-1 AGI, -1 CON • +4 pts de capacité (rang 3 max)",
    );
  });
});
