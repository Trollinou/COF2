import type React from "react";
import {
  FileDown,
  FolderOpen,
  PlusCircle,
  TrendingUp,
  Printer,
  Sparkles,
  BookOpen,
  Undo2,
  Redo2,
  Settings,
  ClipboardCopy,
  Check,
} from "lucide-react";
import type { CharacterSheet } from "../types/cof2";
import appLogo from "../assets/icon.png";
import { NavbarMobileMenu } from "./NavbarMobileMenu";

interface NavbarProps {
  character: CharacterSheet;
  activeTab: "wizard" | "sheet" | "pdf";
  setActiveTab: (tab: "wizard" | "sheet" | "pdf") => void;
  onNewCharacter: () => void;
  onSave: () => void;
  onCopyJson?: () => void;
  isJsonCopied?: boolean;
  onLoad: () => void;
  onExportPdf?: () => void;
  onOpenLevelUp: () => void;
  onOpenOptions?: () => void;
  activeOptionsCount?: number;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  isCreationCompleted?: boolean;
  isCharacterLocked?: boolean;
  isDirty?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  character,
  activeTab,
  setActiveTab,
  onNewCharacter,
  onSave,
  onCopyJson,
  isJsonCopied = false,
  onLoad,
  onOpenLevelUp,
  onOpenOptions,
  activeOptionsCount = 0,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  isCreationCompleted = true,
  isCharacterLocked = false,
  isDirty = false,
}) => {
  const isWizardLockedByLevel = character.level > 1;
  const isWizardDisabled =
    isWizardLockedByLevel || (isCreationCompleted && isCharacterLocked);

  return (
    <header className="no-print bg-stone-950/95 backdrop-blur border-b border-stone-800/80 sticky top-0 z-50 select-none">
      <div className="max-w-[1800px] mx-auto px-2.5 sm:px-4 xl:px-6">
        <div className="flex items-center justify-between h-14 gap-1.5 lg:gap-2 xl:gap-3">
          {/* 1. Logo & Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <img
              src={appLogo}
              alt="Le Grimoire d'Osgild"
              className="w-8 h-8 rounded-lg object-cover shadow-md border border-amber-500/40 shrink-0"
            />
            <div className="hidden lg:flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-serif font-bold text-base text-stone-100 tracking-wide">
                Le Grimoire d'Osgild
              </span>
              <span className="hidden xl:inline-flex ml-0.5 text-[10px] bg-amber-950 text-amber-400/90 border border-amber-800/50 px-1.5 py-0.5 rounded-sm font-mono font-medium">
                v{__APP_VERSION__}
              </span>
            </div>
          </div>

          {/* 2. Creation & Progression + 3. Undo / Redo + 4. Views */}
          <div className="flex items-center gap-1.5 lg:gap-2 xl:gap-2.5 shrink-0">
            {/* Creation & Level-Up Group */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("wizard")}
                disabled={isWizardDisabled}
                aria-label="Assistant de Création"
                title={
                  isWizardLockedByLevel
                    ? "L'Assistant de création est réservé au niveau 1 — rétrogradez au niveau 1 via Niveau + pour modifier la création"
                    : isCreationCompleted && isCharacterLocked
                      ? "Ouvrage requis non déverrouillé — impossible de modifier ce personnage"
                      : "Assistant de Création"
                }
                className={`flex items-center justify-center gap-1.5 h-8 px-2 md:px-2.5 rounded-md text-xs whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  activeTab === "wizard"
                    ? "bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-xs border border-indigo-400/70"
                    : "bg-indigo-950/70 hover:bg-indigo-900/90 text-indigo-300 border border-indigo-700/60 shadow-xs font-semibold"
                }`}
              >
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${activeTab === "wizard" ? "text-white" : "text-indigo-400"}`}
                />
                <span className="hidden sm:inline">Assistant</span>
              </button>

              <button
                type="button"
                onClick={onOpenLevelUp}
                disabled={
                  !isCreationCompleted ||
                  isCharacterLocked ||
                  activeTab === "wizard"
                }
                aria-label={`Faire progresser le personnage (niveau ${character.level})`}
                title={
                  !isCreationCompleted
                    ? "Validez l'étape 7 (Bilan) de l'Assistant pour débloquer la montée de niveau"
                    : activeTab === "wizard"
                      ? "Revenez sur la Fiche pour accéder à la montée de niveau"
                      : isCharacterLocked
                        ? "Ouvrage requis non déverrouillé — impossible de faire progresser ce personnage"
                        : "Faire progresser le personnage au niveau supérieur"
                }
                className="flex items-center justify-center gap-1.5 h-8 px-2 md:px-2.5 rounded-md text-xs font-semibold whitespace-nowrap bg-emerald-950/70 hover:bg-emerald-900/90 text-emerald-300 border border-emerald-700/60 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-emerald-950/70 transition"
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span className="hidden sm:inline">Niveau +</span>
                <span className="text-[10px] bg-emerald-900/90 text-emerald-200 px-1 rounded-sm font-mono font-bold">
                  {character.level}
                </span>
              </button>
            </div>

            <div className="hidden md:block h-4 w-px bg-stone-800" />

            {/* Undo / Redo Group */}
            <div className="hidden md:flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Annuler"
                title="Annuler (Ctrl+Z / Cmd+Z)"
                className="flex items-center justify-center w-8 h-8 rounded-md text-stone-400 hover:text-stone-200 hover:bg-stone-800 disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Rétablir"
                title="Rétablir (Ctrl+Y / Cmd+Shift+Z)"
                className="flex items-center justify-center w-8 h-8 rounded-md text-stone-400 hover:text-stone-200 hover:bg-stone-800 disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="hidden md:block h-4 w-px bg-stone-800" />

            {/* Sheet & Printable View Switcher */}
            <nav className="inline-flex items-center bg-stone-900/90 p-1 rounded-lg border border-stone-800/80 shadow-inner whitespace-nowrap shrink-0">
              <button
                type="button"
                onClick={() => isCreationCompleted && setActiveTab("sheet")}
                disabled={!isCreationCompleted}
                title={
                  isCreationCompleted
                    ? "Fiche de Personnage"
                    : "Validez l'étape 7 (Bilan) de l'Assistant pour accéder à la fiche"
                }
                className={`flex items-center justify-center gap-1.5 h-7 px-2 md:px-2.5 rounded-md text-xs whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  activeTab === "sheet"
                    ? "bg-amber-600 text-stone-950 font-bold shadow-xs"
                    : "text-stone-300 hover:text-stone-100 hover:bg-stone-800/60 font-medium"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Fiche</span>
              </button>

              <button
                type="button"
                onClick={() => isCreationCompleted && setActiveTab("pdf")}
                disabled={!isCreationCompleted}
                aria-label={
                  isCreationCompleted
                    ? "Fiche Imprimable / Export PDF"
                    : "Validez l'étape 7 (Bilan) de l'Assistant pour accéder à l'aperçu PDF"
                }
                title={
                  isCreationCompleted
                    ? "Fiche Imprimable / Export PDF (Cmd/Ctrl+P)"
                    : "Validez l'étape 7 (Bilan) de l'Assistant pour accéder à l'aperçu PDF"
                }
                className={`flex items-center justify-center gap-1.5 h-7 px-2 md:px-2.5 rounded-md text-xs whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  activeTab === "pdf"
                    ? "bg-amber-600 text-stone-950 font-bold shadow-xs"
                    : "text-stone-300 hover:text-stone-100 hover:bg-stone-800/60 font-medium"
                }`}
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">Aperçu PDF</span>
                <span className="lg:hidden">PDF</span>
              </button>
            </nav>
          </div>

          {/* 5. File Operations (Desktop & Tablet) */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onNewCharacter}
              aria-label="Créer un nouveau personnage"
              title="Créer un nouveau personnage (Cmd/Ctrl+N)"
              className="flex items-center justify-center gap-1.5 h-8 w-8 min-[1180px]:w-auto min-[1180px]:px-2.5 rounded-md text-xs font-medium whitespace-nowrap bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 hover:border-stone-700 transition"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0 text-stone-400" />
              <span className="hidden min-[1180px]:inline">Nouveau</span>
            </button>

            <button
              type="button"
              onClick={onLoad}
              aria-label="Ouvrir un fichier .cof2 existant"
              title="Ouvrir un fichier .cof2 existant (Cmd/Ctrl+O)"
              className="flex items-center justify-center gap-1.5 h-8 w-8 min-[1180px]:w-auto min-[1180px]:px-2.5 rounded-md text-xs font-medium whitespace-nowrap bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 hover:border-stone-700 transition"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-stone-400" />
              <span className="hidden min-[1180px]:inline">Ouvrir</span>
            </button>

            <button
              type="button"
              onClick={onSave}
              aria-label={
                isDirty
                  ? "Modifications non sauvegardées — Sauvegarder le personnage (.cof2)"
                  : "Sauvegarder le personnage (.cof2)"
              }
              title={
                isDirty
                  ? "Modifications non sauvegardées — Sauvegarder (.cof2) (Cmd/Ctrl+S)"
                  : "Sauvegarder le personnage (.cof2) (Cmd/Ctrl+S)"
              }
              className={`relative flex items-center justify-center gap-1.5 h-8 w-8 min-[1180px]:w-auto min-[1180px]:px-2.5 rounded-md text-xs whitespace-nowrap transition ${
                isDirty
                  ? "font-bold bg-amber-600 hover:bg-amber-500 text-stone-950 border border-amber-500/60 shadow-xs"
                  : "font-medium bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 hover:border-stone-700"
              }`}
            >
              <FileDown
                className={`w-3.5 h-3.5 shrink-0 ${isDirty ? "text-stone-950" : "text-stone-400"}`}
              />
              <span className="hidden min-[1180px]:inline">Sauver</span>
              {isDirty && (
                <span
                  className="absolute top-1 right-1 min-[1180px]:static w-1.5 h-1.5 rounded-full bg-amber-100 ring-2 ring-amber-900/60"
                  aria-hidden="true"
                />
              )}
            </button>

            {onCopyJson && (
              <button
                type="button"
                onClick={onCopyJson}
                disabled={!isCreationCompleted}
                title={
                  isCreationCompleted
                    ? "Copier le JSON sans portrait (VTT / Roll20) (Cmd/Ctrl+Shift+C)"
                    : "Validez l'étape 7 (Bilan) de l'Assistant pour copier le JSON du personnage"
                }
                aria-label={
                  isCreationCompleted
                    ? "Copier le JSON sans portrait (VTT / Roll20)"
                    : "Validez l'étape 7 (Bilan) de l'Assistant pour copier le JSON du personnage"
                }
                className={`flex items-center justify-center w-8 h-8 rounded-md border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  isJsonCopied
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-700/70"
                    : "bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-amber-300 border-stone-800 hover:border-stone-700"
                }`}
              >
                {isJsonCopied ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <ClipboardCopy className="w-4 h-4" />
                )}
              </button>
            )}

            {onOpenOptions && (
              <button
                type="button"
                onClick={onOpenOptions}
                title="Options & Extensions (Cmd/Ctrl+,)"
                aria-label={
                  activeOptionsCount > 0
                    ? `Options & Extensions (${activeOptionsCount} option(s) active(s))`
                    : "Options & Extensions"
                }
                className="relative flex items-center justify-center w-8 h-8 rounded-md bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-amber-300 border border-stone-800 hover:border-stone-700 transition"
              >
                <Settings className="w-4 h-4" />
                {activeOptionsCount > 0 && (
                  <span
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}
          </div>

          {/* 5b. Mobile Overflow Menu (< 768px) */}
          <div className="flex md:hidden items-center shrink-0">
            <NavbarMobileMenu
              onNewCharacter={onNewCharacter}
              onLoad={onLoad}
              onSave={onSave}
              onCopyJson={onCopyJson}
              isJsonCopied={isJsonCopied}
              onOpenOptions={onOpenOptions}
              activeOptionsCount={activeOptionsCount}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={onUndo}
              onRedo={onRedo}
              isCreationCompleted={isCreationCompleted}
              isDirty={isDirty}
            />
          </div>
        </div>
      </div>
    </header>
  );
};
