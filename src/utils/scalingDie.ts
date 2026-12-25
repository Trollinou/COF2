import type { ScalingDieInfo } from '../types/cof2';

export type ScalingDieSegment =
  | { type: 'text'; value: string }
  | { type: 'die'; raw: string; resolved: string };

const SCALING_DIE_REGEX = /(\d+)?d4°/g;

/**
 * Retourne vrai dès que le dé évolutif dépasse le palier de base `d4`
 * (ex. niveau 6+ ou Demi-elfe rang 3 dès le niveau 1).
 */
export function isScalingDieUpgraded(
  scalingDie?: ScalingDieInfo | null,
): scalingDie is ScalingDieInfo {
  return Boolean(scalingDie && scalingDie.effectiveStep > 0);
}

/**
 * Résout un multiple de `d4°` selon la valeur courante du dé évolutif.
 * Ex. pour `2d6` (Demi-elfe niveau 15+), `1d4° -> 2d6`, `2d4° -> 4d6`, `4d4° -> 8d6`.
 */
export function resolveScalingDiceExpression(
  multiplier: number,
  scalingDie: ScalingDieInfo,
): string {
  const safeMultiplier = multiplier > 0 ? multiplier : 1;
  return `${safeMultiplier * scalingDie.diceCount}d${scalingDie.diceSides}`;
}

/**
 * Découpe un texte en segments texte / dés évolutifs résolus.
 * Chemin rapide sans allocation inutile si le dé vaut encore `d4` ou si `d4°` est absent.
 */
export function tokenizeScalingDice(
  text: string,
  scalingDie?: ScalingDieInfo | null,
): ScalingDieSegment[] {
  if (!text || !isScalingDieUpgraded(scalingDie) || !text.includes('d4°')) {
    return [{ type: 'text', value: text }];
  }

  const segments: ScalingDieSegment[] = [];
  let lastIndex = 0;

  SCALING_DIE_REGEX.lastIndex = 0;
  let match = SCALING_DIE_REGEX.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: text.slice(lastIndex, match.index),
      });
    }

    const raw = match[0];
    const countStr = match[1];
    const multiplier = countStr ? Number.parseInt(countStr, 10) : 1;
    segments.push({
      type: 'die',
      raw,
      resolved: resolveScalingDiceExpression(multiplier, scalingDie),
    });

    lastIndex = match.index + raw.length;
    match = SCALING_DIE_REGEX.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: text }];
}
