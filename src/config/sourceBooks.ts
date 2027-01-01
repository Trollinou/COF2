import type { ExtensionBookId, MagicSetting } from "../bindings";
import type { BookSource } from "../types/cof2";

export type { ExtensionBookId, MagicSetting };
export type ExtensionSource = Exclude<BookSource, "base">;

export type AtlasRuleId =
  | "pointBuy"
  | "optionalPaths"
  | "variableStartingAge"
  | "evilDeities"
  | "historicalPaths";

export type CompagnonRuleId =
  "peoples" | "profiles" | "prestigePaths" | "priestDomains";

export type CouronneRuleId = "peoples";

export interface ContentBookMeta {
  id: BookSource;
  label: string;
  requiresBookCheck: boolean;
}

export const CONTENT_BOOKS: readonly ContentBookMeta[] = [
  { id: "base", label: "Livre de base", requiresBookCheck: false },
  { id: "compagnon", label: "Compagnon", requiresBookCheck: true },
  { id: "atlas", label: "Atlas", requiresBookCheck: true },
  { id: "couronne", label: "Couronne", requiresBookCheck: true },
] as const;

export interface ExtensionBookMeta {
  id: ExtensionSource;
  label: string;
  description: string;
  contentSummary: string;
  badgeClass: string;
}

export const EXTENSION_BOOKS: readonly ExtensionBookMeta[] = [
  {
    id: "compagnon",
    label: "Compagnon",
    description:
      "Peuples, profils et options de voies issus du Compagnon COF2.",
    contentSummary:
      "17 peuples, 5 profils, voie propre du Demi-elfe et Voies de Domaine du Prêtre",
    badgeClass: "bg-amber-900/50 text-amber-300 border-amber-700/60",
  },
  {
    id: "couronne",
    label: "Couronne",
    description:
      "Peuples et voies raciales issus de Couronne, guide de la cité franche.",
    contentSummary: "Automaton et 5 peuples de la cité franche",
    badgeClass: "bg-teal-900/50 text-teal-300 border-teal-700/60",
  },
] as const;

export interface AtlasRuleMeta {
  id: AtlasRuleId;
  label: string;
  description: string;
}

export const ATLAS_RULES: readonly AtlasRuleMeta[] = [
  {
    id: "pointBuy",
    label: "Méthode par achat (caractéristiques)",
    description:
      "Permet de répartir les caractéristiques par budget de 7 points (valeurs de -1 à +4) à l'Étape 3.",
  },
  {
    id: "optionalPaths",
    label: "Voies supplémentaires de profil",
    description:
      "Débloque les voies alternatives de l'Atlas (Magicien, Sorcier, Prêtre maléfique) à l'Étape 4.",
  },
  {
    id: "variableStartingAge",
    label: "Âge de départ variable",
    description:
      "Ajuste les caractéristiques, ressources et points de capacité de départ selon la catégorie d'âge (Très jeune, Jeune, Mûr, Vénérable).",
  },
  {
    id: "evilDeities",
    label: "Divinités maléfiques ou discrètes",
    description:
      "Débloque les 20 nouvelles divinités maléfiques ou discrètes de l'Atlas (et reclasse Hellion et Méphistère) pour les prêtres spécialistes (Étape 4).",
  },
  {
    id: "historicalPaths",
    label: "Voies d'historique",
    description:
      "Remplace une voie de profil à la création par une voie d'origine géographique et une voie professionnelle (1 PC/rang, sans limite de rang).",
  },
] as const;

export interface CompagnonRuleMeta {
  id: CompagnonRuleId;
  label: string;
  description: string;
}

export const COMPAGNON_RULES: readonly CompagnonRuleMeta[] = [
  {
    id: "peoples",
    label: "Peuples",
    description:
      "Débloque les 17 peuples du Compagnon (Étape 1) ainsi que la voie propre du Demi-elfe (Étape 4).",
  },
  {
    id: "profiles",
    label: "Profils",
    description:
      "Débloque les 5 profils du Compagnon (Caravanier, Chamane, Parangon, Primaliste, Psionique) à la création et en hybridation.",
  },
  {
    id: "prestigePaths",
    label: "Voies de prestige",
    description:
      "Débloque les voies de prestige issues du Compagnon (Voie de l'entité, Voie des mutations) lors des montées de niveau.",
  },
  {
    id: "priestDomains",
    label: "Voies de domaines de prêtre",
    description:
      "Débloque les Voies de Domaine du Prêtre spécialiste (32 divinités de base) à l'Étape 4.",
  },
] as const;

