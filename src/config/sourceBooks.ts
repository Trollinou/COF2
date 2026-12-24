import type { ExtensionBookId } from '../bindings';
import type { BookSource } from '../types/cof2';

export type { ExtensionBookId };
export type ExtensionSource = Exclude<BookSource, 'base'>;

export type AtlasRuleId =
  | 'pointBuy'
  | 'optionalPaths'
  | 'variableStartingAge'
  | 'evilDeities'
  | 'historicalPaths';

export type CompagnonRuleId =
  | 'peoples'
  | 'profiles'
  | 'prestigePaths'
  | 'priestDomains';

export interface ExtensionBookMeta {
  id: ExtensionSource;
  label: string;
  description: string;
  contentSummary: string;
  badgeClass: string;
}

export const EXTENSION_BOOKS: readonly ExtensionBookMeta[] = [
  {
    id: 'compagnon',
    label: 'Compagnon',
    description: 'Peuples, profils et options de voies issus du Compagnon COF2.',
    contentSummary:
      '17 peuples, 5 profils, voie propre du Demi-elfe et Voies de Domaine du Prêtre',
    badgeClass: 'bg-amber-900/50 text-amber-300 border-amber-700/60',
  },
] as const;

export interface AtlasRuleMeta {
  id: AtlasRuleId;
  label: string;
  description: string;
}

export const ATLAS_RULES: readonly AtlasRuleMeta[] = [
  {
    id: 'pointBuy',
    label: 'Méthode par achat (caractéristiques)',
    description:
      "Permet de répartir les caractéristiques par budget de 7 points (valeurs de -1 à +4) à l'Étape 3.",
  },
  {
    id: 'optionalPaths',
    label: 'Voies supplémentaires de profil',
    description:
      "Débloque les voies alternatives de l'Atlas (Magicien, Sorcier, Prêtre maléfique) à l'Étape 4.",
  },
  {
    id: 'variableStartingAge',
    label: 'Âge de départ variable',
    description:
      "Ajuste les caractéristiques, ressources et points de capacité de départ selon la catégorie d'âge (Très jeune, Jeune, Mûr, Vénérable).",
  },
  {
    id: 'evilDeities',
    label: 'Divinités maléfiques ou discrètes',
    description:
      "Débloque les 21 divinités maléfiques ou discrètes de l'Atlas pour les prêtres spécialistes (Étape 4).",
  },
  {
    id: 'historicalPaths',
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
    id: 'peoples',
    label: 'Peuples',
    description:
      "Débloque les 17 peuples du Compagnon (Étape 1) ainsi que la voie propre du Demi-elfe (Étape 4).",
  },
  {
    id: 'profiles',
    label: 'Profils',
    description:
      'Débloque les 5 profils du Compagnon (Caravanier, Chamane, Parangon, Primaliste, Psionique) à la création et en hybridation.',
  },
  {
    id: 'prestigePaths',
    label: 'Voies de prestige',
    description:
      "Débloque les voies de prestige issues du Compagnon (Voie de l'entité, Voie des mutations) lors des montées de niveau.",
  },
  {
    id: 'priestDomains',
    label: 'Voies de domaines de prêtre',
    description:
      "Débloque les Voies de Domaine du Prêtre spécialiste (31 divinités de base et Méphistère) à l'Étape 4.",
  },
] as const;

export interface AppOptions {
  atlasRules: Record<AtlasRuleId, boolean>;
  compagnonRules: Record<CompagnonRuleId, boolean>;
}

export const DEFAULT_APP_OPTIONS: AppOptions = {
  atlasRules: {
    pointBuy: false,
    optionalPaths: false,
    variableStartingAge: false,
    evilDeities: false,
    historicalPaths: false,
  },
  compagnonRules: {
    peoples: false,
    profiles: false,
    prestigePaths: false,
    priestDomains: false,
  },
};

export const APP_OPTIONS_STORAGE_KEY = 'cof2_app_options';
export const BOOK_UNLOCKS_STORAGE_KEY = 'cof2_unlocked_books';

