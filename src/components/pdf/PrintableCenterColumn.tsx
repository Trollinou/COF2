import type React from "react";
import type {
  ActionRank,
  ArmorItem,
  CharacterSheet,
  CharacterWeaponInstance,
  ComputedCharacterStats,
  PathData,
  PeopleData,
  StatCode,
} from "../../types/cof2";
import { getEffectivePathRank } from "../../engine/compendium";
import {
  estimatePathPrintChars,
  getPage1RacialTypography,
} from "../../utils/printDensity";
import { isDiversityOriginPath } from "../../utils/uiConstants";
import { ActionBadges } from "../sheet/ActionBadges";
import { ScalingDiceText } from "../shared/ScalingDiceText";
import {
  formatArmorCustomizationSummary,
  formatMagicItemForPrint,
  formatWeaponElementalSuffix,
  formatWeaponSecondaryNotes,
} from "../sheet/tabs/equipmentLabels";
import { PrintableVitalsColumn } from "./PrintableVitalsColumn";

interface PrintableCenterColumnProps {
  character: CharacterSheet;
  stats: ComputedCharacterStats;
  people?: PeopleData | null;
  armor?: ArmorItem | null;
  shield?: ArmorItem | null;
  racialPath?: PathData | null;
  replacedRacial: { path: PathData; rank1: ActionRank } | null;
  filledWeapons: CharacterWeaponInstance[];
  emptyWeaponsCount?: number;
}

