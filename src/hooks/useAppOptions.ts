import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APP_OPTIONS_STORAGE_KEY,
  type AppOptions,
  type AtlasRuleId,
  BOOK_UNLOCKS_STORAGE_KEY,
  type CompagnonRuleId,
  DEFAULT_APP_OPTIONS,
  DEFAULT_UNLOCKED_BOOKS,
  type ExtensionBookId,
  type UnlockedBooks,
  parseAppOptions,
  parseUnlockedBooks,
  sanitizeOptionsForUnlocks,
} from '../config/sourceBooks';

export function useAppOptions() {
  const [rawOptions, setRawOptions] = useState<AppOptions>(() => {
    try {
      return parseAppOptions(localStorage.getItem(APP_OPTIONS_STORAGE_KEY));
    } catch {
      return {
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
        compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
      };
    }
  });

  const [unlockedBooks, setUnlockedBooks] = useState<UnlockedBooks>(() => {
    try {
      return parseUnlockedBooks(localStorage.getItem(BOOK_UNLOCKS_STORAGE_KEY));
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
        JSON.stringify(unlockedBooks),
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [unlockedBooks]);

  const options = useMemo(
    () => sanitizeOptionsForUnlocks(rawOptions, unlockedBooks),
    [rawOptions, unlockedBooks],
  );

  const unlockBook = useCallback((book: ExtensionBookId) => {
    setUnlockedBooks((prev) => ({
      ...prev,
      [book]: true,
    }));
  }, []);

  const lockBook = useCallback((book: ExtensionBookId) => {
    setUnlockedBooks((prev) => ({
      ...prev,
      [book]: false,
    }));
    setRawOptions((prev) =>
      book === 'atlas'
        ? { ...prev, atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules } }
        : {
            ...prev,
            compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
          },
    );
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
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
    });
  }, []);

  return {
    options,
    unlockedBooks,
    unlockBook,
    lockBook,
    toggleAtlasRule,
    toggleCompagnonRule,
    setAllAtlasRules,
    setAllCompagnonRules,
    isAtlasRuleEnabled,
    isCompagnonRuleEnabled,
    resetOptions,
  };
}