export interface CouronneRuleMeta {
  id: CouronneRuleId;
  label: string;
  description: string;
}

export const COURONNE_RULES: readonly CouronneRuleMeta[] = [
  {
    id: "peoples",
    label: "Peuples de Couronne",
    description:
      "Débloque l'Automaton et les variantes de peuples de Couronne, ainsi que la voie alternative du Kobold si le Compagnon est actif.",
  },
] as const;

export interface BaseRulesOptions {
  shieldOverflowCritRd: boolean;
  brulepeste: boolean;
  brulepesteThresholdOverride: number | null;
}

export interface AppOptions {
  baseRules: BaseRulesOptions;
  atlasRules: Record<AtlasRuleId, boolean> & { magicSetting: MagicSetting };
  compagnonRules: Record<CompagnonRuleId, boolean>;
  couronneRules: Record<CouronneRuleId, boolean>;
}

export const DEFAULT_APP_OPTIONS: AppOptions = {
  baseRules: {
    shieldOverflowCritRd: false,
    brulepeste: false,
    brulepesteThresholdOverride: null,
  },
  atlasRules: {
    pointBuy: false,
    optionalPaths: false,
    variableStartingAge: false,
    evilDeities: false,
    historicalPaths: false,
    magicSetting: "classic",
  },
  compagnonRules: {
    peoples: false,
    profiles: false,
    prestigePaths: false,
    priestDomains: false,
  },
  couronneRules: {
    peoples: false,
  },
};

export const APP_OPTIONS_STORAGE_KEY = "cof2_app_options";
export const BOOK_UNLOCKS_STORAGE_KEY = "cof2_unlocked_books";

export type UnlockedBooks = Record<ExtensionBookId, boolean>;

export const DEFAULT_UNLOCKED_BOOKS: UnlockedBooks = {
  atlas: false,
  compagnon: false,
  couronne: false,
};

export function parseUnlockedBooks(raw: string | null): UnlockedBooks {
  if (!raw) {
    return { ...DEFAULT_UNLOCKED_BOOKS };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_UNLOCKED_BOOKS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      atlas: record.atlas === true,
      compagnon: record.compagnon === true,
      couronne: record.couronne === true,
    };
  } catch {
    return { ...DEFAULT_UNLOCKED_BOOKS };
  }
}

export function sanitizeOptionsForUnlocks(
  options: AppOptions,
  unlockedBooks: UnlockedBooks,
): AppOptions {
  return {
    baseRules: { ...options.baseRules },
    atlasRules: unlockedBooks.atlas
      ? { ...options.atlasRules }
      : { ...DEFAULT_APP_OPTIONS.atlasRules },
    compagnonRules: unlockedBooks.compagnon
      ? { ...options.compagnonRules }
      : { ...DEFAULT_APP_OPTIONS.compagnonRules },
    couronneRules: unlockedBooks.couronne
      ? { ...options.couronneRules }
      : { ...DEFAULT_APP_OPTIONS.couronneRules },
  };
}

export function mergeUnlockedBooks(
  a: UnlockedBooks,
  b: UnlockedBooks,
): UnlockedBooks {
  return {
    atlas: a.atlas || b.atlas,
    compagnon: a.compagnon || b.compagnon,
    couronne: a.couronne || b.couronne,
  };
}

const EXTENSION_BOOK_LABELS: Record<ExtensionBookId, string> = {
  atlas: "Atlas",
  compagnon: "Compagnon",
  couronne: "Couronne",
};

export function getExtensionBookLabel(book: ExtensionBookId): string {
  return EXTENSION_BOOK_LABELS[book];
}

function parseMagicSetting(raw: unknown): MagicSetting {
  if (raw === "high_fantasy" || raw === "low_fantasy") return raw;
  return "classic";
}

