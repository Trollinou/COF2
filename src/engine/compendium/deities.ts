import type { ActionRank, DeityData, PriestDeity } from "../../types/cof2";
import {
  DEITIES,
  PATH_RANKS_MAP,
  getDeityByName,
  getPathById,
  isDomainPath,
  registerCompendiumRefreshListener,
} from "./data";
import {
  getHistoricalGeoTerrainLabel,
  getSelectedGeoPathId,
  isHistoricalMode,
} from "./historical";

export const PRIEST_DEITIES: PriestDeity[] = [];
const BASE_DEITIES: DeityData[] = [];
const PROTECTIVE_DEITIES: DeityData[] = [];
const EVIL_DEITIES: DeityData[] = [];

const compareDeityNamesFr = (a: DeityData, b: DeityData): number =>
  a.name.localeCompare(b.name, "fr", { sensitivity: "base" });

function refreshDeityDerivedLists(): void {
  PRIEST_DEITIES.length = 0;
  BASE_DEITIES.length = 0;
  PROTECTIVE_DEITIES.length = 0;
  EVIL_DEITIES.length = 0;
  for (const d of DEITIES) {
    if (d.domainPathId) {
      PRIEST_DEITIES.push({
        name: d.name,
        domainTitle: d.domainTitle,
        symbolDesc: d.symbolDesc,
        sacredWeapon: d.sacredWeapon,
        sacredWeaponIds: d.sacredWeaponIds,
        domainPathId: d.domainPathId,
      });
    }
    if (d.source === "base") {
      BASE_DEITIES.push(d);
    }
    if (d.alignmentGroup === "protective") {
      PROTECTIVE_DEITIES.push(d);
    } else if (d.alignmentGroup === "evil") {
      EVIL_DEITIES.push(d);
    }
  }
  BASE_DEITIES.sort(compareDeityNamesFr);
}

refreshDeityDerivedLists();
registerCompendiumRefreshListener(refreshDeityDerivedLists);

export function getAvailableDeities(options: {
  isCompagnonPriestDomainsEnabled: boolean;
  isEvilDeitiesEnabled: boolean;
  currentDeityName?: string | null;
}): { protective: DeityData[]; evil: DeityData[] } {
  if (options.isEvilDeitiesEnabled) {
    return { protective: PROTECTIVE_DEITIES, evil: EVIL_DEITIES };
  }
  const currentLower = options.currentDeityName?.trim().toLowerCase() ?? "";
  const evil =
    currentLower.length > 0
      ? DEITIES.filter(
          (d) => d.source !== "base" && d.name.toLowerCase() === currentLower,
        )
      : [];
  return { protective: BASE_DEITIES, evil };
}

export interface ResolvedDivineAbility {
  rank: number;
  rankData: ActionRank;
  sourcePathName: string;
  isCustom: boolean;
}

export function resolveDeityDivineAbility(
  deity: DeityData,
): ResolvedDivineAbility | null {
  if (deity.divineAbility.customRank) {
    return {
      rank: deity.divineAbility.rank,
      rankData: deity.divineAbility.customRank,
      sourcePathName: `Spécial (${deity.name})`,
      isCustom: true,
    };
  }
  if (!deity.divineAbility.sourcePathId) return null;
  const sourcePath = getPathById(deity.divineAbility.sourcePathId);
  const rankData = PATH_RANKS_MAP.get(deity.divineAbility.sourcePathId)?.get(
    deity.divineAbility.rank,
  );
  if (!sourcePath || !rankData) return null;
  return {
    rank: deity.divineAbility.rank,
    rankData,
    sourcePathName: sourcePath.name,
    isCustom: false,
  };
}

export interface SpecialistDivineAbilityInfo {
  deity: DeityData;
  rank: number;
  rankData: ActionRank;
  sourcePathName: string;
  isCustom: boolean;
  replacedPathId: string | null;
}

export function isPriestCharacter(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
}): boolean {
  return (
    char.profileId === "pretre" ||
    (Boolean(char.isHybrid) && char.secondaryProfileId === "pretre")
  );
}

export function getSpecialistDivineAbilityInfo(char: {
  profileId: string;
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  deity?: string | null;
  divineAbilityReplacedPathId?: string | null;
  selectedPathIds?: string[];
}): SpecialistDivineAbilityInfo | null {
  if (!isPriestCharacter(char) || !char.deity) return null;
  if ((char.selectedPathIds || []).some((id) => isDomainPath(id))) return null;
  const deity = getDeityByName(char.deity);
  if (!deity) return null;
  const resolved = resolveDeityDivineAbility(deity);
  if (!resolved) return null;
  return {
    deity,
    rank: resolved.rank,
    rankData: resolved.rankData,
    sourcePathName: resolved.sourcePathName,
    isCustom: resolved.isCustom,
    replacedPathId: char.divineAbilityReplacedPathId ?? null,
  };
}

export interface EffectivePathRank {
  rankData: ActionRank | undefined;
  isDivineAbility: boolean;
  divineDeityName?: string;
  divineSourcePathName?: string;
  replacedOriginalTitle?: string;
}

export function getEffectivePathRank(
  char: {
    peopleId?: string;
    profileId: string;
    isHybrid?: boolean | null;
    secondaryProfileId?: string | null;
    deity?: string | null;
    divineAbilityReplacedPathId?: string | null;
    selectedPathIds?: string[];
    acquiredAbilities?: Array<{ pathId: string; rank: number }>;
    useHistoricalPaths?: boolean | null;
  },
  pathId: string,
  rankNumber: number,
  precomputedDivineInfo?: SpecialistDivineAbilityInfo | null,
): EffectivePathRank {
  const originalRank = PATH_RANKS_MAP.get(pathId)?.get(rankNumber);
  const divineInfo =
    precomputedDivineInfo !== undefined
      ? precomputedDivineInfo
      : getSpecialistDivineAbilityInfo(char);
  if (
    divineInfo &&
    divineInfo.replacedPathId === pathId &&
    divineInfo.rank === rankNumber
  ) {
    return {
      rankData: divineInfo.rankData,
      isDivineAbility: true,
      divineDeityName: divineInfo.deity.name,
      divineSourcePathName: divineInfo.sourcePathName,
      replacedOriginalTitle: originalRank?.title,
    };
  }
  if (
    pathId === "voie-de-l-elfe-sylvain" &&
    rankNumber === 1 &&
    originalRank &&
    isHistoricalMode(char)
  ) {
    const geoId = getSelectedGeoPathId(char);
    const terrain = geoId
      ? getHistoricalGeoTerrainLabel(geoId)
      : "dans son milieu d'origine";
    return {
      rankData: {
        ...originalRank,
        description: `Pour un elfe sauvage, l'obscurité de la nuit sous la lumière des étoiles est considérée comme de la pénombre. De plus, l'elfe bénéficie d'un bonus de +5 à tous les tests de survie ${terrain} (remplace le bonus de +3 en survie en forêt grâce à la voie d'origine géographique).`,
      },
      isDivineAbility: false,
    };
  }
  return {
    rankData: originalRank,
    isDivineAbility: false,
  };
}
