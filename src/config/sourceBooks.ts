import type { BookSource } from '../types/cof2';

export type ExtensionSource = Exclude<BookSource, 'base'>;

export type AtlasRuleId =
  | 'pointBuy'
  | 'optionalPaths'
  | 'variableStartingAge'
  | 'evilDeities';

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
] as const;

export interface AppOptions {
  enabledExtensions: ExtensionSource[];
  atlasRules: Record<AtlasRuleId, boolean>;
}

export const DEFAULT_APP_OPTIONS: AppOptions = {
  enabledExtensions: [],
  atlasRules: {
    pointBuy: false,
    optionalPaths: false,
    variableStartingAge: false,
    evilDeities: false,
  },
};

export const APP_OPTIONS_STORAGE_KEY = 'cof2_app_options';

const VALID_EXTENSION_IDS = new Set<string>(EXTENSION_BOOKS.map((b) => b.id));

export function parseAppOptions(raw: string | null): AppOptions {
  if (!raw) {
    return {
      enabledExtensions: [],
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        enabledExtensions: [],
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      };
    }

    const record = parsed as Record<string, unknown>;
    const rawExtensions = Array.isArray(record.enabledExtensions)
      ? record.enabledExtensions
      : [];
    const seen = new Set<ExtensionSource>();
    const enabledExtensions: ExtensionSource[] = [];
    for (const item of rawExtensions) {
      if (typeof item === 'string' && VALID_EXTENSION_IDS.has(item)) {
        const ext = item as ExtensionSource;
        if (!seen.has(ext)) {
          seen.add(ext);
          enabledExtensions.push(ext);
        }
      }
    }

    const rawAtlas =
      record.atlasRules && typeof record.atlasRules === 'object'
        ? (record.atlasRules as Record<string, unknown>)
        : {};

    return {
      enabledExtensions,
      atlasRules: {
        pointBuy: rawAtlas.pointBuy === true,
        optionalPaths: rawAtlas.optionalPaths === true,
        variableStartingAge: rawAtlas.variableStartingAge === true,
        evilDeities: rawAtlas.evilDeities === true,
      },
    };
  } catch {
    return {
      enabledExtensions: [],
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
    };
  }
}

export function isSourceEnabled(
  source: BookSource,
  enabledExtensions: readonly ExtensionSource[],
): boolean {
  return source === 'base' || enabledExtensions.includes(source);
}

export function getExtensionMeta(
  source: BookSource,
): ExtensionBookMeta | undefined {
  if (source === 'base') return undefined;
  return EXTENSION_BOOKS.find((b) => b.id === source);
}

export function countActiveOptions(options: AppOptions): number {
  const atlasCount = Object.values(options.atlasRules).filter(Boolean).length;
  return options.enabledExtensions.length + atlasCount;
}

export function formatActiveSourcesSummary(options: AppOptions): string {
  const activeAtlasCount = Object.values(options.atlasRules).filter(
    Boolean,
  ).length;
  if (options.enabledExtensions.length === 0 && activeAtlasCount === 0) {
    return 'Livre de Base';
  }

  const extLabels = options.enabledExtensions
    .map((id) => getExtensionMeta(id)?.label)
    .filter((label): label is string => Boolean(label));

  const parts = ['Base', ...extLabels];
  if (activeAtlasCount > 0) {
    parts.push(`Atlas (${activeAtlasCount})`);
  }
  return parts.join(' + ');
}
