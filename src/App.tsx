import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { commands } from "@platform";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Navbar } from "./components/Navbar";
import { UnsavedChangesModal } from "./components/modals/UnsavedChangesModal";
import { CharacterSheetView } from "./components/sheet/CharacterSheetView";
import {
  countActiveOptions,
  type ExtensionBookId,
  getExtensionBookLabel,
} from "./config/sourceBooks";
import {
  PLACEHOLDER_CHARACTER,
  useAppLifecycle,
} from "./hooks/useAppLifecycle";
import { useAppOptions } from "./hooks/useAppOptions";
import { useComputedSheet } from "./hooks/useComputedSheet";
import { useToast } from "./hooks/useToast";
import {
  copyCharacterJsonToClipboard,
  loadCharacterFile,
  saveCharacterFile,
  triggerPrintOrExportPdf,
} from "./utils/fileBridge";
import { useCharacterHistory } from "./utils/useCharacterHistory";

const CharacterWizard = lazy(() =>
  import("./components/wizard/CharacterWizard").then((m) => ({
    default: m.CharacterWizard,
  })),
);
const PrintableCharacterSheet = lazy(() =>
  import("./components/pdf/PrintableCharacterSheet").then((m) => ({
    default: m.PrintableCharacterSheet,
  })),
);
const LevelUpModal = lazy(() =>
  import("./components/modals/LevelUpModal").then((m) => ({
    default: m.LevelUpModal,
  })),
);
const OptionsModal = lazy(() =>
  import("./components/modals/OptionsModal").then((m) => ({
    default: m.OptionsModal,
  })),
);