export const PrintableCenterColumn: React.FC<PrintableCenterColumnProps> = ({
  character,
  stats,
  people,
  armor,
  shield,
  racialPath,
  replacedRacial,
  filledWeapons,
}) => {
  const resolvedDiversity = stats.resolvedHumanDiversity ?? null;
  const contactWeapons = filledWeapons.filter(
    (w) => w.isEquipped !== false && w.category === "contact",
  );
  const distanceWeapons = filledWeapons.filter(
    (w) => w.isEquipped !== false && w.category !== "contact",
  );
  const emptyContactCount = Math.max(0, 2 - contactWeapons.length);
  const emptyDistanceCount = Math.max(0, 2 - distanceWeapons.length);

  const armorCustom =
    character.equippedArmorCustom ??
    (armor ? (character.armorCustomizations?.[armor.id] ?? null) : null);
  const shieldCustom =
    character.equippedShieldCustom ??
    (shield ? (character.armorCustomizations?.[shield.id] ?? null) : null);
  const armorDisplayName = armorCustom?.customName?.trim() || armor?.name || "";
  const shieldDisplayName =
    shieldCustom?.customName?.trim() || shield?.name || "";
  const armorCustomSummary = formatArmorCustomizationSummary(armorCustom);
  const shieldCustomSummary = formatArmorCustomizationSummary(shieldCustom);
  const extraDefenseBonus =
    stats.pathBonusDefense +
    (stats.magicBonusDefense ?? 0) +
    (stats.parryingBonusDefense ?? 0);
  const allMagicItems = character.magicItems ?? [];
  const sortedMagicItems = [
    ...allMagicItems.filter((m) => m.equipped !== false),
    ...allMagicItems.filter((m) => m.equipped === false),
  ];
  const magicItemsPrintText = sortedMagicItems
    .map(formatMagicItemForPrint)
    .join(", ");
  const estimatedExtraLines =
    sortedMagicItems.length > 0
      ? Math.min(3, Math.ceil(magicItemsPrintText.length / 75))
      : 0;

  const pathCategoryTitle =
    racialPath?.type === "domain"
      ? "VOIE DE DOMAINE"
      : racialPath?.type === "mage"
        ? "VOIE DU MAGE"
        : "VOIE DU PEUPLE";

  const renderWeaponSection = (
    sectionLabel: string,
    weapons: CharacterWeaponInstance[],
    emptyCount: number,
    defaultCategory: "contact" | "distance",
  ) => (
    <>
      <tr className="bg-amber-50/70 text-amber-950 border-y border-stone-300 text-[7px] font-bold uppercase tracking-wider">
        <td colSpan={3} className="py-0.5 px-1.5 text-left">
          {sectionLabel}
        </td>
      </tr>
      {weapons.map((w) => {
        const atkInfo = stats.computedWeapons?.find(
          (cw) => cw.weaponId === w.id,
        ) ?? {
          atkBonus:
            defaultCategory === "contact"
              ? stats.attacks.contact
              : stats.attacks.distance,
          statUsed: (defaultCategory === "contact" ? "FOR" : "AGI") as StatCode,
          isSubstituted: false,
          dmBonus: "",
          effectiveDamage: w.damage,
          effectiveRange: w.range,
          critMin: 20,
          critRange: "20",
          extraDamageNotes: [] as string[],
        };
        const displayDmg = atkInfo.effectiveDamage || w.damage;
        const displayRange = atkInfo.effectiveRange || w.range;
        const elemSuffix = formatWeaponElementalSuffix(w);
        const secondaryNotes = formatWeaponSecondaryNotes(w);
        return (
          <tr key={w.id} className="text-stone-900 border-b border-stone-200">
            <td className="py-0.5 px-1.5 font-semibold text-left">
              {w.name}
              {atkInfo.isSubstituted && (
                <span className="ml-1 text-[7px] bg-stone-200 text-stone-800 px-1 py-0.2 rounded-sm font-mono">
                  {atkInfo.statUsed}
                </span>
              )}
              {atkInfo.critMin < 20 && (
                <span className="ml-1 text-[6.5px] text-rose-800 font-mono">
                  ({atkInfo.critRange})
                </span>
              )}
            </td>
            <td className="py-0.5 px-1 text-center font-mono font-bold">
              1d20{" "}
              {atkInfo.atkBonus >= 0
                ? `+ ${atkInfo.atkBonus}`
                : `${atkInfo.atkBonus}`}
            </td>
            <td className="py-0.5 px-1 text-center font-mono">
              <strong>
                <ScalingDiceText
                  text={displayDmg}
                  scalingDie={stats.scalingDie}
                  variant="print"
                />
                {atkInfo.dmBonus ? ` ${atkInfo.dmBonus}` : ""}
                {elemSuffix ? (
                  <>
                    {" "}
                    <ScalingDiceText
                      text={elemSuffix}
                      scalingDie={stats.scalingDie}
                      variant="print"
                    />
                  </>
                ) : (
                  ""
                )}
              </strong>
              {displayRange && (
                <span className="ml-1 text-[7.5px] text-stone-600 font-sans">
                  ({displayRange})
                </span>
              )}
              {secondaryNotes.length > 0 && (
                <div className="text-[6.5px] leading-tight text-amber-950 font-sans">
                  <ScalingDiceText
                    text={secondaryNotes.join(" • ")}
                    scalingDie={stats.scalingDie}
                    variant="print"
                  />
                </div>
              )}
            </td>
          </tr>
        );
      })}
      {Array.from({ length: emptyCount }).map((_, i) => (
        <tr
          key={`empty-${defaultCategory}-${i}`}
          className="text-stone-400 h-4"
        >
          <td className="py-0.5 px-1.5 border-b border-stone-200" />
          <td className="py-0.5 px-1 text-center font-mono text-stone-400 border-b border-stone-200">
            1d20 +
          </td>
          <td className="py-0.5 px-1 border-b border-stone-200" />
        </tr>
      ))}
    </>
  );

  return (
    <div className="col-span-3 flex flex-col justify-between gap-1 overflow-hidden">
      {/* Merged Header (Cols 2+3): Character Name & Level */}
      <div className="flex items-stretch gap-2 shrink-0">
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-stone-800 bg-amber-50/40 px-3 py-0.5 rounded-sm">
          <span className="font-serif font-black text-lg text-stone-900 tracking-wide uppercase truncate max-w-full">
            {character.name || "Héros sans nom"}
          </span>
          <span className="text-[8px] font-bold tracking-widest text-amber-900 uppercase -mt-0.5">
            NOM DU PERSONNAGE
          </span>
        </div>

        <div className="w-11 h-11 border-2 border-amber-800 rounded-full flex flex-col items-center justify-center bg-amber-50 text-stone-900 shadow-xs shrink-0 self-center">
          <span className="text-[7px] font-extrabold text-amber-900 uppercase leading-none">
            NIV.
          </span>
          <span className="font-mono font-black text-lg leading-none text-stone-900">
            {character.level}
          </span>
        </div>
      </div>

      {/* Split Zone: Col 2 (2/3 of 3/5 = 2/5) | Col 3 (1/3 of 3/5 = 1/5) */}
      <div className="grid grid-cols-3 gap-1.5 shrink-0 items-stretch">
        {/* Col 2: Voie du Peuple / Mage / Domaine */}
        <div className="col-span-2 border border-stone-700 rounded-sm overflow-hidden bg-white flex flex-col justify-between shadow-2xs">
          <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider px-1.5 py-0.5 uppercase text-center truncate shrink-0">
            <div className="leading-tight truncate">
              {racialPath?.name || people?.name || "—"}
            </div>
            <div className="text-[6.5px] font-sans font-normal opacity-90 tracking-normal -mt-0.5">
              {pathCategoryTitle}
            </div>
          </div>

          <div className="p-1 flex-1 flex flex-col justify-between divide-y divide-stone-200 overflow-hidden">
            {(() => {
              const preparedRacialRanks = racialPath
                ? racialPath.ranks.map((r) => {
                    const effRank =
                      getEffectivePathRank(character, racialPath.id, r.rank)
                        .rankData ?? r;
                    const isAcquired = character.acquiredAbilities.some(
                      (a) => a.pathId === racialPath.id && a.rank === r.rank,
                    );
                    const displayedCompanions =
                      r.companions && r.companions.length > 0
                        ? isAcquired && r.companions.length > 1
                          ? [
                              r.companions.find(
                                (c) =>
                                  c.name ===
                                  character.pathRankChoices?.[
                                    `${racialPath.id}_${r.rank}`
                                  ],
                              ) || r.companions[0],
                            ]
                          : r.companions
                        : [];
                    return {
                      raw: r,
                      effRank,
                      isAcquired,
                      displayedCompanions,
                    };
                  })
                : [];
              const extraMetrics = replacedRacial
                ? [
                    {
                      title: `${replacedRacial.path.name} ${replacedRacial.rank1.title}`,
                      description: replacedRacial.rank1.description,
                    },
                  ]
                : [];
              const racialTypography = getPage1RacialTypography(
                estimatePathPrintChars([
                  ...preparedRacialRanks.map((entry) => ({
                    title: entry.effRank.title,
                    description: entry.effRank.description,
                    companionBlocks: entry.displayedCompanions.length,
                  })),
                  ...extraMetrics,
                ]),
              );

              return preparedRacialRanks.map(
                ({ raw: r, effRank, isAcquired, displayedCompanions }) => (
                  <div
                    key={r.rank}
                    className={`flex items-start gap-1 ${racialTypography.rowClass}`}
                  >
                    <span
                      className={`w-2.5 h-2.5 mt-0.5 shrink-0 flex items-center justify-center border border-stone-800 rounded-xs text-[6.5px] font-bold ${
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
                      </strong>{" "}
                      <ActionBadges rank={effRank} variant="print" />
                      <span className="text-stone-900">
                        {" : "}
                        <ScalingDiceText
                          text={effRank.description}
                          scalingDie={stats.scalingDie}
                          disabled={Boolean(effRank.scalingDieTargetIndexed)}
                          variant="print"
                        />
                      </span>
                      {isDiversityOriginPath(racialPath?.id) &&
                        r.rank === 1 &&
                        resolvedDiversity && (
                          <span className="text-amber-900 font-semibold">
                            {" "}
                            {resolvedDiversity.originId === "historical"
                              ? `[${resolvedDiversity.replacementTrade || resolvedDiversity.effectiveDomains[0]} (+5)]`
                              : `[${resolvedDiversity.originLabel} : ${resolvedDiversity.effectiveDomains.filter(Boolean).join(", ")} (+3)]`}
                          </span>
                        )}
                      {displayedCompanions.length > 0 && (
                        <div
                          className={`mt-0.5 text-amber-950 font-mono bg-amber-50/70 p-0.5 rounded-sm border border-amber-200 ${racialTypography.companionClass}`}
                        >
                          {displayedCompanions.map((comp, cIdx) => {
                            const resolvedComp =
                              stats.companions?.find(
                                (c) =>
                                  c.pathId === racialPath?.id &&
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
                                {comp.category ? `(${comp.category}) ` : ""}
                                {displayHp ? `• PV: ${displayHp} ` : ""}
                                {displayDef ? `• DEF: ${displayDef} ` : ""}
                                {displayInit ? `• Init: ${displayInit} ` : ""}
                                {comp.attacks && comp.attacks.length > 0 && (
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
                                      scalingDie={stats.scalingDie}
                                      variant="print"
                                    />
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {r.rank === 1 && replacedRacial && (
                        <div
                          className={`mt-0.5 p-0.5 bg-emerald-50 border border-emerald-300 rounded-sm text-stone-900 ${racialTypography.companionClass}`}
                        >
                          <strong className="text-emerald-900">
                            Capacité ({replacedRacial.path.name} •{" "}
                            {replacedRacial.rank1.title}) :{" "}
                          </strong>
                          <ScalingDiceText
                            text={replacedRacial.rank1.description}
                            scalingDie={stats.scalingDie}
                            disabled={Boolean(
                              replacedRacial.rank1.scalingDieTargetIndexed,
                            )}
                            variant="print"
                          />
                          {isDiversityOriginPath(replacedRacial.path.id) &&
                            resolvedDiversity && (
                              <span className="text-emerald-900 font-semibold">
                                {" "}
                                {resolvedDiversity.originId === "historical"
                                  ? `[${resolvedDiversity.replacementTrade || resolvedDiversity.effectiveDomains[0]} (+5)]`
                                  : `[${resolvedDiversity.originLabel} : ${resolvedDiversity.effectiveDomains.filter(Boolean).join(", ")} (+3)]`}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              );
            })()}
          </div>
        </div>

        {/* Col 3: Vitals */}
        <PrintableVitalsColumn character={character} stats={stats} />
      </div>

      {/* Scaling Die, Initiative & Defense Breakdown */}
      <div className="grid grid-cols-[22fr_22fr_56fr] gap-1 shrink-0">
        <div className="border border-stone-700 rounded-sm p-1 bg-white text-center">
          <div className="text-[7px] font-bold uppercase text-stone-600">
            DÉ ÉVOLUTIF
          </div>
          <div className="font-mono font-black text-sm text-stone-900 leading-tight">
            {stats.scalingDie?.label ?? "d4"}
          </div>
          <div className="text-[6.5px] text-stone-500">
            Niv. {stats.scalingDie?.tierRange ?? "1-5"}
            {(stats.scalingDie?.bonusSteps ?? 0) > 0
              ? ` (+${stats.scalingDie?.bonusSteps})`
              : ""}
          </div>
        </div>

        <div className="border border-stone-700 rounded-sm p-1 bg-white text-center">
          <div className="text-[7px] font-bold uppercase text-stone-600">
            INITIATIVE
          </div>
          <div className="font-mono font-black text-sm text-stone-900 leading-tight">
            {stats.initiative}
          </div>
          <div className="text-[6.5px] text-stone-500">
            10 + PER (
            {stats.finalStats.PER >= 0
              ? `+${stats.finalStats.PER}`
              : stats.finalStats.PER}
            )
          </div>
        </div>

        <div className="border border-stone-700 rounded-sm p-1 bg-white">
          <div className="grid grid-cols-5 text-center items-center">
            <div>
              <div className="text-[6.5px] font-bold uppercase text-stone-600">
                DÉFENSE
              </div>
              <div className="font-mono font-black text-sm text-stone-900 leading-tight">
                {stats.defense}
              </div>
            </div>
            <div>
              <div className="text-[6.5px] font-semibold text-stone-500 uppercase">
                {stats.defenseStat || "AGI"}
              </div>
              <div className="font-mono text-[11px] font-bold text-stone-800">
                {stats.effectiveAgi >= 0
                  ? `+${stats.effectiveAgi}`
                  : stats.effectiveAgi}
              </div>
            </div>
            <div>
              <div className="text-[6.5px] font-semibold text-stone-500 uppercase">
                ARMURE
              </div>
              <div
                className="font-mono text-[11px] font-bold text-stone-800 truncate"
                title={armor ? `${armor.name} (+${armor.def})` : "0"}
              >
                {armor ? `+${armor.def}` : "0"}
              </div>
            </div>
            <div>
              <div className="text-[6.5px] font-semibold text-stone-500 uppercase">
                BOUCLIER
              </div>
              <div
                className="font-mono text-[11px] font-bold text-stone-800 truncate"
                title={shield ? `${shield.name} (+${shield.def})` : "0"}
              >
                {shield ? `+${shield.def}` : "0"}
              </div>
            </div>
            <div>
              <div className="text-[6.5px] font-semibold text-stone-500 uppercase">
                VOIES/MAG.
              </div>
              <div className="font-mono text-[11px] font-bold text-stone-800">
                {extraDefenseBonus >= 0
                  ? `+${extraDefenseBonus}`
                  : extraDefenseBonus}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Weapons Table (Contact & Distance separated) */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white shrink-0">
        <div className="bg-amber-800 text-white font-serif font-bold text-[9px] tracking-wider px-2 py-0.5 uppercase">
          ARMES & ATTAQUES
        </div>
        <table className="w-full text-[8px] border-collapse">
          <thead>
            <tr className="bg-stone-100 text-stone-700 border-b border-stone-400 text-center font-bold">
              <th className="py-0.5 px-1.5 text-left w-5/12">Arme</th>
              <th className="py-0.5 px-1 w-3/12">Attaque</th>
              <th className="py-0.5 px-1 w-4/12">Dommages & Portée</th>
            </tr>
          </thead>
          <tbody>
            {renderWeaponSection(
              "Armes de contact",
              contactWeapons,
              emptyContactCount,
              "contact",
            )}
            {renderWeaponSection(
              "Armes à distance",
              distanceWeapons,
              emptyDistanceCount,
              "distance",
            )}
          </tbody>
        </table>
      </div>

      {/* Tactical Notes (above Equipment, matching style with handwritten lines) */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white flex-1 flex flex-col min-h-[16mm]">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider px-2 py-0.5 uppercase shrink-0">
          RAPPELS &amp; MODIFICATEURS
        </div>
        <div className="p-1.5 text-[7.5px] text-stone-800 leading-snug flex-1 flex flex-col justify-between">
          {stats.situationalNotes.length > 0 && (
            <div className="space-y-0.5">
              {stats.situationalNotes.map((note, idx) => (
                <div key={idx} className="flex items-start gap-1">
                  <span className="font-bold text-amber-800">•</span>
                  <span>
                    <ScalingDiceText
                      text={note}
                      scalingDie={stats.scalingDie}
                      variant="print"
                    />
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="flex-1 flex flex-col justify-evenly pt-1">
            {Array.from({
              length: Math.max(1, 5 - stats.situationalNotes.length),
            }).map((_, i) => (
              <div
                key={i}
                className="border-b border-dashed border-stone-300 h-3"
              />
            ))}
          </div>
        </div>
      </div>

      {/* Equipment & Inventory Box (fills remaining height with blank lines) */}
      <div className="border border-stone-700 rounded-sm overflow-hidden bg-white flex-[1.2] flex flex-col min-h-[16mm]">
        <div className="bg-amber-800 text-white font-serif font-bold text-[8.5px] tracking-wider px-2 py-0.5 uppercase shrink-0">
          ÉQUIPEMENT & INVENTAIRE
        </div>
        <div className="p-1.5 text-[8px] text-stone-800 leading-snug flex-1 flex flex-col justify-between">
          <div>
            <span className="font-bold">Armure :</span>{" "}
            {armor
              ? `${armorDisplayName}${
                  armorCustomSummary ? ` [${armorCustomSummary}]` : ""
                } (DEF +${stats.armorDefense}${
                  (stats.baseArmorPenalty ?? 0) > 0
                    ? `, malus -${stats.armorPenalty ?? 0}`
                    : ""
                })`
              : "Aucune"}
            {shield
              ? `, ${shieldDisplayName}${
                  shieldCustomSummary ? ` [${shieldCustomSummary}]` : ""
                } (DEF +${shield.def})`
              : ""}
            .{" "}
            {sortedMagicItems.length > 0 && (
              <>
                <span className="font-bold">Objets magiques :</span>{" "}
                <ScalingDiceText
                  text={magicItemsPrintText}
                  scalingDie={stats.scalingDie}
                  variant="print"
                />
                .{" "}
              </>
            )}
            <span className="font-bold">Sac :</span>{" "}
            {character.inventory && character.inventory.length > 0 ? (
              <ScalingDiceText
                text={character.inventory
                  .map(
                    (item) =>
                      `${item.name}${item.quantity > 1 ? ` (x${item.quantity})` : ""}`,
                  )
                  .join(", ")}
                scalingDie={stats.scalingDie}
                variant="print"
              />
            ) : (
              "Équipement de départ standard."
            )}
          </div>
          <div className="flex-1 flex flex-col justify-evenly pt-1">
            {Array.from({ length: Math.max(1, 4 - estimatedExtraLines) }).map(
              (_, i) => (
                <div
                  key={i}
                  className="border-b border-dashed border-stone-300 h-3"
                />
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
