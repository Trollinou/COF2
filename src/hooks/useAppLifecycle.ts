import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { commands } from '../bindings';
import type { CharacterSheet } from '../types/cof2';

const STORAGE_KEY = 'cof2_active_character';

export type MenuActionType = 'new' | 'load' | 'save' | 'print' | 'options';

export const PLACEHOLDER_CHARACTER: CharacterSheet = {
  id: 'init',
  version: '1.0.0',
  updatedAt: '',
  creationCompleted: true,
  name: '',
  playerName: '',
  sex: '',
  age: '',
  height: '',
  weight: '',
  physicalTraits: '',
  languages: [],
  secondaryTalents: [],
  background: '',
  ideal: '',
  flaw: '',
  notes: '',
  peopleId: 'humain',
  profileId: 'arquebusier',
  level: 1,
  baseStats: { FOR: 0, AGI: 0, CON: 0, PER: 0, INT: 0, VOL: 0, CHA: 0 },
  racialStatChoices: [],
  racialStatModifiers: { FOR: 0, AGI: 0, CON: 0, PER: 0, INT: 0, VOL: 0, CHA: 0 },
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
  coins: { pa: 0, pc: 0, po: 0 },
};

interface UseAppLifecycleParams {
  character: CharacterSheet;
  resetCharacter: (fresh: CharacterSheet) => void;
  onInitialTab: (tab: 'sheet' | 'wizard') => void;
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

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      let initial: CharacterSheet | null = null;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const res = await commands.validateCharacter(saved);
          if (res.status === 'ok') {
            initial = res.data.character;
          }
        }
      } catch {
        // Fallback below
      }
      if (!initial) {
        try {
          initial = await commands.createDefaultCharacter();
        } catch (err) {
          if (!cancelled) {
            setHydrationError(
              err instanceof Error && err.message
                ? err.message
                : 'Impossible d’initialiser le moteur COF2.',
            );
            setIsHydrated(true);
          }
          return;
        }
      }
      if (!cancelled && initial) {
        resetCharacter(initial);
        onInitialTabRef.current(
          initial.creationCompleted === false ? 'wizard' : 'sheet',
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
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(character));
      } catch (e) {
        console.warn('LocalStorage save failed', e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [isHydrated, hydrationError, character]);

  // Listen to native Tauri menu bar events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;

    listen<MenuActionType>('menu-action', (event) => {
      const handler = menuHandlersRef.current[event.payload];
      if (handler) handler();
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error('[App] Failed to attach menu-action listener:', err);
        }
      });

    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, []);

  return { isHydrated, hydrationError };
}
