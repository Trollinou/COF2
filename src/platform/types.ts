export type PlatformCommands = typeof import("../bindings").commands;

export type MenuActionType =
  | "new"
  | "load"
  | "save"
  | "copy-json"
  | "print"
  | "options";

export interface PlatformAdapter {
  readonly isDesktop: boolean;
  readonly commands: PlatformCommands;
  subscribeMenuActions(handler: (action: MenuActionType) => void): () => void;
}
