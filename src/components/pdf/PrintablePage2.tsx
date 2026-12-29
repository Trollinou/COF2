import type React from "react";
import type { ResolvedCompanionStats } from "../../bindings";
import { getEffectivePathRank } from "../../engine/compendium";
import type {
  CharacterSheet,
  PathData,
  ProfileData,
  ScalingDieInfo,
} from "../../types/cof2";
import {
  estimatePathPrintChars,
  getPage2CardTypography,
} from "../../utils/printDensity";
import { ScalingDiceText } from "../shared/ScalingDiceText";
import { ActionBadges } from "../sheet/ActionBadges";

interface PrintablePage2Props {
  character: CharacterSheet;
  profile?: ProfileData | null;
  secondaryProfile?: ProfileData | null;
  learnedPaths: PathData[];
  emptySlotsCount: number;
  getPathCategoryLabel: (path: PathData) => string;
  scalingDie?: ScalingDieInfo | null;
  companions?: ResolvedCompanionStats[];
  resolvedRankEffects?: Partial<Record<string, string[]>>;
}

export const PrintablePage2: React.FC<PrintablePage2Props> = ({
  character,
  profile,
  secondaryProfile,
  learnedPaths,
  emptySlotsCount,
  getPathCategoryLabel,
  scalingDie,
  companions,
  resolvedRankEffects,
}) => {
  return (
    <div className="print-page flex flex-col justify-start font-sans select-text">
      <div className="w-full h-full max-h-full border-2 border-amber-800 p-1.5 flex flex-col justify-between bg-white overflow-hidden">
        <div className="w-full h-full border border-stone-700 p-1.5 flex flex-col justify-between overflow-hidden">
          {/* Header Block Page 2 (Height: ~16mm) */}
          <div className="flex items-center justify-between border-b-2 border-amber-900 pb-1 shrink-0">
            <div>
              <span className="font-serif font-bold text-[10px] text-amber-900 uppercase tracking-widest block">
                CHRONIQUES OUBLIÉES FANTASY • VOIES & CAPACITÉS DU HÉROS
              </span>
              <span className="font-serif font-black text-lg text-stone-900 tracking-wider uppercase leading-none">
                {character.name || "Héros"}
              </span>
            </div>
            <div className="text-right">
              <span className="font-serif font-bold text-[11px] text-stone-800 uppercase block leading-none">
                {profile?.name}
                {secondaryProfile && ` / ${secondaryProfile.name}`}
              </span>
              <span className="font-mono font-bold text-[10px] text-amber-900 leading-none">
                NIVEAU {character.level}
              </span>
            </div>
          </div>

          {/* 6 Path Slots Grid: Always exactly 3 Columns x 2 Rows */}
          <div className="flex-1 min-h-0 py-1 overflow-hidden grid grid-cols-3 grid-rows-2 gap-1.5 text-stone-900">
            {/* 1. All paths actually learned/chosen */}
            {learnedPaths.map((path) => {
              const badgeLabel = getPathCategoryLabel(path);
              const isPrestige = path.type === "prestige";
              const isGeo = path.type === "historical_geo";
              const isPro = path.type === "historical_pro";
              const isHybrid = secondaryProfile?.paths.includes(path.id);
              const preparedRanks = path.ranks.map((r) => {
                const isAcquired = character.acquiredAbilities.some(
                  (a) => a.pathId === path.id && a.rank === r.rank,
                );
                const effective = getEffectivePathRank(
                  character,
                  path.id,
                  r.rank,
                );
                const effRank = effective.rankData ?? r;
                const displayedCompanions =
                  effRank.companions && effRank.companions.length > 0
                    ? isAcquired && effRank.companions.length > 1
                      ? [
                          effRank.companions.find(
                            (c) =>
                              c.name ===
                              character.pathRankChoices?.[
                                `${path.id}_${r.rank}`
                              ],
                          ) || effRank.companions[0],
                        ]
                      : effRank.companions
                    : [];
                const resolvedEffects = isAcquired
                  ? (resolvedRankEffects?.[`${path.id}_${r.rank}`] ?? [])
                  : [];
                return {
                  raw: r,
                  isAcquired,
                  effective,
                  effRank,
                  displayedCompanions,
                  resolvedEffects,
                };
              });
              const pathTypography = getPage2CardTypography(
                estimatePathPrintChars(
                  preparedRanks.map((entry) => ({
                    title: entry.effRank.title,
                    description:
                      entry.resolvedEffects.length > 0
                        ? `${entry.effRank.description} ${entry.resolvedEffects.join(" ")}`
                        : entry.effRank.description,
                    companionBlocks: entry.displayedCompanions.length,
                  })),
                ),
              );

              return (
                <div
                  key={path.id}
                  className="h-full max-h-full border border-stone-700 rounded-sm overflow-hidden bg-white flex flex-col justify-between shadow-2xs"
                >
                  {/* Path Card Banner */}
                  <div
                    className={`text-white font-serif font-bold text-[9px] tracking-wider px-1.5 py-0.5 uppercase text-center truncate shrink-0 ${
                      isPrestige
                        ? "bg-purple-900"
                        : isGeo
                          ? "bg-emerald-800"
                          : isPro
                            ? "bg-indigo-800"
                            : isHybrid
                              ? "bg-amber-900"
                              : "bg-amber-800"
                    }`}
                  >
                    <div className="leading-tight">{path.name}</div>
                    <div className="text-[6.5px] font-sans font-normal opacity-90 tracking-normal -mt-0.5">
                      {badgeLabel}
                    </div>
                  </div>

                  {/* Ranks List */}
                  <div className="p-1 flex-1 flex flex-col justify-start divide-y divide-stone-200 overflow-hidden">
                    {preparedRanks.map(
                      ({
                        raw: r,
                        isAcquired,
                        effective,
                        effRank,
                        displayedCompanions,
                        resolvedEffects,
                      }) => (
                        <div
                          key={r.rank}
                          className={`flex items-start gap-1 ${pathTypography.rowClass}`}
                        >
                          <span
                            className={`w-2.5 h-2.5 mt-0.5 shrink-0 flex items-center justify-center border border-stone-800 rounded-[2px] text-[6.5px] font-bold ${
                              isAcquired
                                ? "bg-amber-700 text-white"
                                : "bg-white text-transparent"
                            }`}
                          >
                            {isAcquired ? "✓" : ""}
                          </span>
                          <div className="flex-1">
                            <strong className="text-stone-950">
                              {r.rank}. {effRank.title}
                              {effective.isDivineAbility ? ` (Divin)` : ""}
                            </strong>{" "}
                            <ActionBadges rank={effRank} variant="print" />
                            {resolvedEffects.length > 0 && (
                              <span className="inline-flex flex-wrap gap-0.5 ml-1 align-baseline">
                                {resolvedEffects.map((effect, eIdx) => (
                                  <span
                                    key={`eff_${eIdx}`}
                                    className="inline-block px-1 py-0 rounded-[2px] bg-amber-100 text-amber-950 border border-amber-400 font-mono font-bold text-[6.5px] leading-tight"
                                  >
                                    <ScalingDiceText
                                      text={effect}
                                      scalingDie={scalingDie}
                                      variant="print"
                                    />
                                  </span>
                                ))}
                              </span>
                            )}
                            <span className="text-stone-900">
                              {" : "}
                              <ScalingDiceText
                                text={effRank.description}
                                scalingDie={scalingDie}
                                disabled={Boolean(
                                  effRank.scalingDieTargetIndexed,
                                )}
                                variant="print"
                              />
                            </span>
                            {displayedCompanions.length > 0 && (
                              <div
                                className={`mt-0.5 text-amber-950 font-mono bg-amber-50/70 p-0.5 rounded-sm border border-amber-200 ${pathTypography.companionClass}`}
                              >
                                {displayedCompanions.map((comp, cIdx) => {
                                  const resolvedComp =
                                    companions?.find(
                                      (c) =>
                                        c.pathId === path.id &&
                                        c.rank === r.rank &&
                                        c.name === comp.name,
                                    ) ?? null;
                                  const displayHp = resolvedComp?.hp ?? comp.hp;
                                  const displayDef =
                                    resolvedComp?.defense ?? comp.defense;
                                  const displayInit =
                                    resolvedComp?.initiative ?? comp.initiative;

                                  return (
                                    <div key={cIdx}>
                                      <strong>🐾 {comp.name}</strong>{" "}
                                      {comp.category
                                        ? `(${comp.category}) `
                                        : ""}
                                      {displayHp ? `• PV: ${displayHp} ` : ""}
                                      {displayDef
                                        ? `• DEF: ${displayDef} `
                                        : ""}
                                      {displayInit
                                        ? `• Init: ${displayInit} `
                                        : ""}
                                      {comp.attacks &&
                                        comp.attacks.length > 0 && (
                                          <>
                                            {"• Atk: "}
                                            <ScalingDiceText
                                              text={comp.attacks
                                                .map((a, aIdx) => {
                                                  const resolvedAtk =
                                                    resolvedComp?.attacks[aIdx];
                                                  const atkBonusLabel =
                                                    resolvedAtk?.attackBonus
                                                      ? a.attackBonus &&
                                                        resolvedAtk.attackBonus !==
                                                          a.attackBonus
                                                        ? `${resolvedAtk.attackBonus} (${a.attackBonus})`
                                                        : resolvedAtk.attackBonus
                                                      : a.attackBonus;
                                                  return atkBonusLabel
                                                    ? `${a.name} [${atkBonusLabel} • DM ${a.damage}]`
                                                    : `${a.name} [DM ${a.damage}]`;
                                                })
                                                .join(", ")}
                                              scalingDie={scalingDie}
                                              variant="print"
                                            />
                                          </>
                                        )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              );
            })}

            {/* 2. Empty / Free Slot Cards up to 6 total (reinforces the 6 non-racial paths limit) */}
            {Array.from({ length: emptySlotsCount }).map((_, slotIdx) => {
              const slotNumber = learnedPaths.length + slotIdx + 1;
              const isLastSlot = slotNumber === 6;

              return (
                <div
                  key={`empty-slot-${slotIdx}`}
                  className="h-full max-h-full border border-dashed border-stone-400 rounded-sm overflow-hidden bg-stone-50/60 flex flex-col justify-between shadow-2xs"
                >
                  <div className="bg-stone-600 text-white font-serif font-bold text-[9px] tracking-wider px-1.5 py-0.5 uppercase text-center shrink-0">
                    <div>EMPLACEMENT LIBRE • VOIE {slotNumber} / 6</div>
                    <div className="text-[6.5px] font-sans font-normal opacity-90 tracking-normal -mt-0.5">
                      {isLastSlot
                        ? "NOUVELLE VOIE / VOIE DE PRESTIGE"
                        : "NOUVELLE VOIE DE PROFIL OU HYBRIDE"}
                    </div>
                  </div>
                  <div className="p-1.5 flex-1 flex flex-col justify-around text-[8px] text-stone-500">
                    {[1, 2, 3, 4, 5].map((rank) => (
                      <div key={rank} className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 border border-stone-400 rounded-[2px]" />
                        <span className="font-semibold text-stone-700">
                          Rang {rank} :
                        </span>
                        <div className="flex-1 border-b border-stone-300 h-2.5" />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Official Sheet Footer Line (Height: ~5mm) */}
          <div className="border-t border-stone-400 pt-0.5 flex items-center justify-between text-[7px] text-stone-500 shrink-0">
            <span>Chroniques Oubliées Fantasy 2 • Voies & Spécialités</span>
            <span>
              Impression autorisée pour usage personnel uniquement - © Black
              Book Éditions
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
