import type React from "react";
import type { CharacterSheet, ComputedCharacterStats } from "../../types/cof2";

interface PrintableVitalsColumnProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
}

export const PrintableVitalsColumn: React.FC<PrintableVitalsColumnProps> = ({
  character,
  stats,
}) => {
  const pp = character.coins.pp ?? 0;
  const hasPp = pp > 0;
  const unitClass = hasPp
    ? "font-sans text-[6.5px] text-stone-600"
    : "font-sans text-[7px] text-stone-600";

  return (
    <div className="col-span-1 flex flex-col justify-between gap-1 overflow-hidden">
      {/* PV: Max + blank current box */}
      <div className="border-2 border-red-900 rounded-sm overflow-hidden bg-white text-center shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider py-0.5 uppercase">
          POINTS DE VIGUEUR
        </div>
        <div className="p-1 grid grid-cols-2 gap-1 items-stretch">
          <div className="flex flex-col items-center justify-center border-r border-stone-200 pr-1">
            <span className="text-[6.5px] font-extrabold uppercase text-stone-500">
              MAX
            </span>
            <span className="font-mono font-black text-lg text-red-700 leading-none">
              {stats.maxHp}
            </span>
          </div>
          <div className="flex flex-col items-center justify-between">
            <span className="text-[6.5px] font-bold uppercase text-stone-500">
              COURANT
            </span>
            <div className="w-full h-5 border border-stone-400 rounded-sm bg-white" />
          </div>
        </div>
      </div>

      {/* PC */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white text-center shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider py-0.5 uppercase">
          POINTS DE CHANCE
        </div>
        <div className="p-1">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <span className="font-mono font-black text-base text-amber-900 leading-none">
              {character.currentPc ?? stats.maxPc}
            </span>
            <span className="text-[7px] font-bold text-stone-600 uppercase">
              / {stats.maxPc} MAX
            </span>
          </div>
          <div className="text-[6.5px] text-stone-500 mb-1 font-semibold leading-tight">
            +10 à un test ou éviter un coup
          </div>
          {/* Diamond Checkboxes (2 rows of 6) */}
          <div className="grid grid-cols-6 gap-1 px-1">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 mx-auto border rotate-45 ${
                  i < (character.currentPc ?? stats.maxPc)
                    ? "border-amber-800 bg-amber-50"
                    : "border-stone-300 bg-stone-100"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* DR: Dice + 12 diamonds (2x6) distinguishing available maxDr */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white text-center shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider py-0.5 uppercase">
          DÉS DE RÉCUPÉRATION
        </div>
        <div className="p-1">
          <div className="flex items-center justify-center gap-1.5 mb-0.5">
            <span className="font-mono font-black text-sm text-blue-900 leading-none uppercase">
              {stats.drDice}
            </span>
            <span className="font-mono font-black text-sm text-stone-900 leading-none">
              × {stats.maxDr}
            </span>
          </div>
          <div className="text-[6.5px] text-stone-600 font-medium mb-1 leading-tight">
            Restauration = ({stats.drDice}{" "}
            {stats.finalStats.CON >= 0
              ? `+ ${stats.finalStats.CON}`
              : stats.finalStats.CON}
            ) PV
          </div>
          <div className="grid grid-cols-6 gap-1 px-1">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 mx-auto border rotate-45 ${
                  i < stats.maxDr
                    ? "border-blue-800 bg-blue-50"
                    : "border-stone-300 bg-stone-100"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* PM / PE: Max + blank current box */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white text-center shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider py-0.5 uppercase">
          {stats.energyType === "PE" ? "POINTS D'ÉGO" : "POINTS DE MANA"}
        </div>
        {stats.maxPm > 0 ? (
          <div className="p-1 grid grid-cols-2 gap-1 items-stretch">
            <div className="flex flex-col items-center justify-center border-r border-stone-200 pr-1">
              <span className="text-[6.5px] font-extrabold uppercase text-stone-500">
                MAX
              </span>
              <span className="font-mono font-black text-base text-purple-900 leading-none">
                {stats.maxPm}
              </span>
            </div>
            <div className="flex flex-col items-center justify-between">
              <span className="text-[6.5px] font-bold uppercase text-stone-500">
                COURANT
              </span>
              <div className="w-full h-5 border border-stone-400 rounded-sm bg-white" />
            </div>
          </div>
        ) : (
          <div className="p-1">
            <div className="font-mono font-black text-base text-stone-400 leading-none">
              —
            </div>
            <div className="text-[7px] font-bold uppercase text-stone-500 mt-0.5">
              Aucune magie
            </div>
          </div>
        )}
      </div>

      {/* Coins */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white text-center shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider py-0.5 uppercase">
          PIÈCES & BOURSE
        </div>
        <div className={hasPp ? "py-1 px-0.5" : "p-1"}>
          <div
            className={`flex justify-around items-center font-mono font-bold text-stone-900 ${hasPp ? "gap-0.5 text-[7.5px]" : "text-[8.5px]"}`}
          >
            {hasPp && (
              <div className="whitespace-nowrap">
                <span className="text-sky-800">{pp}</span>{" "}
                <span className={unitClass}>PP</span>
              </div>
            )}
            <div className="whitespace-nowrap">
              <span className="text-amber-800">{character.coins.po}</span>{" "}
              <span className={unitClass}>PO</span>
            </div>
            <div className="whitespace-nowrap">
              <span className="text-stone-700">{character.coins.pa}</span>{" "}
              <span className={unitClass}>PA</span>
            </div>
            <div className="whitespace-nowrap">
              <span className="text-amber-900">{character.coins.pc}</span>{" "}
              <span className={unitClass}>PC</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
