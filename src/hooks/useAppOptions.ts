import { commands, ensureBookPacksLoaded } from "@platform";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  APP_OPTIONS_STORAGE_KEY,
  type AppOptions,
  type AtlasRuleId,
  BOOK_UNLOCKS_STORAGE_KEY,
  type BaseRulesOptions,
  type CompagnonRuleId,
  type CouronneRuleId,
  DEFAULT_APP_OPTIONS,
  DEFAULT_UNLOCKED_BOOKS,
  type ExtensionBookId,
  type MagicSetting,
  type UnlockedBooks,
  mergeUnlockedBooks,
  parseAppOptions,
  parseUnlockedBooks,
  sanitizeOptionsForUnlocks,
} from "../config/sourceBooks";

const DEV_UNLOCKED_BOOKS: UnlockedBooks = {
  atlas: true,
  compagnon: true,
  couronne: true,
};
const IS_DEV_BOOKS_UNLOCKED =
  import.meta.env.DEV && import.meta.env.VITE_DEV_UNLOCK_BOOKS === "true";

function readStoredUnlockedBooks(): UnlockedBooks {
  try {
    return parseUnlockedBooks(localStorage.getItem(BOOK_UNLOCKS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_UNLOCKED_BOOKS };
  }
}

function persistUnlockedBooksToLocalStorage(next: UnlockedBooks): void {
  const merged = mergeUnlockedBooks(readStoredUnlockedBooks(), next);
  if (!merged.atlas && !merged.compagnon && !merged.couronne) return;
  try {
    localStorage.setItem(BOOK_UNLOCKS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function useAppOptions() {
  const [rawOptions, setRawOptions] = useState<AppOptions>(() => {
    try {
      return parseAppOptions(localStorage.getItem(APP_OPTIONS_STORAGE_KEY));
    } catch {
      return {
        baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
        compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
        couronneRules: { ...DEFAULT_APP_OPTIONS.couronneRules },
      };
    }
  });

  const [persistedUnlockedBooks, setPersistedUnlockedBooks] =
    useState<UnlockedBooks>(readStoredUnlockedBooks);

  useEffect(() => {
    try {
      localStorage.setItem(APP_OPTIONS_STORAGE_KEY, JSON.stringify(rawOptions));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [rawOptions]);

  // Hydrate de façon monotone (jamais true -> false) depuis la plateforme (lecture seule côté disque Desktop).
  useEffect(() => {
    if (IS_DEV_BOOKS_UNLOCKED) return;
    let cancelled = false;
    commands
      .getUnlockedBooks()
      .then((stored) => {
        if (cancelled) return;
        const merged = mergeUnlockedBooks(readStoredUnlockedBooks(), stored);
        if (merged.atlas || merged.compagnon || merged.couronne) {
          persistUnlockedBooksToLocalStorage(merged);
          const toLoad: ExtensionBookId[] = [];
          if (merged.atlas) toLoad.push("atlas");
          if (merged.compagnon) toLoad.push("compagnon");
          if (merged.couronne) toLoad.push("couronne");
          void ensureBookPacksLoaded(toLoad).catch(() => {});
        }
        setPersistedUnlockedBooks((prev) => {
          const next = mergeUnlockedBooks(prev, merged);
          if (
            next.atlas === prev.atlas &&
            next.compagnon === prev.compagnon &&
            next.couronne === prev.couronne
          ) {
            return prev;
          }
          return next;
        });
      })
      .catch(() => {
        // Ignore platform read failures and rely on localStorage state.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronisation temps réel entre onglets navigateur (merge monotone uniquement).
  useEffect(() => {
    if (IS_DEV_BOOKS_UNLOCKED) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== BOOK_UNLOCKS_STORAGE_KEY || !event.newValue) return;
      const incoming = parseUnlockedBooks(event.newValue);
      const toLoad: ExtensionBookId[] = [];
      if (incoming.atlas) toLoad.push("atlas");
      if (incoming.compagnon) toLoad.push("compagnon");
      if (incoming.couronne) toLoad.push("couronne");
      if (toLoad.length > 0) {
        void ensureBookPacksLoaded(toLoad).catch(() => {});
      }
      setPersistedUnlockedBooks((prev) => {
        const next = mergeUnlockedBooks(prev, incoming);
        if (
          next.atlas === prev.atlas &&
          next.compagnon === prev.compagnon &&
          next.couronne === prev.couronne
        ) {
          return prev;
        }
        return next;
      });
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const unlockedBooks = IS_DEV_BOOKS_UNLOCKED
    ? DEV_UNLOCKED_BOOKS
    : persistedUnlockedBooks;

  const options = useMemo(
    () => sanitizeOptionsForUnlocks(rawOptions, unlockedBooks),
    [rawOptions, unlockedBooks],
  );

  const unlockBook = useCallback((book: ExtensionBookId) => {
    const next = mergeUnlockedBooks(readStoredUnlockedBooks(), {
      atlas: book === "atlas",
      compagnon: book === "compagnon",
      couronne: book === "couronne",
    });
    if (!IS_DEV_BOOKS_UNLOCKED) {
      persistUnlockedBooksToLocalStorage(next);
    }
    setPersistedUnlockedBooks((prev) => mergeUnlockedBooks(prev, next));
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

  const toggleCouronneRule = useCallback(
    (rule: CouronneRuleId) => {
      if (!unlockedBooks.couronne) return;
      setRawOptions((prev) => ({
        ...prev,
        couronneRules: {
          ...prev.couronneRules,
          [rule]: !prev.couronneRules[rule],
        },
      }));
    },
    [unlockedBooks.couronne],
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
          magicSetting: enabled ? prev.atlasRules.magicSetting : "classic",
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

  const setAllCouronneRules = useCallback(
    (enabled: boolean) => {
      if (!unlockedBooks.couronne) return;
      setRawOptions((prev) => ({
        ...prev,
        couronneRules: {
          peoples: enabled,
        },
      }));
    },
    [unlockedBooks.couronne],
  );

  const isAtlasRuleEnabled = useCallback(
    (rule: AtlasRuleId) => options.atlasRules[rule],
    [options.atlasRules],
  );

  const isCompagnonRuleEnabled = useCallback(
    (rule: CompagnonRuleId) => options.compagnonRules[rule],
    [options.compagnonRules],
  );

  const isCouronneRuleEnabled = useCallback(
    (rule: CouronneRuleId) => options.couronneRules[rule],
    [options.couronneRules],
  );

  const resetOptions = useCallback(() => {
    setRawOptions({
      baseRules: { ...DEFAULT_APP_OPTIONS.baseRules },
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
      couronneRules: { ...DEFAULT_APP_OPTIONS.couronneRules },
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
    toggleCouronneRule,
    setAllAtlasRules,
    setAllCompagnonRules,
    setAllCouronneRules,
    isAtlasRuleEnabled,
    isCompagnonRuleEnabled,
    isCouronneRuleEnabled,
    resetOptions,
  };
}
