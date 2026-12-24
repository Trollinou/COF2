import { listen } from "@tauri-apps/api/event";
import { commands } from "../bindings";
import type { MenuActionType, PlatformAdapter } from "./types";

export const isDesktop = true;
export { commands };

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
  subscribeMenuActions,
};
