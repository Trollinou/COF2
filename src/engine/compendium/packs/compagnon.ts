import compagnonPathsDomainData from "../../../data/compagnon/paths/domain.json";
import compagnonPathsPrestigeData from "../../../data/compagnon/paths/prestige.json";
import compagnonPathsProfileData from "../../../data/compagnon/paths/profile.json";
import compagnonPathsRacialData from "../../../data/compagnon/paths/racial.json";
import compagnonPeoplesData from "../../../data/compagnon/peoples.json";
import compagnonProfilesData from "../../../data/compagnon/profiles.json";
import type { PathData, PeopleData, ProfileData } from "../../../types/cof2";
import type { CompendiumBookPack } from "./types";

export const COMPAGNON_PACK: CompendiumBookPack = {
  peoples: compagnonPeoplesData as PeopleData[],
  profiles: compagnonProfilesData as ProfileData[],
  paths: [
    ...(compagnonPathsRacialData as PathData[]),
    ...(compagnonPathsProfileData as PathData[]),
    ...(compagnonPathsPrestigeData as PathData[]),
    ...(compagnonPathsDomainData as PathData[]),
  ],
};
