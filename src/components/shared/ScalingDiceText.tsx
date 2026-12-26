import type React from "react";
import type { ScalingDieInfo } from "../../types/cof2";
import { tokenizeRuleMarkdown } from "../../utils/ruleText";
import {
  isScalingDieUpgraded,
  tokenizeScalingDice,
} from "../../utils/scalingDie";

interface ScalingDiceTextProps {
  text: string;
  scalingDie?: ScalingDieInfo | null;
  disabled?: boolean;
  variant?: "screen" | "print";
}

function renderScalingDiceSegments(
  text: string,
  scalingDie: ScalingDieInfo | null | undefined,
  shouldResolveDice: boolean,
  variant: "screen" | "print",
  keyPrefix: string,
): React.ReactNode {
  if (!shouldResolveDice || !text.includes("d4°")) {
    return text;
  }

  const segments = tokenizeScalingDice(text, scalingDie);
  if (segments.length === 1 && segments[0].type === "text") {
    return text;
  }

  let offset = 0;

  return segments.map((seg) => {
    const key = `${keyPrefix}-${offset}-${seg.type === "text" ? "t" : seg.raw}`;
    offset += seg.type === "text" ? seg.value.length : seg.raw.length;

    if (seg.type === "text") {
      return <span key={key}>{seg.value}</span>;
    }

    if (variant === "print") {
      return (
        <span key={key} className="whitespace-nowrap">
          {seg.raw}{" "}
          <strong className="font-mono font-bold text-stone-900">
            ({seg.resolved})
          </strong>
        </span>
      );
    }

    return (
      <span key={key} className="whitespace-nowrap">
        {seg.raw}
        <span
          className="ml-1 inline-flex items-center px-1 py-0 rounded-sm bg-amber-950/90 border border-amber-700/70 text-amber-200 font-mono text-[0.9em] font-semibold leading-tight align-baseline"
          title={`Dé évolutif résolu (${scalingDie?.label ?? "d4"})`}
        >
          {seg.resolved}
        </span>
      </span>
    );
  });
}

export const ScalingDiceText: React.FC<ScalingDiceTextProps> = ({
  text,
  scalingDie,
  disabled = false,
  variant = "screen",
}) => {
  if (!text) return null;

  const shouldResolveDice = !disabled && isScalingDieUpgraded(scalingDie);
  const markdownSegments = tokenizeRuleMarkdown(text);

  if (
    markdownSegments.length === 1 &&
    markdownSegments[0].type === "text" &&
    (!shouldResolveDice || !markdownSegments[0].value.includes("d4°"))
  ) {
    return <>{markdownSegments[0].value}</>;
  }

  let offset = 0;

  return (
    <>
      {markdownSegments.map((seg) => {
        const key = `${offset}-${seg.type}`;
        offset += seg.value.length;
        const content = renderScalingDiceSegments(
          seg.value,
          scalingDie,
          shouldResolveDice,
          variant,
          key,
        );

        if (seg.type === "italic") {
          return (
            <em key={key} className="italic">
              {content}
            </em>
          );
        }

        return <span key={key}>{content}</span>;
      })}
    </>
  );
};
