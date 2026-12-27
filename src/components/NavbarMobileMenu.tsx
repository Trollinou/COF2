import type React from "react";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardCopy,
  FileDown,
  FolderOpen,
  Menu,
  PlusCircle,
  Redo2,
  Settings,
  Undo2,
  X,
} from "lucide-react";

interface NavbarMobileMenuProps {
  onNewCharacter: () => void;
  onLoad: () => void;
  onSave: () => void;
  onCopyJson?: () => void;
  isJsonCopied?: boolean;
  onOpenOptions?: () => void;
  activeOptionsCount?: number;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  isCreationCompleted?: boolean;
  isDirty?: boolean;
}

export const NavbarMobileMenu: React.FC<NavbarMobileMenuProps> = ({
  onNewCharacter,
  onLoad,
  onSave,
  onCopyJson,
  isJsonCopied = false,
  onOpenOptions,
  activeOptionsCount = 0,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  isCreationCompleted = true,
  isDirty = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const runAndClose = (action: () => void) => {
    action();
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="Ouvrir le menu des actions"
        title="Actions, fichiers et options"
        className="relative flex items-center justify-center w-8 h-8 rounded-md bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 hover:border-stone-700 transition"
      >
        {isOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        {(isDirty || activeOptionsCount > 0) && !isOpen && (
          <span
            className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
              isDirty ? "bg-amber-400" : "bg-amber-500/80"
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Actions, fichiers et options"
          className="absolute right-0 top-full mt-2 w-64 rounded-lg bg-stone-950 border border-stone-800 shadow-2xl p-1.5 z-50"
        >
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => onUndo && runAndClose(onUndo)}
              disabled={!canUndo || !onUndo}
              className="flex items-center justify-center gap-1.5 h-8 px-2 rounded-md text-xs font-medium text-stone-300 hover:text-stone-100 hover:bg-stone-800 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>Annuler</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => onRedo && runAndClose(onRedo)}
              disabled={!canRedo || !onRedo}
              className="flex items-center justify-center gap-1.5 h-8 px-2 rounded-md text-xs font-medium text-stone-300 hover:text-stone-100 hover:bg-stone-800 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Redo2 className="w-3.5 h-3.5 shrink-0" />
              <span>Rétablir</span>
            </button>
          </div>

          <div className="my-1 h-px bg-stone-800" />

          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => runAndClose(onNewCharacter)}
              className="flex items-center gap-2 h-8 px-2.5 rounded-md text-xs font-medium text-stone-200 hover:bg-stone-800 transition text-left"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0 text-stone-400" />
              <span>Nouveau</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => runAndClose(onLoad)}
              className="flex items-center gap-2 h-8 px-2.5 rounded-md text-xs font-medium text-stone-200 hover:bg-stone-800 transition text-left"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-stone-400" />
              <span>Ouvrir</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => runAndClose(onSave)}
              className={`flex items-center justify-between gap-2 h-8 px-2.5 rounded-md text-xs transition text-left ${
                isDirty
                  ? "font-bold bg-amber-600 hover:bg-amber-500 text-stone-950"
                  : "font-medium text-stone-200 hover:bg-stone-800"
              }`}
            >
              <span className="flex items-center gap-2">
                <FileDown
                  className={`w-3.5 h-3.5 shrink-0 ${isDirty ? "text-stone-950" : "text-stone-400"}`}
                />
                <span>Sauver</span>
              </span>
              {isDirty && (
                <span className="text-[10px] font-semibold bg-stone-950/20 px-1.5 py-0.5 rounded-sm">
                  Modifié
                </span>
              )}
            </button>

            {onCopyJson && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onCopyJson)}
                disabled={!isCreationCompleted}
                className={`flex items-center gap-2 h-8 px-2.5 rounded-md text-xs font-medium transition text-left disabled:opacity-40 disabled:cursor-not-allowed ${
                  isJsonCopied
                    ? "bg-emerald-950/80 text-emerald-300"
                    : "text-stone-200 hover:bg-stone-800"
                }`}
              >
                {isJsonCopied ? (
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5 shrink-0 text-stone-400" />
                )}
                <span className="truncate">Copier le JSON (sans portrait)</span>
              </button>
            )}

            {onOpenOptions && (
              <>
                <div className="my-1 h-px bg-stone-800" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAndClose(onOpenOptions)}
                  className="flex items-center justify-between gap-2 h-8 px-2.5 rounded-md text-xs font-medium text-stone-200 hover:bg-stone-800 transition text-left"
                >
                  <span className="flex items-center gap-2">
                    <Settings className="w-3.5 h-3.5 shrink-0 text-stone-400" />
                    <span>Options &amp; Extensions</span>
                  </span>
                  {activeOptionsCount > 0 && (
                    <span className="text-[10px] font-mono font-bold bg-amber-950 text-amber-300 border border-amber-800/60 px-1.5 py-0.5 rounded-sm">
                      {activeOptionsCount}
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
