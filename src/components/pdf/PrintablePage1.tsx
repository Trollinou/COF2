import type React from "react";
import type {
  ActionRank,
  ArmorItem,
  CharacterSheet,
  CharacterWeaponInstance,
  ComputedCharacterStats,
  PathData,
  PeopleData,
  ProfileData,
} from "../../types/cof2";
import { PrintableCenterColumn } from "./PrintableCenterColumn";
import { PrintableLeftColumn } from "./PrintableLeftColumn";

interface PrintablePage1Props {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  people?: PeopleData | null;
  profile?: ProfileData | null;
  secondaryProfile?: ProfileData | null;
  armor?: ArmorItem | null;
  shield?: ArmorItem | null;
  racialPath?: PathData | null;
  replacedRacial: { path: PathData; rank1: ActionRank } | null;
  filledWeapons: CharacterWeaponInstance[];
  emptyWeaponsCount: number;
}

export const PrintablePage1: React.FC<PrintablePage1Props> = ({
  character,
  stats,
  people,
  profile,
  secondaryProfile,
  armor,
  shield,
  racialPath,
  replacedRacial,
  filledWeapons,
  emptyWeaponsCount,
}) => {
  return (
    <div className="print-page flex flex-col justify-start font-sans select-text">
      <div className="w-full h-full max-h-full border-2 border-amber-800 p-1.5 flex flex-col justify-between bg-white overflow-hidden">
        <div className="w-full h-full border border-stone-700 p-1.5 flex flex-col justify-between overflow-hidden">
          {/* 5-Column Main Body: Col 1 (2/5) | Cols 2+3 (3/5) */}
          <div className="flex-1 min-h-0 grid grid-cols-5 gap-2 text-stone-900 pb-1 overflow-hidden">
            <PrintableLeftColumn
              character={character}
              stats={stats}
              people={people}
              profile={profile}
              secondaryProfile={secondaryProfile}
            />
            <PrintableCenterColumn
              character={character}
              stats={stats}
              people={people}
              armor={armor}
              shield={shield}
              racialPath={racialPath}
              replacedRacial={replacedRacial}
              filledWeapons={filledWeapons}
              emptyWeaponsCount={emptyWeaponsCount}
            />
          </div>

          {/* Official Sheet Footer Line */}
          <div className="border-t border-stone-400 pt-0.5 flex items-center justify-between text-[7px] text-stone-500 shrink-0">
            <span>
              Chroniques Oubliées Fantasy 2 • Fiche de Héros Officielle
            </span>
            <span>
              Photocopie autorisée pour usage personnel uniquement - © Black
              Book Éditions
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
