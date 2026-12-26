export interface PathRankPrintMetrics {
  title: string;
  description: string;
  companionBlocks?: number;
}

export interface CardPrintTypography {
  rowClass: string;
  companionClass: string;
}

/**
 * Estime le volume textuel d'une voie pour choisir sa densité typographique sur le gabarit A4.
 */
export function estimatePathPrintChars(
  ranks: ReadonlyArray<PathRankPrintMetrics>,
): number {
  let total = 0;
  for (const rank of ranks) {
    total +=
      rank.title.length +
      rank.description.length +
      (rank.companionBlocks ?? 0) * 200;
  }
  return total;
}

/**
 * Classes Tailwind v4 complètes et statiques pour les cartes de voies de la page 2.
 */
export function getPage2CardTypography(
  totalChars: number,
): CardPrintTypography {
  if (totalChars <= 1300) {
    return {
      rowClass: "py-[2px] text-[8.5px] leading-[1.22]",
      companionClass: "text-[7px] leading-[1.12]",
    };
  }
  if (totalChars <= 1800) {
    return {
      rowClass: "py-[1.5px] text-[8px] leading-[1.18]",
      companionClass: "text-[6.8px] leading-[1.12]",
    };
  }
  if (totalChars <= 2120) {
    return {
      rowClass: "py-[1.5px] text-[7.5px] leading-[1.16]",
      companionClass: "text-[6.5px] leading-[1.1]",
    };
  }
  if (totalChars <= 2650) {
    return {
      rowClass: "py-[1px] text-[7px] leading-[1.13]",
      companionClass: "text-[6.2px] leading-[1.08]",
    };
  }
  if (totalChars <= 3200) {
    return {
      rowClass: "py-[1px] text-[6.4px] leading-[1.09]",
      companionClass: "text-[5.8px] leading-[1.06]",
    };
  }
  return {
    rowClass: "py-[0.5px] text-[5.8px] leading-[1.06]",
    companionClass: "text-[5.5px] leading-[1.05]",
  };
}

/**
 * Classes Tailwind v4 complètes et statiques pour l'encadré Voie du Peuple / Domaine (page 1).
 */
export function getPage1RacialTypography(
  totalChars: number,
): CardPrintTypography {
  if (totalChars <= 1650) {
    return {
      rowClass: "py-0.5 text-[8px] leading-[1.18]",
      companionClass: "text-[7px] leading-[1.12]",
    };
  }
  if (totalChars <= 2250) {
    return {
      rowClass: "py-0.5 text-[7.5px] leading-[1.15]",
      companionClass: "text-[6.5px] leading-[1.1]",
    };
  }
  return {
    rowClass: "py-[1px] text-[6.8px] leading-[1.12]",
    companionClass: "text-[6px] leading-[1.08]",
  };
}