export function App() {
  const {
    character,
    setCharacter,
    resetCharacter,
    markSaved,
    undo,
    redo,
    canUndo,
    canRedo,
    isDirty,
  } = useCharacterHistory(PLACEHOLDER_CHARACTER);

  const [activeTab, setActiveTab] = useState<"sheet" | "wizard" | "pdf">(
    "sheet",
  );
  const [pendingAction, setPendingAction] = useState<"new" | "load" | null>(
    null,
  );
  const [pendingAutoPrint, setPendingAutoPrint] = useState<boolean>(false);
  const [isLevelUpOpen, setIsLevelUpOpen] = useState<boolean>(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState<boolean>(false);
  const [isJsonCopied, setIsJsonCopied] = useState<boolean>(false);
  const [optionsInitialBook, setOptionsInitialBook] =
    useState<ExtensionBookId | null>(null);
  const shouldScrollSheetTopRef = useRef<boolean>(false);
  const copyFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current !== null) {
        clearTimeout(copyFeedbackTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (activeTab === "sheet" && shouldScrollSheetTopRef.current) {
      shouldScrollSheetTopRef.current = false;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [activeTab]);

  const { toastMessage, showToast } = useToast();
  const {
    options: appOptions,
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
    resetOptions,
  } = useAppOptions();

  const isWizardLockedByLevel = character.level > 1;
  const isCreationCompleted =
    character.creationCompleted !== false || isWizardLockedByLevel;

  useEffect(() => {
    if (activeTab === "wizard" && isWizardLockedByLevel) {
      setActiveTab("sheet");
    }
  }, [activeTab, isWizardLockedByLevel]);

  const handleOpenOptions = useCallback((book?: ExtensionBookId) => {
    setOptionsInitialBook(book ?? null);
    setIsOptionsOpen(true);
  }, []);

  const executeNewCharacter = useCallback(async () => {
    try {
      const fresh = await commands.createBlankWizardCharacter();
      resetCharacter(fresh);
      setActiveTab("wizard");
      showToast("Nouveau personnage initialisé dans l'Assistant !");
    } catch (err) {
      showToast(
        err instanceof Error && err.message
          ? err.message
          : "Erreur lors de la création du personnage.",
      );
    }
  }, [resetCharacter, showToast]);

  const executeLoad = useCallback(async () => {
    const res = await loadCharacterFile();
    if (res.character) {
      resetCharacter(res.character);
      const warningSuffix =
        res.warnings && res.warnings.length > 0
          ? ` (${res.warnings.length} avertissement${res.warnings.length > 1 ? "s" : ""} : ${res.warnings[0]})`
          : "";
      if (
        res.character.creationCompleted === false &&
        res.character.level <= 1
      ) {
        setActiveTab("wizard");
        showToast(
          `Personnage "${res.character.name || "Sans nom"}" repris dans l'Assistant !${warningSuffix}`,
        );
      } else {
        setActiveTab("sheet");
        showToast(
          `Personnage "${res.character.name}" chargé avec succès !${warningSuffix}`,
        );
      }
    } else if (res.message && res.message !== "Annulé") {
      showToast(res.message);
    }
  }, [resetCharacter, showToast]);

  const handleNewCharacter = useCallback(() => {
    if (isDirty) {
      setPendingAction("new");
      return;
    }
    void executeNewCharacter();
  }, [isDirty, executeNewCharacter]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    const res = await saveCharacterFile(character);
    if (res.success) {
      markSaved();
    }
    if (res.message) showToast(res.message);
    return res.success;
  }, [character, markSaved, showToast]);

  const handleCopyJson = useCallback(async () => {
    if (!isCreationCompleted) {
      showToast(
        "Validez l'étape 7 (Bilan) de l'Assistant pour copier le JSON du personnage.",
      );
      return;
    }
    const res = await copyCharacterJsonToClipboard(character);
    if (res.success) {
      setIsJsonCopied(true);
      if (copyFeedbackTimerRef.current !== null) {
        clearTimeout(copyFeedbackTimerRef.current);
      }
      copyFeedbackTimerRef.current = setTimeout(() => {
        setIsJsonCopied(false);
        copyFeedbackTimerRef.current = null;
      }, 2000);
    }
    if (res.message) showToast(res.message);
  }, [character, isCreationCompleted, showToast]);

  const handleLoad = useCallback(async () => {
    if (isDirty) {
      setPendingAction("load");
      return;
    }
    await executeLoad();
  }, [isDirty, executeLoad]);

  const handleExportPdf = useCallback(() => {
    if (!isCreationCompleted) {
      showToast(
        "Validez l'étape 7 (Bilan) de l'Assistant pour accéder à l'impression PDF.",
      );
      return;
    }
    setPendingAutoPrint(true);
    setActiveTab("pdf");
  }, [isCreationCompleted, showToast]);

  const activeOptionsCount = useMemo(
    () => countActiveOptions(appOptions),
    [appOptions],
  );

  const { isHydrated, hydrationError } = useAppLifecycle({
    character,
    resetCharacter,
    onInitialTab: setActiveTab,
    menuHandlers: {
      new: handleNewCharacter,
      load: handleLoad,
      save: handleSave,
      "copy-json": handleCopyJson,
      print: handleExportPdf,
      options: handleOpenOptions,
    },
  });

  const computedSheet = useComputedSheet(character, appOptions, isHydrated);

  const missingBooks = useMemo<ExtensionBookId[]>(
    () =>
      (computedSheet?.requiredBooks ?? []).filter(
        (book) => !unlockedBooks[book],
      ),
    [computedSheet, unlockedBooks],
  );
  const isCharacterLocked = missingBooks.length > 0;

  const handleCharacterChange = useCallback(
    (updated: typeof character, record?: boolean) => {
      if (isCharacterLocked) return;
      setCharacter(updated, record);
    },
    [isCharacterLocked, setCharacter],
  );

  const handleOpenLevelUp = useCallback(() => {
    if (!isCreationCompleted) {
      showToast(
        "Validez l'étape 7 (Bilan) de l'Assistant pour débloquer la montée de niveau.",
      );
      return;
    }
    if (activeTab === "wizard") {
      showToast(
        "Revenez sur la Fiche de personnage pour accéder à la montée de niveau.",
      );
      return;
    }
    if (isCharacterLocked) {
      const labels = missingBooks.map(getExtensionBookLabel).join(" et ");
      showToast(`Déverrouillez ${labels} pour faire progresser ce personnage.`);
      handleOpenOptions(missingBooks[0]);
      return;
    }
    setIsLevelUpOpen(true);
  }, [
    isCreationCompleted,
    activeTab,
    isCharacterLocked,
    missingBooks,
    showToast,
    handleOpenOptions,
  ]);

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-300 flex items-center justify-center font-sans">
        Chargement du Grimoire d&apos;Osgild...
      </div>
    );
  }

  if (hydrationError) {
    return (
      <div className="min-h-screen bg-stone-950 text-rose-300 flex flex-col items-center justify-center font-sans gap-2 px-6 text-center">
        <p className="font-semibold">
          Erreur de démarrage du Grimoire d&apos;Osgild
        </p>
        <p className="text-sm text-stone-400">{hydrationError}</p>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col font-sans">
        {toastMessage && (
          <div className="no-print fixed bottom-5 right-5 z-50 bg-amber-500 text-stone-950 font-semibold px-4 py-2.5 rounded-lg shadow-xl border border-amber-400 animate-in fade-in slide-in-from-bottom-2 duration-200">
            {toastMessage}
          </div>
        )}

        <Navbar
          character={character}
          activeTab={activeTab}
          setActiveTab={(tab) => {
            if (!isCreationCompleted && tab !== "wizard") {
              showToast(
                "Validez l'étape 7 (Bilan) de l'Assistant pour accéder à la fiche.",
              );
              return;
            }
            if (tab === "wizard" && isWizardLockedByLevel) {
              showToast(
                "L'Assistant de création est réservé au niveau 1. Rétrogradez au niveau 1 via Niveau + pour modifier la création.",
              );
              return;
            }
            if (isCreationCompleted && isCharacterLocked && tab === "wizard") {
              const labels = missingBooks
                .map(getExtensionBookLabel)
                .join(" et ");
              showToast(
                `Déverrouillez ${labels} pour modifier ce personnage dans l'Assistant.`,
              );
              handleOpenOptions(missingBooks[0]);
              return;
            }
            setActiveTab(tab);
          }}
          onNewCharacter={handleNewCharacter}
          onSave={handleSave}
          onCopyJson={handleCopyJson}
          isJsonCopied={isJsonCopied}
          onLoad={handleLoad}
          onExportPdf={handleExportPdf}
          onOpenLevelUp={handleOpenLevelUp}
          onOpenOptions={() => handleOpenOptions()}
          activeOptionsCount={activeOptionsCount}
          canUndo={!isCharacterLocked && canUndo}
          canRedo={!isCharacterLocked && canRedo}
          onUndo={undo}
          onRedo={redo}
          isCreationCompleted={isCreationCompleted}
          isCharacterLocked={isCharacterLocked}
          isDirty={isDirty}
        />

        <main className="flex-1 pb-16">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24 text-stone-400 text-sm font-sans animate-pulse">
                Chargement du module...
              </div>
            }
          >
            {(activeTab === "sheet" ||
              (activeTab === "wizard" && isWizardLockedByLevel)) && (
              <CharacterSheetView
                key={character.id}
                character={character}
                appOptions={appOptions}
                unlockedBooks={unlockedBooks}
                computedSheet={computedSheet}
                onChange={handleCharacterChange}
                isReadOnly={isCharacterLocked}
                missingBooks={missingBooks}
                onUnlockBook={(book) => handleOpenOptions(book)}
                onNotify={showToast}
              />
            )}

            {activeTab === "wizard" && !isWizardLockedByLevel && (
              <CharacterWizard
                key={character.id}
                character={character}
                onChange={handleCharacterChange}
                appOptions={appOptions}
                onOpenOptions={() => handleOpenOptions()}
                isReadOnly={isCharacterLocked}
                missingBooks={missingBooks}
                onUnlockBook={(book) => handleOpenOptions(book)}
                onFinish={() => {
                  shouldScrollSheetTopRef.current = true;
                  setActiveTab("sheet");
                  showToast(
                    "Personnage créé avec succès ! Fiche de jeu prête.",
                  );
                }}
              />
            )}

            {activeTab === "pdf" && (
              <PrintableCharacterSheet
                character={character}
                appOptions={appOptions}
                computedSheet={computedSheet}
                autoPrint={pendingAutoPrint}
                onAutoPrintComplete={() => setPendingAutoPrint(false)}
                onPrint={async () => {
                  const res = await triggerPrintOrExportPdf(character);
                  if (res.message) showToast(res.message);
                }}
              />
            )}
          </Suspense>
        </main>

        {isLevelUpOpen && (
          <Suspense fallback={null}>
            <LevelUpModal
              character={character}
              isOpen={isLevelUpOpen}
              isCompagnonProfilesEnabled={appOptions.compagnonRules.profiles}
              isCompagnonPrestigePathsEnabled={
                appOptions.compagnonRules.prestigePaths
              }
              isAtlasOptionalPathsEnabled={appOptions.atlasRules.optionalPaths}
              onClose={() => setIsLevelUpOpen(false)}
              onApply={(updated) => {
                setCharacter(updated);
                showToast(
                  `Félicitations ! Vous êtes désormais Niveau ${updated.level} !`,
                );
              }}
            />
          </Suspense>
        )}

        {isOptionsOpen && (
          <Suspense fallback={null}>
            <OptionsModal
              isOpen={isOptionsOpen}
              onClose={() => {
                setIsOptionsOpen(false);
                setOptionsInitialBook(null);
              }}
              options={appOptions}
              unlockedBooks={unlockedBooks}
              initialUnlockBook={optionsInitialBook}
              onUnlockBook={unlockBook}
              onUpdateBaseRules={updateBaseRules}
              onSetMagicSetting={setMagicSetting}
              onToggleAtlasRule={toggleAtlasRule}
              onToggleCompagnonRule={toggleCompagnonRule}
              onToggleCouronneRule={toggleCouronneRule}
              onSetAllAtlasRules={setAllAtlasRules}
              onSetAllCompagnonRules={setAllCompagnonRules}
              onSetAllCouronneRules={setAllCouronneRules}
              onReset={resetOptions}
            />
          </Suspense>
        )}

        {pendingAction !== null && (
          <UnsavedChangesModal
            isOpen={true}
            characterName={character.name}
            pendingAction={pendingAction}
            onCancel={() => setPendingAction(null)}
            onDiscardAndContinue={async () => {
              const action = pendingAction;
              setPendingAction(null);
              if (action === "new") void executeNewCharacter();
              if (action === "load") await executeLoad();
            }}
            onSaveAndContinue={async () => {
              const action = pendingAction;
              const saved = await handleSave();
              if (!saved) return;
              setPendingAction(null);
              if (action === "new") void executeNewCharacter();
              if (action === "load") await executeLoad();
            }}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
export default App;
