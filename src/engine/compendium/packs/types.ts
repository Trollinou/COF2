import type {
  ArmorItem,
  DeityData,
  PathData,
  PeopleData,
  ProfileData,
  WeaponItem,
} from "../../../types/cof2";

export interface CompendiumBookPack {
  peoples?: PeopleData[];
  profiles?: ProfileData[];
  paths?: PathData[];
  deities?: DeityData[];
  armors?: ArmorItem[];
  weapons?: WeaponItem[];
}
