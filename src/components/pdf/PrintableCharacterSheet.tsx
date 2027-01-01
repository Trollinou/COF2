import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AppOptions } from "../../config/sourceBooks";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  PathData,
} from "../../types/cof2";
import {
  getPeopleById,
  getProfileById,
  getPathById,
  getArmorById,
  isPathInProfilePool,
  isRacialReplacementPath,
  getReplacedRacialPath,
  getRacialPathId,
  useCompendiumVersion,
} from "../../engine/compendium";
import { useComputedSheet } from "../../hooks/useComputedSheet";
import { AlertTriangle, Printer } from "lucide-react";
import { PrintablePage1 } from "./PrintablePage1";
import { PrintablePage2 } from "./PrintablePage2";

interface PrintableCharacterSheetProps {
  character: CharacterSheet;
  appOptions?: AppOptions;
  computedSheet?: ComputedCharacterStats | null;
  onPrint: () => void;
  autoPrint?: boolean;
  onAutoPrintComplete?: () => void;
}

export function getPrintableLearnedPaths(
  character: Pick<CharacterSheet, "selectedPathIds" | "acquiredAbilities">,
  racialPathId: string | undefined,
  replacedRacialPathId: string | undefined,
): PathData[] {
  const result: PathData[] = [];
  const seenIds = new Set<string>();
  const excludedReplacedRacialId =
    replacedRacialPathId &&
    !character.selectedPathIds?.includes(replacedRacialPathId) &&
    !(character.acquiredAbilities || []).some(
      (a) => a.pathId === replacedRacialPathId && a.rank > 1,
    )
      ? replacedRacialPathId
      : null;

  const addPathById = (id: string) => {
    if (
      !id ||
      seenIds.has(id) ||
      id === racialPathId ||
      id === excludedReplacedRacialId
    ) {
      return;
    }
    const p = getPathById(id);
    if (p) {
      seenIds.add(id);
      result.push(p);
    }
  };

  if (character.acquiredAbilities) {
    for (const acq of character.acquiredAbilities) {
      addPathById(acq.pathId);
    }
  }

  if (character.selectedPathIds) {
    for (const id of character.selectedPathIds) {
      addPathById(id);
    }
  }

  return result;
}

export const PrintableCharacterSheet: React.FC<
  PrintableCharacterSheetProps
