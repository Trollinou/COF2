import { useEffect, useRef, useState } from "react";
import type React from "react";
import type { ComputedCharacterStats } from "../../types/cof2";
import {
  AlertTriangle,
  Dices,
  Info,
  Shield,
  Zap,
  Swords,
  Crosshair,
  Wand2,
} from "lucide-react";

interface CombatDefensesCardProps {
  stats: ComputedCharacterStats;
}

export const CombatDefensesCard: React.FC<CombatDefensesCardProps> = ({
  stats,
}) => {
  const brulepestePenalty = stats.magicSummary?.brulepestePenalty ?? 0;
  const magicDef = stats.magicBonusDefense ?? 0;
  const parryDef = stats.parryingBonusDefense ?? 0;
  const magicAtk = stats.magicBonusAttackMagic ?? 0;
  const scalingDie = stats.scalingDie;
  const scalingLabel = scalingDie?.label ?? "d4";
  const scalingTierRange = scalingDie?.tierRange ?? "1-5";
  const scalingBonusSteps = scalingDie?.bonusSteps ?? 0;
  const scalingSources = scalingDie?.bonusSources ?? [];
  const [isDiePopoverOpen, setIsDiePopoverOpen] = useState(false);
  const [isDieHovered, setIsDieHovered] = useState(false);
  const dieCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDiePopoverOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        dieCardRef.current &&
        !dieCardRef.current.contains(event.target as Node)
      ) {
        setIsDiePopoverOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDiePopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDiePopoverOpen]);

  const showDiePopover = isDiePopoverOpen || isDieHovered;

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 shadow-sm space-y-3">
      <h3 className="font-serif font-bold text-amber-200 text-base border-b border-stone-800 pb-2">
        Combat &amp; Défenses
      </h3>

      {brulepestePenalty > 0 && (
        <div className="p-2 rounded-lg bg-red-950/50 border border-red-700/70 flex items-center gap-2 text-[11px] text-red-200">
          <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span>
            <strong>Brûlepeste : -{brulepestePenalty} à tous les tests</strong>{" "}
            (rappel)
          </span>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.25fr)] gap-2">
        {/* Scaling Die */}
        <div ref={dieCardRef} className="relative">
          <button
            type="button"
            onMouseEnter={() => setIsDieHovered(true)}
            onMouseLeave={() => setIsDieHovered(false)}
            onClick={() => setIsDiePopoverOpen((prev) => !prev)}
            onBlur={() => setIsDiePopoverOpen(false)}
            aria-expanded={showDiePopover}
            aria-label={`Dé évolutif ${scalingLabel}, niveau ${scalingTierRange}`}
            className={`relative w-full h-full bg-stone-950/70 border rounded-lg px-2 py-2.5 flex flex-col justify-between text-center transition focus:outline-none focus:ring-2 focus:ring-amber-500/70 ${
              scalingBonusSteps > 0
                ? "border-amber-700/70 hover:border-amber-500/80"
                : "border-stone-800 hover:border-stone-700"
            }`}
          >
            <Info className="w-3 h-3 text-stone-500 absolute top-1.5 right-1.5" />
            <div className="flex items-center justify-center space-x-1 text-[10px] sm:text-[11px] text-amber-300 font-semibold tracking-tight whitespace-nowrap mb-1">
              <Dices className="w-3.5 h-3.5 shrink-0" />
              <span>DÉ ÉVOLUTIF</span>
            </div>
            <div
              className={`text-3xl font-extrabold font-mono ${
                scalingBonusSteps > 0 ? "text-amber-300" : "text-amber-100"
              }`}
            >
              {scalingLabel}
            </div>
            <div className="text-[10px] text-stone-400 mt-1 leading-tight">
              Niv. {scalingTierRange}
              {scalingBonusSteps > 0 && (
                <span className="text-amber-300 font-semibold">
                  {` +${scalingBonusSteps}`}
                </span>
              )}
              {scalingBonusSteps < 0 && (
                <span className="text-red-300 font-semibold">
                  {` ${scalingBonusSteps}`}
                </span>
              )}
            </div>
          </button>

          {showDiePopover && (
            <div
              role="tooltip"
              className="absolute left-0 top-full mt-2 z-30 w-64 rounded-xl border border-amber-700/70 bg-stone-950 p-3 text-left text-[11px] text-stone-200 shadow-2xl space-y-2"
            >
              <div className="font-serif font-bold text-amber-200 flex items-center justify-between border-b border-stone-800 pb-1">
                <span>Dé évolutif (d4°)</span>
                <span className="font-mono text-amber-300">{scalingLabel}</span>
              </div>

              <div className="space-y-1 text-stone-300">
                <div className="flex items-center justify-between">
                  <span className="text-stone-400">Palier de niveau</span>
                  <span className="font-mono">
                    Niv. {scalingTierRange} → {scalingDie?.baseLabel ?? "d4"}
                  </span>
                </div>

                {scalingSources.map((src, idx) => (
                  <div
                    key={`${src.label}-${idx}`}
                    className="flex items-center justify-between gap-2 text-amber-200"
                  >
                    <span className="truncate">{src.label}</span>
                    <span className="font-mono shrink-0">
                      {src.steps >= 0 ? `+${src.steps}` : src.steps} cran
                      {Math.abs(src.steps) > 1 ? "s" : ""}
                    </span>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-stone-800 pt-1 font-semibold">
                  <span className="text-stone-400">Valeur active</span>
                  <span className="font-mono text-amber-100">
                    {scalingLabel}
                  </span>
                </div>

                {(scalingDie?.diceCount ?? 1) > 1 && (
                  <div className="text-[10px] text-amber-300/90 font-mono">
                    Multiples : ex. 2d4° → {2 * (scalingDie?.diceCount ?? 1)}d
                    {scalingDie?.diceSides ?? 6}
                  </div>
                )}
              </div>

              <div className="text-[10px] text-stone-400 border-t border-stone-800 pt-1.5">
                {scalingDie?.nextTierLevel && scalingDie?.nextTierLabel ? (
                  <span>
                    Prochain palier :{" "}
                    <strong className="text-stone-200 font-mono">
                      Niv. {scalingDie.nextTierLevel} →{" "}
                      {scalingDie.nextTierLabel}
                    </strong>
                  </span>
                ) : (
                  <span>Palier maximum atteint</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Initiative */}
        <div className="bg-stone-950/70 border border-stone-800 rounded-lg px-2 py-2.5 flex flex-col justify-between text-center">
          <div className="flex items-center justify-center space-x-1 text-[10px] sm:text-[11px] text-amber-300 font-semibold tracking-tight whitespace-nowrap mb-1">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>INITIATIVE</span>
          </div>
          <div className="text-3xl font-extrabold text-amber-100 font-mono">
            {stats.initiative}
          </div>
          <div className="text-[10px] text-stone-400 mt-1 leading-tight">
            10 + PER(
            {stats.finalStats.PER >= 0
              ? `+${stats.finalStats.PER}`
              : stats.finalStats.PER}
            ){stats.pathBonusInitiative > 0 && ` +${stats.pathBonusInitiative}`}
          </div>
        </div>

        {/* Defense */}
        <div className="bg-stone-950/70 border border-stone-800 rounded-lg px-2.5 py-2.5 flex flex-col justify-between text-center">
          <div className="flex items-center justify-center space-x-1 text-[10px] sm:text-[11px] text-amber-300 font-semibold whitespace-nowrap mb-1">
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span>DÉFENSE</span>
          </div>
          <div className="text-3xl font-extrabold text-amber-100 font-mono">
            {stats.defense}
          </div>
          <div className="text-[10px] text-stone-400 mt-1 leading-tight">
            10 + {stats.defenseStat || "AGI"}(
            {stats.effectiveAgi >= 0
              ? `+${stats.effectiveAgi}`
              : stats.effectiveAgi}
            {stats.defenseStatSource ? ` [${stats.defenseStatSource}]` : ""})
            {stats.armorDefense > 0 && ` + Armure(+${stats.armorDefense})`}
            {stats.shieldDefense > 0 && ` + Bouclier(+${stats.shieldDefense})`}
            {magicDef > 0 && (
              <span className="text-purple-300 font-semibold">
                {` + Magie(+${magicDef})`}
              </span>
            )}
            {parryDef > 0 && (
              <span className="text-purple-300 font-semibold">
                {` + Parade(+${parryDef})`}
              </span>
            )}
            {stats.pathBonusDefense > 0 &&
              ` + Voies(+${stats.pathBonusDefense})`}
          </div>
        </div>
      </div>

      {/* Attack values */}
      <div className="space-y-2 pt-2 border-t border-stone-800">
        <div className="flex items-center justify-between text-xs bg-stone-950/40 p-2 rounded-sm border border-stone-800">
          <div className="flex items-center space-x-2 text-stone-300">
            <Swords className="w-3.5 h-3.5 text-amber-400" />
            <span>Attaque au Contact :</span>
          </div>
          <div className="font-mono font-bold text-amber-300">
            d20{" "}
            {stats.attacks.contact >= 0
              ? `+ ${stats.attacks.contact}`
              : `- ${Math.abs(stats.attacks.contact)}`}
            <span className="text-stone-500 font-normal ml-1 text-[10px]">
              (Niv + {stats.contactAttackStat || "FOR"}
              {stats.contactAttackStatSource
                ? ` [${stats.contactAttackStatSource}]`
                : ""}
              {stats.pathBonusAttacks.contact > 0
                ? ` +${stats.pathBonusAttacks.contact} voie`
                : ""}
              )
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs bg-stone-950/40 p-2 rounded-sm border border-stone-800">
          <div className="flex items-center space-x-2 text-stone-300">
            <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
            <span>Attaque à Distance :</span>
          </div>
          <div className="font-mono font-bold text-emerald-300">
            d20{" "}
            {stats.attacks.distance >= 0
              ? `+ ${stats.attacks.distance}`
              : `- ${Math.abs(stats.attacks.distance)}`}
            <span className="text-stone-500 font-normal ml-1 text-[10px]">
              (Niv + {stats.distanceAttackStat || "AGI"}
              {stats.distanceAttackStatSource
                ? ` [${stats.distanceAttackStatSource}]`
                : ""}
              {stats.pathBonusAttacks.distance > 0
                ? ` +${stats.pathBonusAttacks.distance} voie`
                : ""}
              )
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs bg-stone-950/40 p-2 rounded-sm border border-stone-800">
          <div className="flex items-center space-x-2 text-stone-300">
            <Wand2 className="w-3.5 h-3.5 text-purple-400" />
            <span>Attaque Magique :</span>
          </div>
          <div className="font-mono font-bold text-purple-300">
            d20{" "}
            {stats.attacks.magique >= 0
              ? `+ ${stats.attacks.magique}`
              : `- ${Math.abs(stats.attacks.magique)}`}
            <span className="text-stone-500 font-normal ml-1 text-[10px]">
              (Niv + VOL
              {stats.pathBonusAttacks.magique > 0
                ? ` +${stats.pathBonusAttacks.magique} voie`
                : ""}
              {magicAtk > 0 ? ` +${magicAtk} sceptre` : ""})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
