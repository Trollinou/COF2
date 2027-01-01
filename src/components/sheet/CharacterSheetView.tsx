import type React from "react";
import {
  Suspense,
  lazy,
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
} from "react";
import { KeyRound, Lock } from "lucide-react";
import type { CharacterSheet, ComputedCharacterStats } from "../../types/cof2";
import {
  type AppOptions,
  type ExtensionBookId,
  getExtensionBookLabel,
} from "../../config/sourceBooks";
import {
  getPeopleById,
  getProfileById,
  getWeaponById,
  useCompendiumVersion,
} from "../../engine/compendium";
import { createWeaponInstance } from "../../utils/weaponFactory";
import { useComputedSheet } from "../../hooks/useComputedSheet";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { usePortraitManager } from "../../hooks/usePortraitManager";
import { PortraitModal } from "../modals/PortraitModal";
import { HeroBanner } from "./HeroBanner";
import { CharacteristicsCard } from "./CharacteristicsCard";
import { CombatDefensesCard } from "./CombatDefensesCard";
import { CombatTab } from "./tabs/CombatTab";
import { AbilitiesTab } from "./tabs/AbilitiesTab";

const InventoryTab = lazy(() =>
  import("./tabs/InventoryTab").then((m) => ({ default: m.InventoryTab })),
);
const BioTab = lazy(() =>
  import("./tabs/BioTab").then((m) => ({ default: m.BioTab })),
);

interface CharacterSheetViewProps {
  character: CharacterSheet;
  appOptions?: AppOptions;
  computedSheet?: ComputedCharacterStats | null;
  onChange: (updated: CharacterSheet, record?: boolean) => void;
  isReadOnly?: boolean;
  missingBooks?: ExtensionBookId[];
  onUnlockBook?: (book: ExtensionBookId) => void;
}

