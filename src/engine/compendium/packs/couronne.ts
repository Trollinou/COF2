import couronnePathsRacialData from "../../../data/couronne/paths/racial.json";
import couronnePeoplesData from "../../../data/couronne/peoples.json";
import type { PathData, PeopleData } from "../../../types/cof2";
import type { CompendiumBookPack } from "./types";

export const COURONNE_PACK: CompendiumBookPack = {
  peoples: couronnePeoplesData as PeopleData[],
  paths: couronnePathsRacialData as PathData[],
};
