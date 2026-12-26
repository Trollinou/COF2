import { describe, expect, it } from "vitest";
import { tokenizeRuleMarkdown } from "../ruleText";
import { tokenizeScalingDice } from "../scalingDie";

describe("tokenizeRuleMarkdown", () => {
  it("returns plain text unchanged when no asterisk is present", () => {
    const input = "Un bonus simple de +2 aux tests de Discrétion.";
    expect(tokenizeRuleMarkdown(input)).toEqual([
      { type: "text", value: input },
    ]);
  });

  it("parses single-asterisk spans as italic", () => {
    expect(
      tokenizeRuleMarkdown(
        "Il obtient un *dé bonus* contre un adversaire *surpris*.",
      ),
    ).toEqual([
      { type: "text", value: "Il obtient un " },
      { type: "italic", value: "dé bonus" },
      { type: "text", value: " contre un adversaire " },
      { type: "italic", value: "surpris" },
      { type: "text", value: "." },
    ]);
  });

  it("unescapes \\* sequences without starting italics", () => {
    expect(
      tokenizeRuleMarkdown(
        "qui lui tourne le dos\\*\\* avec une arme. \\*\\* Attaquer dans le dos.",
      ),
    ).toEqual([
      {
        type: "text",
        value:
          "qui lui tourne le dos** avec une arme. ** Attaquer dans le dos.",
      },
    ]);
  });

  it("keeps arithmetic expressions with spaced asterisks as plain text", () => {
    expect(tokenizeRuleMarkdown("Inflige 2 * 3 + 1 * 4 DM.")).toEqual([
      { type: "text", value: "Inflige 2 * 3 + 1 * 4 DM." },
    ]);
  });

  it("supports scaling dice expressions inside italic segments", () => {
    const markdown = tokenizeRuleMarkdown("Bonus *+2d4° DM* supplémentaires.");
    expect(markdown).toEqual([
      { type: "text", value: "Bonus " },
      { type: "italic", value: "+2d4° DM" },
      { type: "text", value: " supplémentaires." },
    ]);
    const diceSegments = tokenizeScalingDice(markdown[1].value, {
      label: "d6",
      baseLabel: "d4",
      baseStep: 0,
      effectiveStep: 1,
      bonusSteps: 1,
      diceCount: 1,
      diceSides: 6,
      tierRange: "1-5",
      nextTierLevel: 6,
      nextTierLabel: "d8",
      bonusSources: [],
    });
    expect(diceSegments).toEqual([
      { type: "text", value: "+" },
      { type: "die", raw: "2d4°", resolved: "2d6" },
      { type: "text", value: " DM" },
    ]);
  });
});
