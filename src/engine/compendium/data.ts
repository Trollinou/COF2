import type { ExtensionBookId } from "../../bindings";
import type {
  ActionRank,
  AdventurerGearItem,
  ArmorItem,
  BookSource,
  DeityData,
  PathData,
  PeopleData,
  ProfileData,
  ProfileFamily,
  ProfileFamilyRules,
  StatCode,
  WeaponItem,
} from "../../types/cof2";
import type { CompendiumBookPack } from "./packs/types";

import baseDeitiesData from "../../data/base/deities.json";
import baseEquipmentData from "../../data/base/equipment.json";
import basePathsMageData from "../../data/base/paths/mage.json";
import basePathsPrestigeData from "../../data/base/paths/prestige.json";
import basePathsProfileData from "../../data/base/paths/profile.json";
import basePathsRacialData from "../../data/base/paths/racial.json";
import basePeoplesData from "../../data/base/peoples.json";
import baseProfilesData from "../../data/base/profiles.json";
import baseTablesData from "../../data/base/tables.json";

function stampBookSource<T extends { id: string; source?: BookSource }>(
  items: readonly T[],
  book: BookSource,
): Array<T & { source: BookSource }> {
  return items.map((item) => {
    if (item.source && item.source !== book) {
      throw new Error(
        `Source incohérente pour "${item.id}" : "${item.source}" (attendu "${book}")`,
      );
    }
    return { ...item, source: book };
  });
}

const stampedBaseArmors = stampBookSource(
  baseEquipmentData.armors as ArmorItem[],
  "base",
);
const stampedBaseWeapons = stampBookSource(
  baseEquipmentData.weapons as WeaponItem[],
  "base",
);

export const equipmentData = {
  ...baseEquipmentData,
  armors: stampedBaseArmors,
  weapons: stampedBaseWeapons,
};
export const tablesData = baseTablesData;

const compareNamesFr = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, "fr", { sensitivity: "base" });

export const PEOPLES: PeopleData[] = [
  ...stampBookSource(basePeoplesData as PeopleData[], "base"),
].sort(compareNamesFr);

export const PROFILES: ProfileData[] = [
  ...stampBookSource(baseProfilesData as ProfileData[], "base"),
].sort(compareNamesFr);

export const PATHS: PathData[] = [
  ...stampBookSource(basePathsRacialData as PathData[], "base"),
  ...stampBookSource(basePathsProfileData as PathData[], "base"),
  ...stampBookSource(basePathsPrestigeData as PathData[], "base"),
  ...stampBookSource(basePathsMageData as PathData[], "base"),
];

export const ARMORS = stampedBaseArmors;
export const WEAPONS = stampedBaseWeapons;
export const ADVENTURER_KIT = baseEquipmentData.startingAdventurerKit;
export const ADVENTURER_GEAR =
  (baseEquipmentData as { adventurerGear?: AdventurerGearItem[] })
    .adventurerGear ?? [];
export const PROFILE_FAMILIES = baseTablesData.profileFamilies as Record<
  ProfileFamily,
  ProfileFamilyRules
>;

// O(1) Precomputed Maps & Slices
export const PEOPLES_MAP = new Map<string, PeopleData>(
  PEOPLES.map((p) => [p.id, p]),
);
export const PROFILES_MAP = new Map<string, ProfileData>(
  PROFILES.map((p) => [p.id, p]),
);
export const PATHS_MAP = new Map<string, PathData>(PATHS.map((p) => [p.id, p]));
export const PATH_RANKS_MAP = new Map<string, Map<number, ActionRank>>(
  PATHS.map((p) => [p.id, new Map(p.ranks.map((r) => [r.rank, r]))]),
);
export const DOMAIN_PATHS: PathData[] = PATHS.filter(
  (p) => p.type === "domain",
);
export const ARMORS_MAP = new Map<string, ArmorItem>(
  ARMORS.map((a) => [a.id, a]),
);
export const WEAPONS_MAP = new Map<string, WeaponItem>(
  WEAPONS.map((w) => [w.id, w]),
);

export function getPeopleById(id: string): PeopleData | undefined {
  return PEOPLES_MAP.get(id);
}

export function getProfileById(id: string): ProfileData | undefined {
  return PROFILES_MAP.get(id);
}

export function getPathById(id: string): PathData | undefined {
  return PATHS_MAP.get(id);
}

export function getArmorById(id: string): ArmorItem | undefined {
  return ARMORS_MAP.get(id);
}

export function getWeaponById(id: string): WeaponItem | undefined {
  return WEAPONS_MAP.get(id);
}

export const DEITIES: DeityData[] = [
  ...stampBookSource(baseDeitiesData as DeityData[], "base"),
];

const loadedBooks = new Set<BookSource>(["base"]);
const refreshListeners = new Set<() => void>();
const subscribers = new Set<() => void>();
let compendiumVersion = 0;

export function registerCompendiumRefreshListener(listener: () => void): void {
  refreshListeners.add(listener);
}

