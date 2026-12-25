import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { AppOptions } from "../config/sourceBooks";
import { computeSheetAsync } from "../engine/rustBridge";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  MagicRulesConfig,
} from "../types/cof2";

const MAX_COMPUTED_CACHE = 8;
const computedSheetCache = new Map<string, ComputedCharacterStats>();

interface MechanicalFingerprintInput {
  id: string;
  age: string;
  startingAgeCategory?: CharacterSheet["startingAgeCategory"];
  veryYoungBonus?: CharacterSheet["veryYoungBonus"];
  peopleId: string;
  profileId: string;
  profileFamily?: CharacterSheet["profileFamily"];
  isHybrid?: boolean | null;
  secondaryProfileId?: string | null;
  level: number;
  baseStats: CharacterSheet["baseStats"];
  statArrayPreset?: string | null;
  racialStatChoices: CharacterSheet["racialStatChoices"];
  racialStatModifiers: CharacterSheet["racialStatModifiers"];
  manualStatBonuses: CharacterSheet["manualStatBonuses"];
  selectedPathIds: CharacterSheet["selectedPathIds"];
  acquiredAbilities: CharacterSheet["acquiredAbilities"];
  pathRankChoices: CharacterSheet["pathRankChoices"];
  externalAbilityChoices: CharacterSheet["externalAbilityChoices"];
  humanDiversity?: CharacterSheet["humanDiversity"];
  maxHpBonus: number;
  levelUpHpGains: CharacterSheet["levelUpHpGains"];
  halfHpPending?: boolean | null;
  equippedArmorId?: string | null;
  equippedShieldId?: string | null;
  equippedArmorCustom?: CharacterSheet["equippedArmorCustom"];
  equippedShieldCustom?: CharacterSheet["equippedShieldCustom"];
  armorCustomizations?: CharacterSheet["armorCustomizations"];
  weapons: CharacterSheet["weapons"];
  magicItems?: CharacterSheet["magicItems"];
  magicRules?: CharacterSheet["magicRules"];
  languages: CharacterSheet["languages"];
  secondaryTalents: CharacterSheet["secondaryTalents"];
  deity?: string | null;
  divineAbilityReplacedPathId?: string | null;
  useHistoricalPaths?: boolean | null;
  wildElfAlias?: boolean | null;
  expertProfession?: string | null;
  expertSpecialTalent?: string | null;
}

