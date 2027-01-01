import type { PathData } from "../../types/cof2";
import { PATHS, getPathById, registerCompendiumRefreshListener } from "./data";

export const HISTORICAL_GEO_PATHS: PathData[] = [];
export const HISTORICAL_PRO_PATHS: PathData[] = [];

function refreshHistoricalDerivedPaths(): void {
  HISTORICAL_GEO_PATHS.length = 0;
  HISTORICAL_PRO_PATHS.length = 0;
  for (const path of PATHS) {
    if (path.type === "historical_geo") {
      HISTORICAL_GEO_PATHS.push(path);
    } else if (path.type === "historical_pro") {
      HISTORICAL_PRO_PATHS.push(path);
    }
  }
}

refreshHistoricalDerivedPaths();
registerCompendiumRefreshListener(refreshHistoricalDerivedPaths);

export function isHistoricalGeoPath(pathOrId: PathData | string): boolean {
  const path = typeof pathOrId === "string" ? getPathById(pathOrId) : pathOrId;
  return path?.type === "historical_geo";
}

export function isHistoricalProPath(pathOrId: PathData | string): boolean {
  const path = typeof pathOrId === "string" ? getPathById(pathOrId) : pathOrId;
  return path?.type === "historical_pro";
}

export function isHistoricalPath(pathOrId: PathData | string): boolean {
  const path = typeof pathOrId === "string" ? getPathById(pathOrId) : pathOrId;
  return path?.type === "historical_geo" || path?.type === "historical_pro";
}

export function isHistoricalMode(char: {
  useHistoricalPaths?: boolean | null;
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}): boolean {
  return (
    char.useHistoricalPaths === true ||
    (char.selectedPathIds || []).some((id) => isHistoricalPath(id)) ||
    (char.acquiredAbilities || []).some((a) => isHistoricalPath(a.pathId))
  );
}

export function hasWoodElfRacialPath(char: {
  peopleId?: string;
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}): boolean {
  return (
    char.peopleId === "elfe-sylvain" ||
    (char.selectedPathIds || []).includes("voie-de-l-elfe-sylvain") ||
    (char.acquiredAbilities || []).some(
      (a) => a.pathId === "voie-de-l-elfe-sylvain",
    )
  );
}

export function isGeoPathForbidden(
  char: {
    peopleId?: string;
    selectedPathIds?: string[];
    acquiredAbilities?: Array<{ pathId: string; rank: number }>;
  },
  pathId: string,
): boolean {
  return (
    hasWoodElfRacialPath(char) &&
    (pathId === "voie-des-cites" || pathId === "voie-des-campagnes")
  );
}

export function getSelectedGeoPathId(char: {
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}): string | undefined {
  return (
    (char.selectedPathIds || []).find((id) => isHistoricalGeoPath(id)) ||
    (char.acquiredAbilities || []).find((a) => isHistoricalGeoPath(a.pathId))
      ?.pathId
  );
}

export function getSelectedProPathId(char: {
  selectedPathIds?: string[];
  acquiredAbilities?: Array<{ pathId: string; rank: number }>;
}): string | undefined {
  return (
    (char.selectedPathIds || []).find((id) => isHistoricalProPath(id)) ||
    (char.acquiredAbilities || []).find((a) => isHistoricalProPath(a.pathId))
      ?.pathId
  );
}

const GEO_TERRAIN_LABELS: Record<string, string> = {
  "voie-des-campagnes": "dans les campagnes",
  "voie-des-cites": "en ville",
  "voie-des-deserts": "en désert",
  "voie-des-forets": "en forêt",
  "voie-des-grottes": "sous terre",
  "voie-des-marais": "en marécages",
  "voie-des-montagnes": "en montagne",
  "voie-des-plaines": "en plaines",
  "voie-des-rivages": "sur les rivages",
};

export function getHistoricalGeoTerrainLabel(geoPathId: string): string {
  return GEO_TERRAIN_LABELS[geoPathId] ?? "dans son milieu d'origine";
}