export function parseAppOptions(raw: string | null): AppOptions {
  const createDefault = (): AppOptions => ({
    baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
    atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
    compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
    couronneRules: { ...DEFAULT_APP_OPTIONS.couronneRules },
  });

  if (!raw) {
    return createDefault();
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return createDefault();
    }

    const record = parsed as Record<string, unknown>;
    const rawBase =
      record.baseRules && typeof record.baseRules === "object"
        ? (record.baseRules as Record<string, unknown>)
        : {};
    const rawAtlas =
      record.atlasRules && typeof record.atlasRules === "object"
        ? (record.atlasRules as Record<string, unknown>)
        : {};

    let compagnonRules: Record<CompagnonRuleId, boolean>;
    if (record.compagnonRules && typeof record.compagnonRules === "object") {
      const rawCompagnon = record.compagnonRules as Record<string, unknown>;
      compagnonRules = {
        peoples: rawCompagnon.peoples === true,
        profiles: rawCompagnon.profiles === true,
        prestigePaths: rawCompagnon.prestigePaths === true,
        priestDomains: rawCompagnon.priestDomains === true,
      };
    } else if (
      Array.isArray(record.enabledExtensions) &&
      record.enabledExtensions.includes("compagnon")
    ) {
      compagnonRules = {
        peoples: true,
        profiles: true,
        prestigePaths: true,
        priestDomains: true,
      };
    } else {
      compagnonRules = { ...DEFAULT_APP_OPTIONS.compagnonRules };
    }

    const rawCouronne =
      record.couronneRules && typeof record.couronneRules === "object"
        ? (record.couronneRules as Record<string, unknown>)
        : {};
    const couronneRules: Record<CouronneRuleId, boolean> = {
      peoples: rawCouronne.peoples === true,
    };

    const rawThreshold = rawBase.brulepesteThresholdOverride;
    const brulepesteThresholdOverride =
      typeof rawThreshold === "number" &&
      Number.isFinite(rawThreshold) &&
      rawThreshold >= 0
        ? Math.floor(rawThreshold)
        : null;

    return {
      baseRules: {
        shieldOverflowCritRd: rawBase.shieldOverflowCritRd === true,
        brulepeste: rawBase.brulepeste === true,
        brulepesteThresholdOverride,
      },
      atlasRules: {
        pointBuy: rawAtlas.pointBuy === true,
        optionalPaths: rawAtlas.optionalPaths === true,
        variableStartingAge: rawAtlas.variableStartingAge === true,
        evilDeities: rawAtlas.evilDeities === true,
        historicalPaths: rawAtlas.historicalPaths === true,
        magicSetting: parseMagicSetting(rawAtlas.magicSetting),
      },
      compagnonRules,
      couronneRules,
    };
  } catch {
    return createDefault();
  }
}

export function isBookSourceEnabled(
  source: BookSource,
  enabledBooks: Partial<Record<ExtensionSource, boolean>>,
): boolean {
  if (source === "base") return true;
  return enabledBooks[source] === true;
}

export function getExtensionMeta(
  source: BookSource,
): ExtensionBookMeta | undefined {
  if (source === "base") return undefined;
  return EXTENSION_BOOKS.find((b) => b.id === source);
}

export function countActiveOptions(options: AppOptions): number {
  const baseCount =
    (options.baseRules.shieldOverflowCritRd ? 1 : 0) +
    (options.baseRules.brulepeste ? 1 : 0);
  const atlasCount =
    ATLAS_RULES.filter((r) => options.atlasRules[r.id]).length +
    (options.atlasRules.magicSetting !== "classic" ? 1 : 0);
  const compagnonCount = Object.values(options.compagnonRules).filter(
    Boolean,
  ).length;
  const couronneCount = Object.values(options.couronneRules).filter(
    Boolean,
  ).length;
  return baseCount + atlasCount + compagnonCount + couronneCount;
}

export function formatActiveSourcesSummary(options: AppOptions): string {
  const activeAtlasCount =
    ATLAS_RULES.filter((r) => options.atlasRules[r.id]).length +
    (options.atlasRules.magicSetting !== "classic" ? 1 : 0);
  const activeCompagnonCount = Object.values(options.compagnonRules).filter(
    Boolean,
  ).length;
  const activeCouronneCount = Object.values(options.couronneRules).filter(
    Boolean,
  ).length;
  if (
    activeAtlasCount === 0 &&
    activeCompagnonCount === 0 &&
    activeCouronneCount === 0
  ) {
    return "Livre de Base";
  }

  const parts = ["Base"];
  if (activeAtlasCount > 0) {
    parts.push(
      activeAtlasCount === ATLAS_RULES.length + 1
        ? "Atlas"
        : `Atlas (${activeAtlasCount}/${ATLAS_RULES.length + 1})`,
    );
  }
  if (activeCompagnonCount > 0) {
    parts.push(
      activeCompagnonCount === COMPAGNON_RULES.length
        ? "Compagnon"
        : `Compagnon (${activeCompagnonCount}/${COMPAGNON_RULES.length})`,
    );
  }
  if (activeCouronneCount > 0) {
    parts.push(
      activeCouronneCount === COURONNE_RULES.length
        ? "Couronne"
        : `Couronne (${activeCouronneCount}/${COURONNE_RULES.length})`,
    );
  }
  return parts.join(" + ");
}
