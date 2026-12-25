import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APP_OPTIONS_STORAGE_KEY,
  type AppOptions,
  type AtlasRuleId,
  BOOK_UNLOCKS_STORAGE_KEY,
  type BaseRulesOptions,
  type CompagnonRuleId,
  DEFAULT_APP_OPTIONS,
  DEFAULT_UNLOCKED_BOOKS,
  type ExtensionBookId,
  type MagicSetting,
  type UnlockedBooks,
  parseAppOptions,
  parseUnlockedBooks,
  sanitizeOptionsForUnlocks,
} from '../config/sourceBooks';

const DEV_UNLOCKED_BOOKS: UnlockedBooks = { atlas: true, compagnon: true };
const IS_DEV_BOOKS_UNLOCKED =
  import.meta.env.DEV && import.meta.env.VITE_DEV_UNLOCK_BOOKS === 'true';

export function useAppOptions() {
  const [rawOptions, setRawOptions] = useState<AppOptions>(() => {
    try {
      return parseAppOptions(localStorage.getItem(APP_OPTIONS_STORAGE_KEY));
    } catch {
      return {
        baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
        compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
      };
    }
  });

  const [persistedUnlockedBooks, setPersistedUnlockedBooks] =
    useState<UnlockedBooks>(() => {
      try {
        return parseUnlockedBooks(
          localStorage.getItem(BOOK_UNLOCKS_STORAGE_KEY),
        );
      } catch {
        return { ...DEFAULT_UNLOCKED_BOOKS };
      }
    });

  useEffect(() => {
    try {
      localStorage.setItem(APP_OPTIONS_STORAGE_KEY, JSON.stringify(rawOptions));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [rawOptions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        BOOK_UNLOCKS_STORAGE_KEY,
        JSON.stringify(persistedUnlockedBooks),
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [persistedUnlockedBooks]);

  const unlockedBooks = IS_DEV_BOOKS_UNLOCKED
    ? DEV_UNLOCKED_BOOKS
    : persistedUnlockedBooks;

  const options = useMemo(
    () => sanitizeOptionsForUnlocks(rawOptions, unlockedBooks),
    [rawOptions, unlockedBooks],
  );

  const unlockBook = useCallback((book: ExtensionBookId) => {
    setPersistedUnlockedBooks((prev) => ({
      ...prev,
      [book]: true,
    }));
  }, []);

  const toggleAtlasRule = useCallback(
    (rule: AtlasRuleId) => {
      if (!unlockedBooks.atlas) return;
      setRawOptions((prev) => ({
        ...prev,
        atlasRules: {
          ...prev.atlasRules,
          [rule]: !prev.atlasRules[rule],
        },
      }));
    },
    [unlockedBooks.atlas],
  );

  const toggleCompagnonRule = useCallback(
    (rule: CompagnonRuleId) => {
      if (!unlockedBooks.compagnon) return;
      setRawOptions((prev) => ({
        ...prev,
        compagnonRules: {
          ...prev.compagnonRules,
          [rule]: !prev.compagnonRules[rule],
        },
      }));
    },
    [unlockedBooks.compagnon],
  );

  const updateBaseRules = useCallback((patch: Partial<BaseRulesOptions>) => {
    setRawOptions((prev) => ({
      ...prev,
      baseRules: {
        ...prev.baseRules,
        ...patch,
      },
    }));
  }, []);

  const setMagicSetting = useCallback(
    (setting: MagicSetting) => {
      if (!unlockedBooks.atlas) return;
      setRawOptions((prev) => ({
        ...prev,
        atlasRules: {
          ...prev.atlasRules,
          magicSetting: setting,
        },
      }));
    },
    [unlockedBooks.atlas],
  );

  const setAllAtlasRules = useCallback(
    (enabled: boolean) => {
      if (!unlockedBooks.atlas) return;
      setRawOptions((prev) => ({
        ...prev,
        atlasRules: {
          pointBuy: enabled,
          optionalPaths: enabled,
          variableStartingAge: enabled,
          evilDeities: enabled,
          historicalPaths: enabled,
          magicSetting: enabled ? prev.atlasRules.magicSetting : 'classic',
        },
      }));
    },
    [unlockedBooks.atlas],
  );

  const setAllCompagnonRules = useCallback(
    (enabled: boolean) => {
      if (!unlockedBooks.compagnon) return;
      setRawOptions((prev) => ({
        ...prev,
        compagnonRules: {
          peoples: enabled,
          profiles: enabled,
          prestigePaths: enabled,
          priestDomains: enabled,
        },
      }));
    },
    [unlockedBooks.compagnon],
  );

  const isAtlasRuleEnabled = useCallback(
    (rule: AtlasRuleId) => options.atlasRules[rule],
    [options.atlasRules],
  );

  const isCompagnonRuleEnabled = useCallback(
    (rule: CompagnonRuleId) => options.compagnonRules[rule],
    [options.compagnonRules],
  );

  const resetOptions = useCallback(() => {
    setRawOptions({
      baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
    });
  }, []);

  return {
    options,
    unlockedBooks,
    unlockBook,
    updateBaseRules,
    setMagicSetting,
    toggleAtlasRule,
    toggleCompagnonRule,
    setAllAtlasRules,
    setAllCompagnonRules,
    isAtlasRuleEnabled,
    isCompagnonRuleEnabled,
    resetOptions,
  };
}