export type UnlockedBooks = Record<ExtensionBookId, boolean>;

export const DEFAULT_UNLOCKED_BOOKS: UnlockedBooks = {
  atlas: false,
  compagnon: false,
};

export function parseUnlockedBooks(raw: string | null): UnlockedBooks {
  if (!raw) {
    return { ...DEFAULT_UNLOCKED_BOOKS };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_UNLOCKED_BOOKS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      atlas: record.atlas === true,
      compagnon: record.compagnon === true,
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
    atlasRules: unlockedBooks.atlas
      ? { ...options.atlasRules }
      : { ...DEFAULT_APP_OPTIONS.atlasRules },
    compagnonRules: unlockedBooks.compagnon
      ? { ...options.compagnonRules }
      : { ...DEFAULT_APP_OPTIONS.compagnonRules },
  };
}

export function getExtensionBookLabel(book: ExtensionBookId): string {
  return book === 'atlas' ? 'Atlas' : 'Compagnon';
}

export function parseAppOptions(raw: string | null): AppOptions {
  const createDefault = (): AppOptions => ({
    atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
    compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
  });

  if (!raw) {
    return createDefault();
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return createDefault();
    }

    const record = parsed as Record<string, unknown>;
    const rawAtlas =
      record.atlasRules && typeof record.atlasRules === 'object'
        ? (record.atlasRules as Record<string, unknown>)
        : {};

    let compagnonRules: Record<CompagnonRuleId, boolean>;
    if (record.compagnonRules && typeof record.compagnonRules === 'object') {
      const rawCompagnon = record.compagnonRules as Record<string, unknown>;
      compagnonRules = {
        peoples: rawCompagnon.peoples === true,
        profiles: rawCompagnon.profiles === true,
        prestigePaths: rawCompagnon.prestigePaths === true,
        priestDomains: rawCompagnon.priestDomains === true,
      };
    } else if (
      Array.isArray(record.enabledExtensions) &&
      record.enabledExtensions.includes('compagnon')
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

    return {
      atlasRules: {
        pointBuy: rawAtlas.pointBuy === true,
        optionalPaths: rawAtlas.optionalPaths === true,
        variableStartingAge: rawAtlas.variableStartingAge === true,
        evilDeities: rawAtlas.evilDeities === true,
        historicalPaths: rawAtlas.historicalPaths === true,
      },
      compagnonRules,
    };
  } catch {
    return createDefault();
  }
}

export function isBookSourceEnabled(
  source: BookSource,
  isCompagnonOptionEnabled: boolean,
): boolean {
  return source === 'base' || isCompagnonOptionEnabled;
}

export function getExtensionMeta(
  source: BookSource,
): ExtensionBookMeta | undefined {
  if (source === 'base') return undefined;
  return EXTENSION_BOOKS.find((b) => b.id === source);
}

export function countActiveOptions(options: AppOptions): number {
  const atlasCount = Object.values(options.atlasRules).filter(Boolean).length;
  const compagnonCount = Object.values(options.compagnonRules).filter(
    Boolean,
  ).length;
  return atlasCount + compagnonCount;
}

export function formatActiveSourcesSummary(options: AppOptions): string {
  const activeAtlasCount = Object.values(options.atlasRules).filter(
    Boolean,
  ).length;
  const activeCompagnonCount = Object.values(options.compagnonRules).filter(
    Boolean,
  ).length;
  if (activeAtlasCount === 0 && activeCompagnonCount === 0) {
    return 'Livre de Base';
  }

  const parts = ['Base'];
  if (activeAtlasCount > 0) {
    parts.push(
      activeAtlasCount === ATLAS_RULES.length
        ? 'Atlas'
        : `Atlas (${activeAtlasCount}/${ATLAS_RULES.length})`,
    );
  }
  if (activeCompagnonCount > 0) {
    parts.push(
      activeCompagnonCount === COMPAGNON_RULES.length
        ? 'Compagnon'
        : `Compagnon (${activeCompagnonCount}/${COMPAGNON_RULES.length})`,
    );
  }
  return parts.join(' + ');
}
