import {
  commands,
  ensureBookPacksLoaded,
  subscribeMenuActions,
} from "@platform";
import { useEffect, useRef, useState } from "react";
import {
  BOOK_UNLOCKS_STORAGE_KEY,
  type ExtensionBookId,
  parseUnlockedBooks,
} from "../config/sourceBooks";
import { detectRequiredBooksFromRawJson } from "../engine/compendium/manifest";
import type { CharacterSheet } from "../types/cof2";

const STORAGE_KEY = "cof2_active_character";

export type { MenuActionType } from "../platform/types";
import type { MenuActionType } from "../platform/types";

export const PLACEHOLDER_CHARACTER: CharacterSheet = {
  id: "init",
  editor: "Le Grimoire d'Osgild",
  version: "1.0.0",
  updatedAt: "",
  creationCompleted: true,
  name: "",
  playerName: "",
  sex: "",
  age: "",
  height: "",
  weight: "",
  physicalTraits: "",
  languages: [],
  secondaryTalents: [],
  background: "",
  ideal: "",
  flaw: "",
  notes: "",
  peopleId: "humain",
  profileId: "arquebusier",
  level: 1,
  baseStats: { FOR: 0, AGI: 0, CON: 0, PER: 0, INT: 0, VOL: 0, CHA: 0 },
  racialStatChoices: [],
  racialStatModifiers: {
    FOR: 0,
    AGI: 0,
    CON: 0,
    PER: 0,
    INT: 0,
    VOL: 0,
    CHA: 0,
  },
  manualStatBonuses: { FOR: 0, AGI: 0, CON: 0, PER: 0, INT: 0, VOL: 0, CHA: 0 },
  selectedPathIds: [],
  acquiredAbilities: [],
  pathRankChoices: {},
  externalAbilityChoices: {},
  progressionHistory: [],
  currentHp: 0,
  maxHpBonus: 0,
  levelUpHpGains: [],
  currentDr: 0,
  currentPc: 0,
  currentPm: 0,
  weapons: [],
  inventory: [],
  coins: { pa: 0, pc: 0, po: 0, pp: 0 },
};

interface UseAppLifecycleParams {
  character: CharacterSheet;
  resetCharacter: (fresh: CharacterSheet) => void;
  onInitialTab: (tab: "sheet" | "wizard") => void;
  menuHandlers: Record<MenuActionType, () => void>;
}

/**
 * Gère l'hydratation initiale depuis `localStorage` / Rust, la sauvegarde automatique
 * différée et l'abonnement aux actions de la barre de menus native Tauri.
 */
export function useAppLifecycle({
  character,
  resetCharacter,
  onInitialTab,
  menuHandlers,
}: UseAppLifecycleParams) {
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [hydrationError, setHydrationError] = useState<string | null>(null);

  const onInitialTabRef = useRef(onInitialTab);
  onInitialTabRef.current = onInitialTab;

  const menuHandlersRef = useRef(menuHandlers);
  menuHandlersRef.current = menuHandlers;

  const characterRef = useRef(character);
  characterRef.current = character;

  const lastPersistedRef = useRef<CharacterSheet | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      let initial: CharacterSheet | null = null;
      let shouldClearCorrupted = false;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const booksToLoad = new Set<ExtensionBookId>();
        if (
          import.meta.env.DEV &&
          import.meta.env.VITE_DEV_UNLOCK_BOOKS === "true"
        ) {
          booksToLoad.add("atlas");
          booksToLoad.add("compagnon");
          booksToLoad.add("couronne");
        } else {
          const unlocked = parseUnlockedBooks(
            localStorage.getItem(BOOK_UNLOCKS_STORAGE_KEY),
          );
          if (unlocked.atlas) booksToLoad.add("atlas");
          if (unlocked.compagnon) booksToLoad.add("compagnon");
          if (unlocked.couronne) booksToLoad.add("couronne");
        }
        if (saved) {
          for (const req of detectRequiredBooksFromRawJson(saved)) {
            booksToLoad.add(req);
          }
        }
        if (booksToLoad.size > 0) {
          await ensureBookPacksLoaded(Array.from(booksToLoad));
        }
        if (saved) {
          const res = await commands.validateCharacter(saved);
          if (res.status === "ok" && !res.data.isFatal) {
            initial = res.data.character;
          } else {
            shouldClearCorrupted = true;
          }
        }
      } catch {
        shouldClearCorrupted = true;
      }
      if (shouldClearCorrupted) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore storage removal errors (private mode, quota, etc.)
        }
      }
      if (!initial) {
        try {
          initial = await commands.createDefaultCharacter();
        } catch (err) {
          if (!cancelled) {
            setHydrationError(
              err instanceof Error && err.message
                ? err.message
                : "Impossible d’initialiser le moteur COF2.",
            );
            setIsHydrated(true);
          }
          return;
        }
      }
      if (!cancelled && initial) {
        resetCharacter(initial);
        onInitialTabRef.current(
          initial.creationCompleted === false && initial.level <= 1
            ? "wizard"
            : "sheet",
        );
        setIsHydrated(true);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [resetCharacter]);

  // Debounced auto-save to localStorage
  useEffect(() => {
    if (!isHydrated || hydrationError) return;
    if (lastPersistedRef.current === character) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(character));
        lastPersistedRef.current = character;
      } catch (e) {
        console.warn("LocalStorage save failed", e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [isHydrated, hydrationError, character]);

  // Flush immédiat lors du masquage ou déchargement de la page (F5 / fermeture onglet).
  useEffect(() => {
    if (!isHydrated || hydrationError) return;
    const flushNow = () => {
      const current = characterRef.current;
      if (lastPersistedRef.current === current) return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
        lastPersistedRef.current = current;
      } catch (e) {
        console.warn("LocalStorage flush failed", e);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isHydrated, hydrationError]);

  // Listen to native Tauri menu bar events (no-op in Web mode)
  useEffect(() => {
    return subscribeMenuActions((action) => {
      const handler = menuHandlersRef.current[action];
      if (handler) handler();
    });
  }, []);

  return { isHydrated, hydrationError };
}
