import { listen } from "@tauri-apps/api/event";
import { type ExtensionBookId, commands } from "../bindings";
import { mergeCompendiumPack } from "../engine/compendium/data";
import { ATLAS_PACK } from "../engine/compendium/packs/atlas";
import { COMPAGNON_PACK } from "../engine/compendium/packs/compagnon";
import { COURONNE_PACK } from "../engine/compendium/packs/couronne";
import type { MenuActionType, PlatformAdapter } from "./types";

// Sur Desktop (et dans Vitest), tous les packs restent embarqués hors-ligne dès le démarrage.
mergeCompendiumPack("compagnon", COMPAGNON_PACK);
mergeCompendiumPack("atlas", ATLAS_PACK);
mergeCompendiumPack("couronne", COURONNE_PACK);

export const isDesktop = true;
export { commands };

export async function ensureBookPacksLoaded(
  _books: readonly ExtensionBookId[],
): Promise<void> {}

/**
 * S'abonne aux événements de la barre de menus native Tauri.
 */
export function subscribeMenuActions(
  handler: (action: MenuActionType) => void,
): () => void {
  let unlisten: (() => void) | undefined;
  let disposed = false;

  listen<MenuActionType>("menu-action", (event) => {
    handler(event.payload);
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
        console.error("[Platform] Failed to attach menu-action listener:", err);
      }
    });

  return () => {
    disposed = true;
    if (unlisten) unlisten();
  };
}

export const platform: PlatformAdapter = {
  isDesktop,
  commands,
  ensureBookPacksLoaded,
  subscribeMenuActions,
};