function serializeMechanicalFields(c: MechanicalFingerprintInput): string {
  return JSON.stringify({
    id: c.id,
    age: c.age,
    startingAgeCategory: c.startingAgeCategory ?? null,
    veryYoungBonus: c.veryYoungBonus ?? null,
    peopleId: c.peopleId,
    profileId: c.profileId,
    profileFamily: c.profileFamily ?? null,
    isHybrid: Boolean(c.isHybrid),
    secondaryProfileId: c.secondaryProfileId ?? null,
    level: c.level,
    baseStats: c.baseStats,
    statArrayPreset: c.statArrayPreset ?? null,
    racialStatChoices: c.racialStatChoices,
    racialStatModifiers: c.racialStatModifiers,
    manualStatBonuses: c.manualStatBonuses,
    selectedPathIds: c.selectedPathIds,
    acquiredAbilities: c.acquiredAbilities,
    pathRankChoices: c.pathRankChoices,
    externalAbilityChoices: c.externalAbilityChoices,
    humanDiversity: c.humanDiversity ?? null,
    maxHpBonus: c.maxHpBonus,
    levelUpHpGains: c.levelUpHpGains,
    halfHpPending: Boolean(c.halfHpPending),
    equippedArmorId: c.equippedArmorId ?? null,
    equippedShieldId: c.equippedShieldId ?? null,
    equippedArmorCustom: c.equippedArmorCustom ?? null,
    equippedShieldCustom: c.equippedShieldCustom ?? null,
    armorCustomizations: c.armorCustomizations ?? {},
    weapons: c.weapons,
    magicItems: c.magicItems ?? [],
    magicRules: c.magicRules ?? null,
    languages: c.languages,
    secondaryTalents: c.secondaryTalents,
    deity: c.deity ?? null,
    divineAbilityReplacedPathId: c.divineAbilityReplacedPathId ?? null,
    useHistoricalPaths: Boolean(c.useHistoricalPaths),
    wildElfAlias: Boolean(c.wildElfAlias),
    expertProfession: c.expertProfession ?? null,
    expertSpecialTalent: c.expertSpecialTalent ?? null,
  });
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
 * Vide le cache mémoire de fiches calculées (utile pour les tests unitaires).
 */
export function clearComputedSheetCache(): void {
  computedSheetCache.clear();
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
): ComputedCharacterStats | null {
  const {
    id,
    age,
    startingAgeCategory,
    veryYoungBonus,
    peopleId,
    profileId,
    profileFamily,
    isHybrid,
    secondaryProfileId,
    level,
    baseStats,
    statArrayPreset,
    racialStatChoices,
    racialStatModifiers,
    manualStatBonuses,
    selectedPathIds,
    acquiredAbilities,
    pathRankChoices,
    externalAbilityChoices,
    humanDiversity,
    maxHpBonus,
    levelUpHpGains,
    halfHpPending,
    equippedArmorId,
    equippedShieldId,
    equippedArmorCustom,
    equippedShieldCustom,
    armorCustomizations,
    weapons,
    magicItems,
    magicRules,
    languages,
    secondaryTalents,
    deity,
    divineAbilityReplacedPathId,
    useHistoricalPaths,
    wildElfAlias,
    expertProfession,
    expertSpecialTalent,
  } = character;

  const effectiveMagicRules = useMemo(
    () => resolveEffectiveMagicRules(magicRules, appOptions),
    [magicRules, appOptions],
  );

  const mechanicalKey = useMemo(
    () =>
      serializeMechanicalFields({
        id,
        age,
        startingAgeCategory,
        veryYoungBonus,
        peopleId,
        profileId,
        profileFamily,
        isHybrid,
        secondaryProfileId,
        level,
        baseStats,
        statArrayPreset,
        racialStatChoices,
        racialStatModifiers,
        manualStatBonuses,
        selectedPathIds,
        acquiredAbilities,
        pathRankChoices,
        externalAbilityChoices,
        humanDiversity,
        maxHpBonus,
        levelUpHpGains,
        halfHpPending,
        equippedArmorId,
        equippedShieldId,
        equippedArmorCustom,
        equippedShieldCustom,
        armorCustomizations,
        weapons,
        magicItems,
        magicRules: effectiveMagicRules,
        languages,
        secondaryTalents,
        deity,
        divineAbilityReplacedPathId,
        useHistoricalPaths,
        wildElfAlias,
        expertProfession,
        expertSpecialTalent,
      }),
    [
      id,
      age,
      startingAgeCategory,
      veryYoungBonus,
      peopleId,
      profileId,
      profileFamily,
      isHybrid,
      secondaryProfileId,
      level,
      baseStats,
      statArrayPreset,
      racialStatChoices,
      racialStatModifiers,
      manualStatBonuses,
      selectedPathIds,
      acquiredAbilities,
      pathRankChoices,
      externalAbilityChoices,
      humanDiversity,
      maxHpBonus,
      levelUpHpGains,
      halfHpPending,
      equippedArmorId,
      equippedShieldId,
      equippedArmorCustom,
      equippedShieldCustom,
      armorCustomizations,
      weapons,
      magicItems,
      effectiveMagicRules,
      languages,
      secondaryTalents,
      deity,
      divineAbilityReplacedPathId,
      useHistoricalPaths,
      wildElfAlias,
      expertProfession,
      expertSpecialTalent,
    ],
  );

  const cachedHit = computedSheetCache.get(mechanicalKey) ?? null;

  const [rustStats, setRustStats] = useState<{
    key: string;
    data: ComputedCharacterStats;
  } | null>(() => (cachedHit ? { key: mechanicalKey, data: cachedHit } : null));

  const latestCharacterRef = useRef(character);
  latestCharacterRef.current = character;
  const latestMagicRulesRef = useRef(effectiveMagicRules);
  latestMagicRulesRef.current = effectiveMagicRules;

  useEffect(() => {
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
    const payload: CharacterSheet = latestMagicRulesRef.current
      ? { ...latestCharacterRef.current, magicRules: latestMagicRulesRef.current }
      : latestCharacterRef.current;
    computeSheetAsync(payload)
      .then((computed) => {
        if (cancelled) return;
        setCachedComputedSheet(mechanicalKey, computed);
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
  }, [mechanicalKey]);

  return useMemo(() => {
    const activeStats =
      cachedHit ??
      (rustStats && rustStats.data.record.id === character.id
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
  }, [cachedHit, rustStats, character]);
}
