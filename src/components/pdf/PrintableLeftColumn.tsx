import type React from "react";
import { getAgeCategoryLabel } from "../../utils/ageCategories";
import {
  formatAgeWithUnit,
  formatHeightWithUnit,
  formatWeightWithUnit,
} from "../../utils/measurements";
import {
  getEffectivePeopleDisplayName,
  STAT_NAMES,
} from "../../engine/compendium";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  PeopleData,
  ProfileData,
  StatCode,
} from "../../types/cof2";

const STAT_DISPLAY_ORDER: StatCode[] = [
  "FOR",
  "AGI",
  "CON",
  "PER",
  "INT",
  "VOL",
  "CHA",
];

interface PrintableLeftColumnProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  people?: PeopleData | null;
  profile?: ProfileData | null;
  secondaryProfile?: ProfileData | null;
}

export const PrintableLeftColumn: React.FC<PrintableLeftColumnProps> = ({
  character,
  stats,
  people,
  profile,
  secondaryProfile,
}) => {
  const allKnownLanguages = Array.from(
    new Set([
      ...stats.languagesInfo.automaticLanguages,
      ...(character.languages || []),
    ]),
  );

  return (
    <div className="col-span-2 flex flex-col justify-between gap-1 overflow-hidden">
      {/* Game Title */}
      <div className="flex flex-col justify-center text-center border-b-2 border-amber-900 pb-1 shrink-0">
        <span className="font-serif font-black text-[11px] tracking-[0.2em] text-amber-900 uppercase">
          CHRONIQUES OUBLIÉES
        </span>
        <span className="font-serif font-extrabold text-base tracking-[0.28em] text-stone-900 uppercase -mt-0.5">
          FANTASY
        </span>
        <div className="w-20 h-0.5 bg-amber-700 mx-auto mt-0.5" />
      </div>

      {/* Framed Image / Portrait Space */}
      <div className="flex-1 min-h-[18mm] border-2 border-stone-700 rounded-sm bg-stone-50/40 flex items-center justify-center relative overflow-hidden">
        {character.portrait ? (
          <img
            src={character.portrait}
            alt={`Portrait de ${character.name || "Héros"}`}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <span className="font-serif text-[8.5px] tracking-[0.25em] uppercase text-stone-400 select-none">
            Portrait
          </span>
        )}
      </div>

      {/* Player Name */}
      <div className="border border-stone-700 rounded-sm px-2 py-0.5 bg-white flex items-center gap-1.5 text-[8px] shrink-0">
        <span className="font-bold text-amber-950 uppercase text-[7.5px] shrink-0">
          Joueur :
        </span>
        <span className="font-semibold text-stone-900 min-w-0 flex-1 truncate">
          {character.playerName || "—"}
        </span>
      </div>

      {/* Characteristics Table */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider text-center py-0.5 uppercase">
          CARACTÉRISTIQUES
        </div>
        <div className="grid grid-cols-12 bg-stone-100 text-[7px] font-bold text-stone-600 border-b border-stone-400 py-0.5 px-1 text-center">
          <span className="col-span-3 text-left pl-0.5">CARAC</span>
          <span className="col-span-3">TOTAL</span>
          <span className="col-span-2">INIT.</span>
          <span className="col-span-2">RAC.</span>
          <span className="col-span-2">AUT.</span>
        </div>
        <div className="divide-y divide-stone-200">
          {STAT_DISPLAY_ORDER.map((code) => {
            const mod = stats.finalStats[code];
            const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
            const baseVal =
              stats.baseStats?.[code] ?? character.baseStats[code] ?? 0;
            const racialMod = stats.racialBonusStats?.[code] ?? 0;
            const otherMod =
              stats.otherBonusStats?.[code] ??
              (stats.pathBonusStats?.[code] ?? 0) +
                (character.manualStatBonuses?.[code] ?? 0);

            return (
              <div
                key={code}
                className="grid grid-cols-12 items-center py-0.5 px-1 text-center"
              >
                <span
                  className="col-span-3 text-left pl-0.5 font-bold text-[8.5px] text-stone-800"
                  title={STAT_NAMES[code]}
                >
                  {code}
                </span>
                <span className="col-span-3 font-mono font-black text-xs text-stone-950 bg-amber-50/70 border border-amber-800 rounded-sm mx-0.5 leading-tight">
                  {modStr}
                </span>
                <span className="col-span-2 font-mono font-semibold text-[8px] text-stone-700 bg-stone-50 border border-stone-300 rounded-sm mx-[1px] leading-tight">
                  {baseVal >= 0 ? `+${baseVal}` : `${baseVal}`}
                </span>
                <span className="col-span-2 font-mono font-semibold text-[8px] text-stone-700 bg-stone-50 border border-stone-300 rounded-sm mx-[1px] leading-tight">
                  {racialMod > 0 ? `+${racialMod}` : `${racialMod}`}
                </span>
                <span className="col-span-2 font-mono font-semibold text-[8px] text-stone-700 bg-stone-50 border border-stone-300 rounded-sm mx-[1px] leading-tight">
                  {otherMod > 0 ? `+${otherMod}` : `${otherMod}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Identity / Profile Box: Peuple, Famille, Profil, Idéal héroïque, Travers */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider text-center py-0.5 uppercase">
          IDENTITÉ &amp; PROFIL
        </div>
        <div className="divide-y divide-stone-200 text-[8px]">
          <div className="py-0.5 px-1.5 flex items-baseline gap-1.5">
            <span className="font-bold text-amber-950 uppercase text-[7px] shrink-0">
              Peuple :
            </span>
            <span className="font-semibold text-stone-900 min-w-0 truncate">
              {getEffectivePeopleDisplayName(character, people) || "—"}
            </span>
          </div>
          <div className="py-0.5 px-1.5 flex items-baseline gap-1.5">
            <span className="font-bold text-amber-950 uppercase text-[7px] shrink-0">
              Famille :
            </span>
            <span className="font-semibold text-stone-900 min-w-0 truncate">
              {character.profileFamily || profile?.family || "—"}
            </span>
          </div>
          <div className="py-0.5 px-1.5 flex items-baseline gap-1.5">
            <span className="font-bold text-amber-950 uppercase text-[7px] shrink-0">
              Profil :
            </span>
            <span className="font-bold text-stone-900 min-w-0 truncate">
              {profile?.name || "—"}
              {secondaryProfile && ` / ${secondaryProfile.name}`}
            </span>
          </div>
          <div className="py-0.5 px-1.5 flex items-baseline gap-1.5">
            <span className="font-bold text-amber-950 uppercase text-[7px] shrink-0">
              Idéal héroïque :
            </span>
            <span
              className="text-stone-800 italic min-w-0 truncate"
              title={character.ideal || "—"}
            >
              {character.ideal || "—"}
            </span>
          </div>
          <div className="py-0.5 px-1.5 flex items-baseline gap-1.5">
            <span className="font-bold text-amber-950 uppercase text-[7px] shrink-0">
              Travers :
            </span>
            <span
              className="text-stone-800 italic min-w-0 truncate"
              title={character.flaw || "—"}
            >
              {character.flaw || "—"}
            </span>
          </div>
        </div>
      </div>

      {/* Description & Mensurations Block */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider text-center py-0.5 uppercase">
          DESCRIPTION &amp; TRAITS
        </div>
        <div className="p-1.5 text-[8px] text-stone-800 leading-snug space-y-0.5">
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            <span>
              <strong>Âge :</strong>{" "}
              {character.age
                ? formatAgeWithUnit(character.age)
                : people?.startingAge || "—"}
              {character.startingAgeCategory
                ? ` (${getAgeCategoryLabel(character.startingAgeCategory)})`
                : ""}
            </span>
            <span>
              <strong>Sexe :</strong> {character.sex || "—"}
            </span>
            <span>
              <strong>Taille :</strong>{" "}
              {character.height
                ? formatHeightWithUnit(character.height)
                : people?.heightRange || "—"}
            </span>
            <span>
              <strong>Poids :</strong>{" "}
              {character.weight
                ? formatWeightWithUnit(character.weight)
                : people?.weightRange || "—"}
            </span>
          </div>
          <div>
            <strong>Langues :</strong>{" "}
            {allKnownLanguages.join(", ") || "Commun"}
            {stats.languagesInfo.literacy === "illiterate" && " (illettré)"}
            {stats.languagesInfo.literacy === "hesitant" &&
              " (lecture hésitante)"}
          </div>
          {stats.languagesInfo.intNote && (
            <div className="text-[7.5px] italic text-stone-600">
              {stats.languagesInfo.intNote}
            </div>
          )}
          {(character.secondaryTalents?.length || 0) > 0 && (
            <div>
              <strong>Talents sec. (+3) :</strong>{" "}
              {character.secondaryTalents?.join(", ")}
            </div>
          )}
          {(character.physicalTraits || people?.physicalTraits) && (
            <div className="pt-0.5 border-t border-stone-200 italic text-stone-600 text-[7.5px] leading-tight line-clamp-3">
              {character.physicalTraits || people?.physicalTraits}
            </div>
          )}
        </div>
      </div>

      {/* Attacks Box */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider text-center py-0.5 uppercase">
          ATTAQUES
        </div>
        <div className="grid grid-cols-12 bg-stone-100 text-[7.5px] font-bold text-stone-600 border-b border-stone-400 py-0.5 px-1 text-center">
          <span className="col-span-4 text-left pl-1">TYPE</span>
          <span className="col-span-4">TOTAL</span>
          <span className="col-span-4">BASE</span>
        </div>
        <div className="divide-y divide-stone-200 text-[8.5px]">
          <div className="grid grid-cols-12 items-center py-0.5 px-1 text-center">
            <span className="col-span-4 text-left pl-1 font-bold text-stone-800">
              Contact
            </span>
            <span className="col-span-4 font-mono font-black text-[11px] text-stone-900 bg-amber-50 border border-amber-300 rounded-sm mx-0.5">
              {stats.attacks.contact >= 0
                ? `+${stats.attacks.contact}`
                : stats.attacks.contact}
            </span>
            <span className="col-span-4 font-mono text-[7.5px] text-stone-600">
              +{stats.bab} {stats.contactAttackStat || "FOR"}
            </span>
          </div>

          <div className="grid grid-cols-12 items-center py-0.5 px-1 text-center">
            <span className="col-span-4 text-left pl-1 font-bold text-stone-800">
              Distance
            </span>
            <span className="col-span-4 font-mono font-black text-[11px] text-stone-900 bg-amber-50 border border-amber-300 rounded-sm mx-0.5">
              {stats.attacks.distance >= 0
                ? `+${stats.attacks.distance}`
                : stats.attacks.distance}
            </span>
            <span className="col-span-4 font-mono text-[7.5px] text-stone-600">
              +{stats.bab} {stats.distanceAttackStat || "AGI"}
            </span>
          </div>

          <div className="grid grid-cols-12 items-center py-0.5 px-1 text-center">
            <span className="col-span-4 text-left pl-1 font-bold text-stone-800">
              Magique
            </span>
            <span className="col-span-4 font-mono font-black text-[11px] text-stone-900 bg-amber-50 border border-amber-300 rounded-sm mx-0.5">
              {stats.attacks.magique >= 0
                ? `+${stats.attacks.magique}`
                : stats.attacks.magique}
            </span>
            <span className="col-span-4 font-mono text-[7.5px] text-stone-600">
              +{stats.bab} VOL
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
