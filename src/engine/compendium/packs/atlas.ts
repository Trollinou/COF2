import atlasDeitiesData from "../../../data/atlas/deities.json";
import atlasPathsHistoricalGeoData from "../../../data/atlas/paths/historical_geo.json";
import atlasPathsHistoricalProData from "../../../data/atlas/paths/historical_pro.json";
import atlasPathsProfileData from "../../../data/atlas/paths/profile.json";
import type { DeityData, PathData } from "../../../types/cof2";
import type { CompendiumBookPack } from "./types";

export const ATLAS_PACK: CompendiumBookPack = {
  deities: atlasDeitiesData as DeityData[],
  paths: [
    ...(atlasPathsProfileData as PathData[]),
    ...(atlasPathsHistoricalGeoData as PathData[]),
    ...(atlasPathsHistoricalProData as PathData[]),
  ],
};
