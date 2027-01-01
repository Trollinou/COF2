import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { AppOptions } from "../config/sourceBooks";
import { subscribeCompendium } from "../engine/compendium/data";
import { useCompendiumVersion } from "../engine/compendium/useCompendiumVersion";
import { computeSheetAsync } from "../engine/rustBridge";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  MagicRulesConfig,
} from "../types/cof2";

const MAX_COMPUTED_CACHE = 8;
const computedSheetCache = new Map<string, ComputedCharacterStats>();
const inFlightComputations = new Map<string, Promise<ComputedCharacterStats>>();

subscribeCompendium(() => {
  computedSheetCache.clear();
  inFlightComputations.clear();
});

type NonMechanicalKey =
  | "editor"
  | "version"
  | "updatedAt"
  | "creationCompleted"
  | "name"
  | "playerName"
  | "portrait"
  | "sex"
  | "height"
  | "weight"
  | "physicalTraits"
  | "background"
  | "ideal"
  | "flaw"
  | "notes"
  | "currentHp"
  | "currentDr"
  | "currentPc"
  | "currentPm"
  | "inventory"
  | "coins";

const NON_MECHANICAL_KEYS: ReadonlySet<string> = new Set<NonMechanicalKey>([
  "editor",
  "version",
  "updatedAt",
  "creationCompleted",
  "name",
  "playerName",
  "portrait",
  "sex",
  "height",
  "weight",
  "physicalTraits",
  "background",
  "ideal",
  "flaw",
  "notes",
  "currentHp",
  "currentDr",
  "currentPc",
  "currentPm",
  "inventory",
  "coins",
]);

const OPTIONAL_BOOLEAN_KEYS: ReadonlySet<string> = new Set([
  "isHybrid",
  "halfHpPending",
  "useHistoricalPaths",
  "wildElfAlias",
]);

const OPTIONAL_ARRAY_KEYS: ReadonlySet<string> = new Set([
  "magicItems",
  "progressionHistory",
]);

const OPTIONAL_RECORD_KEYS: ReadonlySet<string> = new Set([
  "armorCustomizations",
]);

const OPTIONAL_NULLABLE_KEYS: readonly string[] = [
  "startingAgeCategory",
  "veryYoungBonus",
  "profileFamily",
  "secondaryProfileId",
  "statArrayPreset",
  "humanDiversity",
  "equippedArmorId",
  "equippedShieldId",
  "equippedArmorCustom",
  "equippedShieldCustom",
  "magicRules",
  "deity",
  "divineAbilityReplacedPathId",
  "expertProfession",
  "expertSpecialTalent",
];

function normalizeMechanicalValue(key: string, value: unknown): unknown {
  if (OPTIONAL_BOOLEAN_KEYS.has(key)) {
    return Boolean(value);
  }
  if (OPTIONAL_ARRAY_KEYS.has(key)) {
    return value ?? [];
  }
  if (OPTIONAL_RECORD_KEYS.has(key)) {
    return value ?? {};
  }
  return value === undefined ? null : value;
}

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const ordered: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    const prop = (value as Record<string, unknown>)[key];
    if (prop !== undefined) {
      ordered[key] = canonicalizeValue(prop);
    }
  }
  return ordered;
}

function serializeMechanicalFields(c: CharacterSheet): string {
  const normalized: Record<string, unknown> = {};

  for (const key of OPTIONAL_BOOLEAN_KEYS) {
    normalized[key] = false;
  }
  for (const key of OPTIONAL_ARRAY_KEYS) {
    normalized[key] = [];
  }
  for (const key of OPTIONAL_RECORD_KEYS) {
    normalized[key] = {};
  }
  for (const key of OPTIONAL_NULLABLE_KEYS) {
    normalized[key] = null;
  }

  for (const [key, value] of Object.entries(c)) {
    if (NON_MECHANICAL_KEYS.has(key)) continue;
    normalized[key] = normalizeMechanicalValue(key, value);
  }

  return JSON.stringify(canonicalizeValue(normalized));
}

export function getMechanicalFingerprint(c: CharacterSheet): string {
  return serializeMechanicalFields(c);
}

function setCachedComputedSheet(
  key: string,
  sheet: ComputedCharacterStats,
): void {
  if (computedSheetCache.has(key)) {
    computedSheetCache.delete(key);
  } else if (computedSheetCache.size >= MAX_COMPUTED_CACHE) {
    const oldestKey = computedSheetCache.keys().next().value;
    if (oldestKey !== undefined) {
      computedSheetCache.delete(oldestKey);
    }
  }
  computedSheetCache.set(key, sheet);
}

function getCachedComputedSheet(
  key: string,
): ComputedCharacterStats | undefined {
  const cached = computedSheetCache.get(key);
  if (!cached) return undefined;
  // Refresh LRU order
  computedSheetCache.delete(key);
  computedSheetCache.set(key, cached);
  return cached;
}

/**
 * Pré-alimente le cache de fiches calculées depuis un retour IPC Rust déjà complet
 * (ex: chargement de fichier, montée de niveau, rétrogradation).
 */
export function seedComputedSheetCache(
  sheet: ComputedCharacterStats | null | undefined,
): void {
  if (!sheet?.record) return;
  const key = getMechanicalFingerprint(sheet.record);
  setCachedComputedSheet(key, sheet);
}

/**
 * Vide le cache mémoire de fiches calculées et les promesses en cours (utile pour les tests unitaires).
 */