export function subscribeCompendium(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function getCompendiumVersion(): number {
  return compendiumVersion;
}

export function isCompendiumBookLoaded(book: BookSource): boolean {
  return loadedBooks.has(book);
}

export function mergeCompendiumPack(
  book: ExtensionBookId,
  pack: CompendiumBookPack,
): boolean {
  if (loadedBooks.has(book)) return false;

  if (pack.peoples && pack.peoples.length > 0) {
    const stamped = stampBookSource(pack.peoples, book);
    for (const item of stamped) {
      if (!PEOPLES_MAP.has(item.id)) {
        PEOPLES.push(item);
        PEOPLES_MAP.set(item.id, item);
      }
    }
    PEOPLES.sort(compareNamesFr);
  }

  if (pack.profiles && pack.profiles.length > 0) {
    const stamped = stampBookSource(pack.profiles, book);
    for (const item of stamped) {
      if (!PROFILES_MAP.has(item.id)) {
        PROFILES.push(item);
        PROFILES_MAP.set(item.id, item);
      }
    }
    PROFILES.sort(compareNamesFr);
  }

  if (pack.paths && pack.paths.length > 0) {
    const stamped = stampBookSource(pack.paths, book);
    for (const item of stamped) {
      if (!PATHS_MAP.has(item.id)) {
        PATHS.push(item);
        PATHS_MAP.set(item.id, item);
        PATH_RANKS_MAP.set(
          item.id,
          new Map(item.ranks.map((r) => [r.rank, r])),
        );
        if (item.type === "domain") {
          DOMAIN_PATHS.push(item);
        }
      }
    }
  }

  if (pack.deities && pack.deities.length > 0) {
    const stamped = stampBookSource(pack.deities, book);
    for (const item of stamped) {
      const nameKey = item.name.toLowerCase();
      if (!DEITIES_MAP.has(nameKey)) {
        DEITIES.push(item);
        DEITIES_MAP.set(nameKey, item);
        if (item.domainPathId) {
          DOMAIN_PATHS_MAP.set(item.domainPathId, item);
        }
      }
    }
  }

  if (pack.armors && pack.armors.length > 0) {
    const stamped = stampBookSource(pack.armors, book);
    for (const item of stamped) {
      if (!ARMORS_MAP.has(item.id)) {
        ARMORS.push(item);
        ARMORS_MAP.set(item.id, item);
      }
    }
  }

  if (pack.weapons && pack.weapons.length > 0) {
    const stamped = stampBookSource(pack.weapons, book);
    for (const item of stamped) {
      if (!WEAPONS_MAP.has(item.id)) {
        WEAPONS.push(item);
        WEAPONS_MAP.set(item.id, item);
      }
    }
  }

  loadedBooks.add(book);
  for (const refresh of refreshListeners) {
    refresh();
  }
  compendiumVersion += 1;
  for (const notify of subscribers) {
    notify();
  }
  return true;
}

export const DEITIES_MAP = new Map<string, DeityData>(
  DEITIES.map((d) => [d.name.toLowerCase(), d]),
);

export const DOMAIN_PATHS_MAP = new Map<string, DeityData>(
  DEITIES.filter((d) => Boolean(d.domainPathId)).map((d) => [
    d.domainPathId as string,
    d,
  ]),
);

export function isDomainPath(pathId: string): boolean {
  return getPathById(pathId)?.type === "domain";
}

export function getDomainPaths(): PathData[] {
  return DOMAIN_PATHS;
}

export function getDeityByDomainPathId(pathId: string): DeityData | undefined {
  return DOMAIN_PATHS_MAP.get(pathId);
}

export function getDeityByName(name: string): DeityData | undefined {
  return DEITIES_MAP.get(name.trim().toLowerCase());
}

export function getDomainPathForDeity(deityName: string): PathData | undefined {
  const deity = getDeityByName(deityName);
  if (!deity?.domainPathId) return undefined;
  return getPathById(deity.domainPathId);
}

export const STAT_NAMES: Record<StatCode, string> = {
  FOR: "Force",
  AGI: "Agilité",
  CON: "Constitution",
  PER: "Perception",
  INT: "Intelligence",
  VOL: "Volonté",
  CHA: "Charisme",
};

export const ALL_STAT_CODES: StatCode[] = [
  "FOR",
  "AGI",
  "CON",
  "PER",
  "INT",
  "VOL",
  "CHA",
];

export interface ExpertProfessionPreset {
  id: string;
  label: string;
  talentSummary: string;
}

export const EXPERT_PROFESSION_PRESETS: readonly ExpertProfessionPreset[] = [
  {
    id: "Boulanger",
    label: "Boulanger",
    talentSummary:
      "Boulanger : fabrique 1 pain de voyage/rang par aventure (1 pain/jour rend 1 DR).",
  },
  {
    id: "Forgeron",
    label: "Forgeron",
    talentSummary:
      "Forgeron : affûte une arme à chaque récupération rapide (+1 plage de critique jusqu'à la fin du prochain combat).",
  },
  {
    id: "Peintre",
    label: "Peintre",
    talentSummary:
      "Peintre : 1/jour peint une illusion silencieuse sur une surface solide (1 L par m²).",
  },
  {
    id: "Sculpteur",
    label: "Sculpteur",
    talentSummary:
      "Sculpteur : 1/combat lance un ciseau/marteau à 10 m en action gratuite [1d4° + AGI DM].",
  },
  {
    id: "Marchand",
    label: "Marchand",
    talentSummary:
      "Marchand : obtient 1 objet exotique ou peu courant au choix par aventure.",
  },
  {
    id: "Caravanier",
    label: "Caravanier",
    talentSummary:
      "Caravanier : effectue une période de marche forcée sans pénalité chaque jour.",
  },
] as const;

export function getEligibleSecondePeauArmors(peopleId?: string): ArmorItem[] {
  return ARMORS.filter((a) => {
    if (a.type !== "armor" || a.id === "plaque-complete") return false;
    if (a.restrictedToPeopleIds && a.restrictedToPeopleIds.length > 0) {
      return Boolean(peopleId && a.restrictedToPeopleIds.includes(peopleId));
    }
    return true;
  });
}

export function getEffectivePeopleDisplayName(
  char: { peopleId: string; wildElfAlias?: boolean | null },
  people?: PeopleData | null,
): string {
  if (char.peopleId === "elfe-sylvain" && char.wildElfAlias) {
    return "Elfe sauvage";
  }
  return people?.name || char.peopleId;
}