export const CharacterSheetView: React.FC<CharacterSheetViewProps> = ({
  character,
  appOptions,
  computedSheet,
  onChange,
  isReadOnly = false,
  missingBooks = [],
  onUnlockBook,
}) => {
  const fallbackStats = useComputedSheet(
    character,
    appOptions,
    computedSheet === undefined,
  );
  const freshStats =
    computedSheet !== undefined ? computedSheet : fallbackStats;

  const lastDisplayStatsRef = useRef<ComputedCharacterStats | null>(null);
  if (freshStats) {
    lastDisplayStatsRef.current = freshStats;
  } else if (
    lastDisplayStatsRef.current &&
    lastDisplayStatsRef.current.record.id !== character.id
  ) {
    lastDisplayStatsRef.current = null;
  }
  const stats =
    freshStats ??
    (lastDisplayStatsRef.current
      ? { ...lastDisplayStatsRef.current, record: character }
      : null);
  const is2xl = useMediaQuery("(min-width: 1536px)");
  const compendiumVersion = useCompendiumVersion();
  const people = useMemo(() => {
    void compendiumVersion;
    return getPeopleById(character.peopleId);
  }, [character.peopleId, compendiumVersion]);
  const profile = useMemo(() => {
    void compendiumVersion;
    return getProfileById(character.profileId);
  }, [character.profileId, compendiumVersion]);
  const capabilityBudget = stats?.capabilityPoints ?? {
    totalEarned: 0,
    spent: 0,
    available: 0,
  };
  const equipmentOptions = stats?.equipmentOptions;

  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({
    [character.selectedPathIds[0] || ""]: true,
  });

  // activeTab is used for mobile / standard screens (< 2xl).
  // centerTab is used for the center column in 3-column mode (>= 2xl).
  const [activeTab, setActiveTab] = useState<
    "combat" | "abilities" | "inventory" | "bio"
  >("combat");
  const [centerTab, setCenterTab] = useState<"combat" | "inventory" | "bio">(
    "combat",
  );

  const latestCharacterRef = useRef(character);
  latestCharacterRef.current = character;

  const updateCharacter = useCallback(
    (partial: Partial<CharacterSheet>, record = true) => {
      if (isReadOnly) return;
      onChange(
        {
          ...latestCharacterRef.current,
          ...partial,
          updatedAt: new Date().toISOString(),
        },
        record,
      );
    },
    [isReadOnly, onChange],
  );

  const handleUpdatePortrait = useCallback(
    (dataUri: string | undefined) => {
      updateCharacter({ portrait: dataUri });
    },
    [updateCharacter],
  );

  const portrait = usePortraitManager({
    portrait: character.portrait,
    isReadOnly,
    onUpdatePortrait: handleUpdatePortrait,
  });

  const togglePathExpand = useCallback((pathId: string) => {
    setExpandedPaths((prev) => ({ ...prev, [pathId]: !prev[pathId] }));
  }, []);

  // Auto-clamp resources if max changed or current value exceeds max
  useEffect(() => {
    if (!freshStats || isReadOnly) return;
    let needsUpdate = false;
    const patch: Partial<CharacterSheet> = {};
    if (
      character.currentDr !== undefined &&
      character.currentDr > freshStats.maxDr
    ) {
      patch.currentDr = freshStats.maxDr;
      needsUpdate = true;
    }
    if (
      character.currentHp !== undefined &&
      character.currentHp > freshStats.maxHp
    ) {
      patch.currentHp = freshStats.maxHp;
      needsUpdate = true;
    }
    if (
      character.currentPc !== undefined &&
      character.currentPc > freshStats.maxPc
    ) {
      patch.currentPc = freshStats.maxPc;
      needsUpdate = true;
    }
    if (
      character.currentPm !== undefined &&
      character.currentPm > freshStats.maxPm
    ) {
      patch.currentPm = freshStats.maxPm;
      needsUpdate = true;
    }
    if (needsUpdate) {
      updateCharacter(patch, false);
    }
  }, [
    freshStats,
    isReadOnly,
    character.currentDr,
    character.currentHp,
    character.currentPc,
    character.currentPm,
    updateCharacter,
  ]);

  // Live resource adjustments
  const adjustHp = useCallback(
    (amount: number) => {
      if (!stats) return;
      const cur = latestCharacterRef.current;
      const current =
        cur.currentHp !== undefined
          ? Math.min(cur.currentHp, stats.maxHp)
          : stats.maxHp;
      updateCharacter({
        currentHp: Math.min(stats.maxHp, Math.max(0, current + amount)),
      });
    },
    [stats, updateCharacter],
  );

  const adjustDr = useCallback(
    (amount: number) => {
      if (!stats) return;
      const cur = latestCharacterRef.current;
      const current =
        cur.currentDr !== undefined
          ? Math.min(cur.currentDr, stats.maxDr)
          : stats.maxDr;
      updateCharacter({
        currentDr: Math.min(stats.maxDr, Math.max(0, current + amount)),
      });
    },
    [stats, updateCharacter],
  );

  const adjustPc = useCallback(
    (amount: number) => {
      if (!stats) return;
      const cur = latestCharacterRef.current;
      const current =
        cur.currentPc !== undefined
          ? Math.min(cur.currentPc, stats.maxPc)
          : stats.maxPc;
      updateCharacter({
        currentPc: Math.min(stats.maxPc, Math.max(0, current + amount)),
      });
    },
    [stats, updateCharacter],
  );

  const adjustPm = useCallback(
    (amount: number) => {
      if (!stats) return;
      const cur = latestCharacterRef.current;
      const current =
        cur.currentPm !== undefined
          ? Math.min(cur.currentPm, stats.maxPm)
          : stats.maxPm;
      updateCharacter({
        currentPm: Math.min(stats.maxPm, Math.max(0, current + amount)),
      });
    },
    [stats, updateCharacter],
  );

  // Add weapon from library with rule validation
  const addWeapon = useCallback(
    (weaponRefId: string) => {
      const ref = getWeaponById(weaponRefId);
      if (!ref) return;
      const allowedOption = equipmentOptions?.allowedWeapons.find(
        (w) => w.weaponId === ref.id,
      );
      if (!allowedOption) return;

      const newW = createWeaponInstance(ref, allowedOption.requiresTwoHands);
      updateCharacter({
        weapons: [...latestCharacterRef.current.weapons, newW],
      });
    },
    [equipmentOptions, updateCharacter],
  );

  const removeWeapon = useCallback(
    (id: string) => {
      updateCharacter({
        weapons: latestCharacterRef.current.weapons.filter((w) => w.id !== id),
      });
    },
    [updateCharacter],
  );

  if (!stats) {
    return (
      <div className="p-8 text-center text-stone-400 text-sm">
        Calcul de la fiche...
      </div>
    );
  }

  const visibleCenterTab = is2xl ? centerTab : activeTab;

  const handleSelectTab = (
    tab: "combat" | "abilities" | "inventory" | "bio",
  ) => {
    setActiveTab(tab);
    if (tab !== "abilities") {
      setCenterTab(tab);
    }
  };

  const getTabClass = (tab: "combat" | "inventory" | "bio") => {
    if (activeTab === tab) {
      return "border-amber-500 text-amber-200";
    }
    if (activeTab === "abilities" && centerTab === tab) {
      return "border-transparent text-stone-400 hover:text-stone-200 2xl:border-amber-500 2xl:text-amber-200";
    }
    return "border-transparent text-stone-400 hover:text-stone-200";
  };

  return (
    <div className="max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {isReadOnly && (
        <div
          role="status"
          className="no-print bg-amber-950/50 border border-amber-600/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-serif font-bold text-sm text-amber-200">
                Fiche en lecture seule — ouvrage(s) requis :{" "}
                {missingBooks.map(getExtensionBookLabel).join(", ")}
              </p>
              <p className="text-xs text-stone-300">
                La consultation et l&apos;impression PDF restent disponibles.
                Déverrouillez l&apos;ouvrage correspondant pour modifier ou
                faire progresser ce personnage.
              </p>
            </div>
          </div>
          {onUnlockBook && (
            <div className="flex flex-wrap items-center gap-2">
              {missingBooks.map((book) => (
                <button
                  key={book}
                  type="button"
                  onClick={() => onUnlockBook(book)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition shadow-sm"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Déverrouiller {getExtensionBookLabel(book)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Top Banner: Hero Card */}
      <fieldset disabled={isReadOnly} className="min-w-0 border-0 p-0 m-0">
        <HeroBanner
          character={character}
          stats={stats}
          people={people}
          profile={profile}
          isReadOnly={isReadOnly}
          onPortraitClick={portrait.handleHeroPortraitClick}
          updateCharacter={updateCharacter}
          adjustHp={adjustHp}
          adjustDr={adjustDr}
          adjustPc={adjustPc}
          adjustPm={adjustPm}
        />
      </fieldset>
      {portrait.error && visibleCenterTab !== "bio" && (
        <div
          role="alert"
          className="no-print rounded-lg border border-red-800/70 bg-red-950/60 px-4 py-2 text-xs text-red-200"
        >
          {portrait.error}
        </div>
      )}

      {/* Main Content Layout: 1 col on mobile, 2 cols on lg, 3 cols on 2xl */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUMN 1: Characteristics (and Combat & Defenses on < 2xl) */}
        <div className="lg:col-span-4 2xl:col-span-3 space-y-6">
          <fieldset disabled={isReadOnly} className="min-w-0 border-0 p-0 m-0">
            <CharacteristicsCard
              character={character}
              stats={stats}
              updateCharacter={updateCharacter}
            />
          </fieldset>

          {/* Combat & Defenses is here on screens < 2xl */}
          {!is2xl && <CombatDefensesCard stats={stats} />}
        </div>

        {/* COLUMN 2: Combat Defenses (on 2xl+) + Center Tabs */}
        <div className="lg:col-span-8 2xl:col-span-4 space-y-6">
          {/* Combat & Defenses is moved to Column 2 header on 2xl+ */}
          {is2xl && <CombatDefensesCard stats={stats} />}

          {/* Tab selector */}
          <div className="flex border-b border-stone-800 space-x-2">
            <button
              type="button"
              onClick={() => handleSelectTab("combat")}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition ${getTabClass("combat")}`}
            >
              Armes & Armures
            </button>

            {/* Voies & Capacités tab button is only shown on screens < 2xl because on 2xl it is permanently in Column 3 */}
            {!is2xl && (
              <button
                type="button"
                onClick={() => handleSelectTab("abilities")}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition flex items-center space-x-2 ${
                  activeTab === "abilities"
                    ? "border-amber-500 text-amber-200"
                    : "border-transparent text-stone-400 hover:text-stone-200"
                }`}
              >
                <span>Voies & Capacités</span>
                <span className="bg-stone-800 text-amber-300 text-xs px-1.5 py-0.2 rounded-sm font-mono">
                  {character.acquiredAbilities.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelectTab("inventory")}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition ${getTabClass("inventory")}`}
            >
              Équipement & Bourse
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("bio")}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition ${getTabClass("bio")}`}
            >
              Biographie & Traits
            </button>
          </div>

          {/* Active Tab rendering */}
          {/* On screens < 2xl, if activeTab is 'abilities', render AbilitiesTab here */}
          {!is2xl && activeTab === "abilities" && (
            <AbilitiesTab
              character={character}
              stats={stats}
              capabilityBudget={capabilityBudget}
              expandedPaths={expandedPaths}
              togglePathExpand={togglePathExpand}
            />
          )}

          {/* Tab 1: Combat (Armes & Armures) */}
          {visibleCenterTab === "combat" && (
            <fieldset
              disabled={isReadOnly}
              className="min-w-0 border-0 p-0 m-0"
            >
              <CombatTab
                character={character}
                stats={stats}
                people={people}
                profile={profile}
                updateCharacter={updateCharacter}
                addWeapon={addWeapon}
                removeWeapon={removeWeapon}
              />
            </fieldset>
          )}

          {/* Tab 3: Inventory */}
          {visibleCenterTab === "inventory" && (
            <fieldset
              disabled={isReadOnly}
              className="min-w-0 border-0 p-0 m-0"
            >
              <Suspense
                fallback={
                  <div className="p-6 text-center text-stone-400 text-sm">
                    Chargement...
                  </div>
                }
              >
                <InventoryTab
                  character={character}
                  stats={stats}
                  updateCharacter={updateCharacter}
                />
              </Suspense>
            </fieldset>
          )}

          {/* Tab 4: Bio */}
          {visibleCenterTab === "bio" && (
            <fieldset
              disabled={isReadOnly}
              className="min-w-0 border-0 p-0 m-0"
            >
              <Suspense
                fallback={
                  <div className="p-6 text-center text-stone-400 text-sm">
                    Chargement...
                  </div>
                }
              >
                <BioTab
                  character={character}
                  stats={stats}
                  people={people}
                  isReadOnly={isReadOnly}
                  portraitError={portrait.error}
                  onImportPortrait={portrait.openFilePicker}
                  onDropPortraitFile={portrait.handleFile}
                  onRemovePortrait={portrait.removePortrait}
                  updateCharacter={updateCharacter}
                />
              </Suspense>
            </fieldset>
          )}
        </div>

        {/* COLUMN 3: Voies & Capacités (Permanently displayed on 2xl+) */}
        {is2xl && (
          <div className="2xl:col-span-5 space-y-4">
            <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-3 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <h3 className="font-serif font-bold text-amber-200 text-sm">
                  Voies & Capacités du Héros
                </h3>
                <span className="bg-stone-800 text-amber-300 text-xs px-2 py-0.5 rounded-sm font-mono">
                  {character.acquiredAbilities.length} acquise
                  {character.acquiredAbilities.length > 1 ? "s" : ""}
                </span>
              </div>
              <div className="text-xs text-stone-400">
                Budget :{" "}
                <span className="font-mono text-amber-300 font-bold">
                  {capabilityBudget.spent} / {capabilityBudget.totalEarned}
                </span>
              </div>
            </div>

            <AbilitiesTab
              character={character}
              stats={stats}
              capabilityBudget={capabilityBudget}
              expandedPaths={expandedPaths}
              togglePathExpand={togglePathExpand}
            />
          </div>
        )}
      </div>

      <PortraitModal
        mode={portrait.modalMode}
        currentPortrait={character.portrait}
        sourceImage={portrait.sourceImage}
        characterName={character.name}
        isReadOnly={isReadOnly}
        onApply={portrait.applyPortrait}
        onChangeImage={portrait.openFilePicker}
        onRemove={portrait.removePortrait}
        onClose={portrait.closeModal}
      />
    </div>
  );
};