export function clearComputedSheetCache(): void {
  computedSheetCache.clear();
  inFlightComputations.clear();
}

/**
 * Récupère une fiche calculée en réutilisant le cache LRU ou la promesse en cours pour une même empreinte mécanique.
 */
export function fetchComputedSheetDeduplicated(
  mechanicalKey: string,
  payload: CharacterSheet,
  fetcher: (
    character: CharacterSheet,
  ) => Promise<ComputedCharacterStats> = computeSheetAsync,
): Promise<ComputedCharacterStats> {
  const cached = getCachedComputedSheet(mechanicalKey);
  if (cached) {
    return Promise.resolve(cached);
  }
  const inFlight = inFlightComputations.get(mechanicalKey);
  if (inFlight) {
    return inFlight;
  }
  const promise = fetcher(payload)
    .then((computed) => {
      setCachedComputedSheet(mechanicalKey, computed);
      return computed;
    })
    .finally(() => {
      if (inFlightComputations.get(mechanicalKey) === promise) {
        inFlightComputations.delete(mechanicalKey);
      }
    });
  inFlightComputations.set(mechanicalKey, promise);
  return promise;
}

/**
 * Sélectionne strictement le résultat correspondant à l'empreinte mécanique courante afin d'éviter de fusionner des stats obsolètes.
 */
export function selectComputedSheetResult(params: {
  character: CharacterSheet;
  mechanicalKey: string;
  cachedHit: ComputedCharacterStats | null;
  rustStats: { key: string; data: ComputedCharacterStats } | null;
  keepPreviousData?: boolean;
}): ComputedCharacterStats | null {
  const {
    character,
    mechanicalKey,
    cachedHit,
    rustStats,
    keepPreviousData = false,
  } = params;
  const activeStats =
    cachedHit ??
    (rustStats && (rustStats.key === mechanicalKey || keepPreviousData)
      ? rustStats.data
      : null);

  if (!activeStats || activeStats.record.id !== character.id) {
    return null;
  }

  return {
    ...activeStats,
    record: {
      ...character,
      weapons: activeStats.record.weapons,
    },
  };
}

function resolveEffectiveMagicRules(
  charRules: CharacterSheet["magicRules"],
  appOptions?: AppOptions,
): MagicRulesConfig | null {
  if (!appOptions) {
    return charRules ?? null;
  }
  const setting =
    charRules?.setting && charRules.setting !== "classic"
      ? charRules.setting
      : appOptions.atlasRules.magicSetting;
  return {
    setting,
    shieldOverflowCritRd:
      appOptions.baseRules.shieldOverflowCritRd ||
      Boolean(charRules?.shieldOverflowCritRd),
    brulepeste:
      appOptions.baseRules.brulepeste || Boolean(charRules?.brulepeste),
    brulepesteThresholdOverride:
      appOptions.baseRules.brulepesteThresholdOverride ??
      charRules?.brulepesteThresholdOverride ??
      null,
  };
}

/**
 * Hook React calculant les statistiques dérivées exclusivement via le moteur Rust (`cof2-core`).
 * Ne déclenche un appel IPC que lorsque les champs mécaniques du personnage changent et qu'ils sont absents du cache LRU.
 */
export function useComputedSheet(
  character: CharacterSheet,
  appOptions?: AppOptions,
  enabled = true,
  keepPreviousData = false,
): ComputedCharacterStats | null {
  const compendiumVersion = useCompendiumVersion();
  const effectiveMagicRules = useMemo(
    () =>
      enabled
        ? resolveEffectiveMagicRules(character.magicRules, appOptions)
        : character.magicRules,
    [enabled, character.magicRules, appOptions],
  );

  const effectiveCharacter = useMemo(
    () =>
      enabled ? { ...character, magicRules: effectiveMagicRules } : character,
    [enabled, character, effectiveMagicRules],
  );

  const mechanicalKey = useMemo(
    () =>
      enabled
        ? `${compendiumVersion}:${getMechanicalFingerprint(effectiveCharacter)}`
        : "",
    [enabled, compendiumVersion, effectiveCharacter],
  );

  const cachedHit = enabled
    ? (computedSheetCache.get(mechanicalKey) ?? null)
    : null;

  const [rustStats, setRustStats] = useState<{
    key: string;
    data: ComputedCharacterStats;
  } | null>(() => (cachedHit ? { key: mechanicalKey, data: cachedHit } : null));

  const latestPayloadRef = useRef(effectiveCharacter);
  latestPayloadRef.current = effectiveCharacter;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const cached = getCachedComputedSheet(mechanicalKey);
    if (cached) {
      setRustStats((prev) =>
        prev?.key === mechanicalKey && prev.data === cached
          ? prev
          : { key: mechanicalKey, data: cached },
      );
      return;
    }

    let cancelled = false;
    fetchComputedSheetDeduplicated(mechanicalKey, latestPayloadRef.current)
      .then((computed) => {
        if (cancelled) return;
        startTransition(() => {
          setRustStats({ key: mechanicalKey, data: computed });
        });
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error("[useComputedSheet] computeSheetAsync error:", err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mechanicalKey, enabled]);

  return useMemo(() => {
    if (!enabled) {
      return null;
    }
    return selectComputedSheetResult({
      character,
      mechanicalKey,
      cachedHit,
      rustStats,
      keepPreviousData,
    });
  }, [
    enabled,
    cachedHit,
    rustStats,
    character,
    mechanicalKey,
    keepPreviousData,
  ]);
}