> = ({
  character,
  appOptions,
  computedSheet,
  onPrint,
  autoPrint = false,
  onAutoPrintComplete,
}) => {
  const fallbackStats = useComputedSheet(
    character,
    appOptions,
    computedSheet === undefined,
  );
  const stats = computedSheet !== undefined ? computedSheet : fallbackStats;
  const autoPrintTriggeredRef = useRef(false);
  const fontProbeRef = useRef<HTMLSpanElement>(null);
  const [minFontFloorPx, setMinFontFloorPx] = useState<number | null>(null);
  const onPrintRef = useRef(onPrint);
  onPrintRef.current = onPrint;
  const onAutoPrintCompleteRef = useRef(onAutoPrintComplete);
  onAutoPrintCompleteRef.current = onAutoPrintComplete;

  useEffect(() => {
    const probe = fontProbeRef.current;
    if (!probe || typeof window === "undefined") return;
    const computed = Number.parseFloat(window.getComputedStyle(probe).fontSize);
    setMinFontFloorPx(
      Number.isFinite(computed) && computed > 7.5 ? computed : null,
    );
  }, []);

  useEffect(() => {
    if (!autoPrint) {
      autoPrintTriggeredRef.current = false;
      return;
    }
    if (!stats || autoPrintTriggeredRef.current) return;
    autoPrintTriggeredRef.current = true;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        onPrintRef.current();
        onAutoPrintCompleteRef.current?.();
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [autoPrint, stats]);
  const compendiumVersion = useCompendiumVersion();
  const people = useMemo(() => {
    void compendiumVersion;
    return getPeopleById(character.peopleId);
  }, [character.peopleId, compendiumVersion]);
  const profile = useMemo(() => {
    void compendiumVersion;
    return getProfileById(character.profileId);
  }, [character.profileId, compendiumVersion]);
  const secondaryProfile = useMemo(() => {
    void compendiumVersion;
    return character.isHybrid && character.secondaryProfileId
      ? getProfileById(character.secondaryProfileId)
      : null;
  }, [character.isHybrid, character.secondaryProfileId, compendiumVersion]);

  const armor = useMemo(() => {
    void compendiumVersion;
    return character.equippedArmorId
      ? getArmorById(character.equippedArmorId)
      : null;
  }, [character.equippedArmorId, compendiumVersion]);
  const shield = useMemo(() => {
    void compendiumVersion;
    return character.equippedShieldId
      ? getArmorById(character.equippedShieldId)
      : null;
  }, [character.equippedShieldId, compendiumVersion]);

  // Determine racial / domain path for Page 1.
  const racialPath = useMemo(() => {
    void compendiumVersion;
    const replacementId = character.selectedPathIds?.find((id) =>
      isRacialReplacementPath(id),
    );
    if (replacementId) {
      const p = getPathById(replacementId);
      if (p) return p;
    }
    const racialIdFromList = character.selectedPathIds?.find((id) => {
      const p = getPathById(id);
      return p?.type === "racial";
    });
    if (racialIdFromList) {
      const p = getPathById(racialIdFromList);
      if (p) return p;
    }
    const defaultRacialId = getRacialPathId(character.peopleId);
    return getPathById(defaultRacialId);
  }, [character.selectedPathIds, character.peopleId, compendiumVersion]);

  const replacedRacial = useMemo(() => {
    void compendiumVersion;
    return getReplacedRacialPath(character);
  }, [
    character.peopleId,
    character.selectedPathIds,
    character.acquiredAbilities,
    character,
    compendiumVersion,
  ]);

  // Determine ONLY the non-racial paths actually learned/chosen by the character for Page 2.
  const learnedPaths = useMemo(
    () =>
      getPrintableLearnedPaths(
        character,
        racialPath?.id,
        replacedRacial?.path.id,
      ),
    [character, racialPath, replacedRacial],
  );

  const getPathCategoryLabel = (path: PathData): string => {
    if (path.type === "prestige") return "VOIE DE PRESTIGE";
    if (path.type === "historical_geo") return "ORIGINE GÉOGRAPHIQUE";
    if (path.type === "historical_pro") return "VOIE PROFESSIONNELLE";
    if (secondaryProfile && isPathInProfilePool(secondaryProfile, path.id)) {
      return `VOIE HYBRIDE (${secondaryProfile.name.toUpperCase()})`;
    }
    if (profile && isPathInProfilePool(profile, path.id)) {
      return `VOIE DE PROFIL (${profile.name.toUpperCase()})`;
    }
    if (path.type === "domain") return "VOIE DE DOMAINE";
    if (path.type === "mage") return "VOIE DU MAGE";
    if (path.type === "racial") return "VOIE DE PEUPLE";
    return "VOIE";
  };

  const filledWeapons = character.weapons || [];
  const emptyWeaponsCount = Math.max(0, 2 - filledWeapons.length);
  const TOTAL_SLOTS = 6;
  const emptySlotsCount = Math.max(0, TOTAL_SLOTS - learnedPaths.length);

  if (!stats) return null;

  return (
    <div className="print-wrapper w-full max-w-[210mm] mx-auto py-2 print:py-0 print:my-0 print:max-w-none">
      <span
        ref={fontProbeRef}
        aria-hidden="true"
        className="no-print fixed left-[-9999px] top-0 pointer-events-none text-[6.5px] leading-none"
      >
        A
      </span>

      {/* Print Trigger Button (Hidden in print) */}
      <div className="no-print mb-4 flex items-center justify-between bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-lg text-stone-100">
        <div>
          <h3 className="font-serif font-bold text-base text-amber-300">
            Fiche Officielle COF2 (A4 • 2 Pages)
          </h3>
          <p className="text-xs text-stone-400">
            Mise en page exacte en 2 pages A4 sur fond blanc, affichant
            uniquement vos voies réellement apprises.
          </p>
          <p className="text-[11px] text-stone-500 mt-1">
            Astuce Safari : si une imprimante physique ajoute des pages blanches
            à cause de ses marges matérielles, choisissez{" "}
            <em>PDF → Enregistrer au format PDF</em> (ou{" "}
            <em>A4 sans bordures</em> / échelle ~95&nbsp;%).
          </p>
        </div>
        <button
          type="button"
          onClick={onPrint}
          className="flex items-center space-x-2 bg-linear-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-stone-950 font-bold px-5 py-2.5 rounded-lg shadow-md transition text-sm cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimer / Exporter en PDF</span>
        </button>
      </div>

      {minFontFloorPx !== null && (
        <div
          role="alert"
          className="no-print mb-4 flex items-start gap-2.5 rounded-xl border border-amber-700/70 bg-amber-950/50 p-3 text-xs text-amber-100"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Votre navigateur impose une{" "}
            <strong>
              taille de police minimale de {Math.round(minFontFloorPx)}&nbsp;px
            </strong>
            , ce qui peut chevaucher ou tronquer les cartes de la fiche A4.
            Désactivez ce plancher dans <strong>Safari</strong> (
            <em>
              Réglages → Avancé → Accessibilité → « Ne jamais utiliser de
              tailles de police inférieures à »
            </em>
            ) ou dans <strong>Chrome</strong> (
            <code>chrome://settings/fonts</code>
            ), puis rechargez l&apos;aperçu.
          </p>
        </div>
      )}

      <PrintablePage1
        character={character}
        stats={stats}
        people={people}
        profile={profile}
        secondaryProfile={secondaryProfile}
        armor={armor}
        shield={shield}
        racialPath={racialPath}
        replacedRacial={replacedRacial}
        filledWeapons={filledWeapons}
        emptyWeaponsCount={emptyWeaponsCount}
      />

      <PrintablePage2
        character={character}
        profile={profile}
        secondaryProfile={secondaryProfile}
        learnedPaths={learnedPaths}
        emptySlotsCount={emptySlotsCount}
        getPathCategoryLabel={getPathCategoryLabel}
        scalingDie={stats.scalingDie}
        companions={stats.companions}
        resolvedRankEffects={stats.resolvedRankEffects}
      />
    </div>
  );
};
