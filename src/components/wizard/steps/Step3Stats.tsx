import type React from "react";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCcw, Target, Wand, X } from "lucide-react";
import { commands } from "@platform";
import type { PointBuyEvaluation } from "../../../bindings";
import tablesData from "../../../data/base/tables.json";
import { ALL_STAT_CODES, STAT_NAMES } from "../../../engine/compendium";
import {
  type StatPoolBadge,
  type StatSlotAssignments,
  areAllStatSlotsAssigned,
  assignmentsToBaseStats,
  countAssignedStatSlots,
  getUnassignedPoolBadges,
} from "../../../hooks/wizard/statPoolHelpers";
import type {
  CharacterSheet,
  ComputedCharacterStats,
  PeopleData,
  ProfileData,
  StatCode,
} from "../../../types/cof2";
import {
  POINT_BUY_COSTS,
  POINT_BUY_MAX_WEAK_STATS,
} from "../../../utils/uiConstants";
import { SourceBadge } from "../../shared/SourceBadge";
import { Step3RacialModifiersCard } from "./Step3RacialModifiersCard";
import { Step3StatBadgePool, getStatBadgeClasses } from "./Step3StatBadgePool";

interface Step3StatsProps {
  character: CharacterSheet;
  selectedProfile: ProfileData;
  selectedPeople: PeopleData;
  computed: ComputedCharacterStats;
  arrayPreset: string;
  setArrayPreset: (preset: string) => void;
  handleAutoAssignStats: (presetId?: string) => void;
  handleSetStatValue: (stat: StatCode, val: number) => void;
  handleSelectArrayPreset?: (preset: string) => void;
  handleResetPointBuy?: () => void;
  statSlotAssignments: StatSlotAssignments;
  humanChoiceResetNotice: boolean;
  handlePlaceStatBadge: (badge: StatPoolBadge, targetStat: StatCode) => void;
  handleRemoveStatBadge: (stat: StatCode) => void;
  handleClearStatPool: () => void;
  handleSelectRacialStatChoice: (
    choiceIndex: number,
    stat: StatCode | null,
  ) => void;
  isPointBuyEnabled?: boolean;
  onOpenOptions?: () => void;
}

interface ActiveBadgeRef {
  badge: StatPoolBadge;
  sourceStat: StatCode | null;
}

interface ActiveDragState extends ActiveBadgeRef {
  x: number;
  y: number;
}

interface PendingDragState extends ActiveBadgeRef {
  pointerId: number;
  startX: number;
  startY: number;
  started: boolean;
}

const STAT_CODE_SET = new Set<string>(ALL_STAT_CODES);
const DRAG_THRESHOLD_PX = 6;

function resolveDropTarget(
  clientX: number,
  clientY: number,
): StatCode | "pool" | null {
  const el = document.elementFromPoint(clientX, clientY);
  const zone = el?.closest<HTMLElement>("[data-stat-drop-zone]")?.dataset
    .statDropZone;
  if (zone === "pool") return "pool";
  if (zone && STAT_CODE_SET.has(zone)) return zone as StatCode;
  return null;
}

function formatSigned(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

export const Step3Stats: React.FC<Step3StatsProps> = ({
  character,
  selectedProfile,
  selectedPeople,
  computed,
  arrayPreset,
  setArrayPreset,
  handleAutoAssignStats,
  handleSetStatValue,
  handleSelectArrayPreset,
  handleResetPointBuy,
  statSlotAssignments,
  humanChoiceResetNotice,
  handlePlaceStatBadge,
  handleRemoveStatBadge,
  handleClearStatPool,
  handleSelectRacialStatChoice,
  isPointBuyEnabled = false,
  onOpenOptions,
}) => {
  const isPointBuy = arrayPreset === "achat" || arrayPreset === "libre";
  const isPresetPoolMode = Boolean(arrayPreset) && !isPointBuy;
  const showPointBuyCard = isPointBuyEnabled || isPointBuy;
  const [pointBuy, setPointBuy] = useState<PointBuyEvaluation | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<ActiveBadgeRef | null>(
    null,
  );
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<
    StatCode | "pool" | null
  >(null);

  const pendingDragRef = useRef<PendingDragState | null>(null);
  const suppressNextClickRef = useRef(false);
  const latestPlaceRef = useRef(handlePlaceStatBadge);
  latestPlaceRef.current = handlePlaceStatBadge;
  const latestRemoveRef = useRef(handleRemoveStatBadge);
  latestRemoveRef.current = handleRemoveStatBadge;

  useEffect(() => {
    void arrayPreset;
    pendingDragRef.current = null;
    setSelectedBadge(null);
    setActiveDrag(null);
    setDragOverTarget(null);
  }, [arrayPreset]);

  useEffect(() => {
    if (!isPresetPoolMode) return;

    const clearDrag = () => {
      pendingDragRef.current = null;
      document.body.style.userSelect = "";
      setActiveDrag(null);
      setDragOverTarget(null);
    };

    const onPointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      if (!pending.started) {
        if (
          Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) <
          DRAG_THRESHOLD_PX
        ) {
          return;
        }
        pending.started = true;
        setSelectedBadge(null);
        document.body.style.userSelect = "none";
      }

      setActiveDrag({
        badge: pending.badge,
        sourceStat: pending.sourceStat,
        x: e.clientX,
        y: e.clientY,
      });
      setDragOverTarget(resolveDropTarget(e.clientX, e.clientY));
    };

    const onPointerEnd = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      const wasStarted = pending.started;
      clearDrag();

      if (!wasStarted) return;

      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 0);

      if (e.type !== "pointerup") return;
      const target = resolveDropTarget(e.clientX, e.clientY);
      if (target === "pool" && pending.sourceStat !== null) {
        latestRemoveRef.current(pending.sourceStat);
      } else if (target && target !== "pool") {
        latestPlaceRef.current(pending.badge, target);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [isPresetPoolMode]);

  useEffect(() => {
    if (!selectedBadge) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedBadge(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedBadge]);

  useEffect(() => {
    if (!isPointBuy) {
      setPointBuy(null);
      return;
    }
    let cancelled = false;
    commands
      .evaluatePointBuy(computed.baseStats ?? character.baseStats)
      .then((res) => {
        if (!cancelled) setPointBuy(res);
      });
    return () => {
      cancelled = true;
    };
  }, [isPointBuy, computed.baseStats, character.baseStats]);

  const poolBadges = isPresetPoolMode
    ? getUnassignedPoolBadges(arrayPreset, statSlotAssignments)
    : [];
  const placedCount = isPresetPoolMode
    ? countAssignedStatSlots(statSlotAssignments)
    : 0;
  const allPoolAssigned =
    isPresetPoolMode && areAllStatSlotsAssigned(statSlotAssignments);
  const isBaseAllocationComplete = isPointBuy
    ? Boolean(pointBuy?.isComplete)
    : allPoolAssigned;
  const effectiveBaseStats = isPointBuy
    ? (computed.baseStats ?? character.baseStats)
    : assignmentsToBaseStats(statSlotAssignments);

  const formatPointBuyOptionLabel = (v: number): string => {
    const valStr = formatSigned(v);
    if (v === -1) return `${valStr} (+1 pt)`;
    if (v === 0) return `${valStr} (0 pt)`;
    const cost = POINT_BUY_COSTS[v];
    if (cost === undefined) return valStr;
    return `${valStr} (${cost} ${cost > 1 ? "pts" : "pt"})`;
  };

  const handleBadgePointerDown = (
    badge: StatPoolBadge,
    sourceStat: StatCode | null,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pendingDragRef.current = {
      badge,
      sourceStat,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      started: false,
    };
  };

  const handleClickBadgeOrSlot = (
    targetStat: StatCode,
    assignedBadge: StatPoolBadge | null,
  ) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (selectedBadge) {
      if (selectedBadge.sourceStat === targetStat) {
        setSelectedBadge(null);
        return;
      }
      handlePlaceStatBadge(selectedBadge.badge, targetStat);
      setSelectedBadge(null);
      return;
    }
    if (assignedBadge) {
      setSelectedBadge({ badge: assignedBadge, sourceStat: targetStat });
    }
  };

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-6 shadow-sm space-y-6">
      <div className="border-b border-stone-800 pb-4">
        <h3 className="font-serif font-bold text-lg text-amber-200">
          Étape 3 : Caractéristiques
        </h3>
        <p className="text-xs text-stone-400">
          {showPointBuyCard
            ? "Choisissez une série de valeurs officielle (badges à placer) ou la méthode par achat de l'Atlas, puis sélectionnez vos modificateurs de peuple."
            : "Choisissez une série de valeurs officielle (badges à placer), puis sélectionnez vos modificateurs de peuple."}
        </p>
      </div>

      {/* Context Reminder Banner: Profile Key Stats & Racial Modifiers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-stone-950 p-4 rounded-xl border border-amber-900/60 space-y-2">
          <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-300">
            <Target className="w-4 h-4 text-amber-400" />
            <span>Caracs privilégiées pour {selectedProfile.name} :</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedProfile.primaryStats.map((st, idx) => (
              <span
                key={st}
                className="px-2 py-0.5 rounded-sm bg-amber-950/70 text-amber-300 border border-amber-700 text-xs font-mono font-semibold"
              >
                #{idx + 1} {st} ({STAT_NAMES[st]})
              </span>
            ))}
          </div>
          <div className="text-[11px] text-stone-400 leading-tight">
            Privilégiez vos valeurs les plus fortes (+4, +3, +2) sur ces 3
            caractéristiques.
          </div>
        </div>

        <Step3RacialModifiersCard
          character={character}
          selectedPeople={selectedPeople}
          isBaseAllocationComplete={isBaseAllocationComplete}
          effectiveBaseStats={effectiveBaseStats}
          humanChoiceResetNotice={humanChoiceResetNotice}
          onSelectRacialStatChoice={handleSelectRacialStatChoice}
        />
      </div>

      {/* Array Preset Selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-300 uppercase tracking-wider">
            Choix de la série de valeurs :
          </span>
          <button
            type="button"
            disabled={!arrayPreset}
            onClick={() => handleAutoAssignStats(arrayPreset)}
            className="flex items-center space-x-1.5 bg-linear-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-stone-950 font-bold px-3 py-1 rounded-md text-xs shadow-sm transition"
          >
            <Wand className="w-3.5 h-3.5" />
            <span>Répartir automatiquement selon le Profil</span>
          </button>
        </div>

        <div
          className={`grid grid-cols-1 ${showPointBuyCard ? "sm:grid-cols-4" : "sm:grid-cols-3"} gap-3`}
        >
          {tablesData.characteristicArrays.map((arr) => (
            <button
              type="button"
              key={arr.id}
              onClick={() => {
                if (arrayPreset !== arr.id) {
                  if (handleSelectArrayPreset) {
                    handleSelectArrayPreset(arr.id);
                  } else {
                    setArrayPreset(arr.id);
                  }
                }
              }}
              className={`p-3 rounded-lg border text-left transition ${
                arrayPreset === arr.id
                  ? "bg-amber-950/40 border-amber-500 shadow-md ring-1 ring-amber-500"
                  : "bg-stone-950 border-stone-800 hover:border-stone-700"
              }`}
            >
              <div className="font-semibold text-sm text-stone-200">
                {arr.name}
              </div>
              <div className="font-mono text-xs text-amber-300 my-1 font-bold">
                {arr.values.map((v) => formatSigned(v)).join(", ")}
              </div>
              <div className="text-[11px] text-stone-400">
                {arr.description}
              </div>
            </button>
          ))}

          {showPointBuyCard && (
            <button
              type="button"
              onClick={() => {
                if (!isPointBuy) {
                  if (handleSelectArrayPreset) {
                    handleSelectArrayPreset("achat");
                  } else {
                    setArrayPreset("achat");
                  }
                }
              }}
              className={`p-3 rounded-lg border text-left transition ${
                isPointBuy
                  ? "bg-amber-950/40 border-amber-500 shadow-md ring-1 ring-amber-500"
                  : "bg-stone-950 border-stone-800 hover:border-stone-700"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-sm text-stone-200">
                  Méthode par achat
                </span>
                <SourceBadge source="atlas" />
              </div>
              <div className="font-mono text-xs text-amber-300 my-1 font-bold">
                7 pts (+1 par -1, max 2)
              </div>
              <div className="text-[11px] text-stone-400">
                Règle optionnelle : achetez vos valeurs de -1 à +4.
              </div>
            </button>
          )}
        </div>

        {isPointBuy && !isPointBuyEnabled && (
          <div className="bg-sky-950/30 border border-sky-700/60 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-sky-200">
              <AlertTriangle className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                La méthode par achat (Atlas) est désactivée dans les Options,
                mais vos valeurs actuelles sont conservées intactes.
              </span>
            </div>
            {onOpenOptions && (
              <button
                type="button"
                onClick={onOpenOptions}
                className="px-2.5 py-1 rounded-sm bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] transition shrink-0"
              >
                Ouvrir Options
              </button>
            )}
          </div>
        )}
      </div>

      {/* Characteristics Attribution */}
      <div className="bg-stone-950 p-4 rounded-xl border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
          <h4 className="font-serif font-bold text-sm text-amber-300">
            Attribution des 7 Caractéristiques
          </h4>
          <div className="text-xs text-stone-400">
            {!arrayPreset ? (
              <span className="text-amber-400 font-semibold">
                Veuillez d&apos;abord sélectionner une méthode
                d&apos;attribution ci-dessus.
              </span>
            ) : !isPointBuy ? (
              <span>
                Série active :{" "}
                <strong className="text-amber-300 font-mono">
                  {tablesData.characteristicArrays
                    .find((a) => a.id === arrayPreset)
                    ?.values.map((v) => formatSigned(v))
                    .join(", ")}
                </strong>{" "}
                (glisser-déposer ou clic pour placer / échanger)
              </span>
            ) : (
              <span>Méthode par achat (valeurs de -1 à +4)</span>
            )}
          </div>
        </div>

        {isPresetPoolMode && (
          <Step3StatBadgePool
            poolBadges={poolBadges}
            placedCount={placedCount}
            selectedBadge={selectedBadge?.badge ?? null}
            selectedSourceStat={selectedBadge?.sourceStat ?? null}
            draggingBadgeId={activeDrag?.badge.id ?? null}
            isDragOverPool={dragOverTarget === "pool"}
            isDraggingPlacedBadge={activeDrag?.sourceStat != null}
            onSelectPoolBadge={(badge) => {
              if (suppressNextClickRef.current) {
                suppressNextClickRef.current = false;
                return;
              }
              setSelectedBadge((prev) =>
                prev?.badge.id === badge.id
                  ? null
                  : { badge, sourceStat: null },
              );
            }}
            onPointerDownPoolBadge={(badge, e) =>
              handleBadgePointerDown(badge, null, e)
            }
            onClickReturnToPool={() => {
              if (selectedBadge?.sourceStat) {
                handleRemoveStatBadge(selectedBadge.sourceStat);
                setSelectedBadge(null);
              }
            }}
            onClearPool={() => {
              setSelectedBadge(null);
              handleClearStatPool();
            }}
          />
        )}

        {isPointBuy && pointBuy && (
          <div className="bg-stone-900/90 border border-stone-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center space-x-1.5">
                <span className="text-stone-400">Points restants :</span>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded-sm border ${
                    pointBuy.remaining === 0 && pointBuy.isValid
                      ? "bg-emerald-950/60 text-emerald-300 border-emerald-700"
                      : pointBuy.remaining > 0 && pointBuy.isValid
                        ? "bg-amber-950/60 text-amber-300 border-amber-700"
                        : "bg-red-950/60 text-red-300 border-red-700"
                  }`}
                >
                  {pointBuy.remaining} / {pointBuy.totalBudget}
                </span>
              </div>

              <div className="flex items-center space-x-1.5">
                <span className="text-stone-400">Faiblesses (-1) :</span>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded-sm border ${
                    pointBuy.tooManyWeakStats
                      ? "bg-red-950/60 text-red-300 border-red-700"
                      : "bg-stone-950 text-stone-200 border-stone-700"
                  }`}
                >
                  {pointBuy.weakCount} / {POINT_BUY_MAX_WEAK_STATS} max
                </span>
              </div>

              <span className="text-[11px] text-stone-400 font-mono">
                Barème : -1 (+1 pt) · 0 (0) · +1 (1) · +2 (2) · +3 (4) · +4 (6)
              </span>
            </div>

            {handleResetPointBuy && (
              <button
                type="button"
                onClick={handleResetPointBuy}
                className="flex items-center space-x-1 px-2.5 py-1 rounded-sm bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Réinitialiser à 0</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALL_STAT_CODES.map((code) => {
            const isPrimary = selectedProfile.primaryStats.includes(code);
            const primaryIndex = selectedProfile.primaryStats.indexOf(code);
            const racialMod = computed.racialBonusStats[code] || 0;
            const otherMod =
              computed.otherBonusStats?.[code] ??
              (computed.pathBonusStats?.[code] ?? 0) +
                (computed.manualBonusStats?.[code] ?? 0);

            const assignedBadge = isPresetPoolMode
              ? statSlotAssignments[code]
              : null;
            const hasValue = isPointBuy
              ? true
              : isPresetPoolMode
                ? assignedBadge !== null
                : false;
            const base = isPointBuy
              ? (computed.baseStats?.[code] ?? character.baseStats[code] ?? 0)
              : (assignedBadge?.value ?? 0);
            const total = base + racialMod + otherMod;
            const creationMaxCap = selectedPeople.maxStats?.[code];
            const exceedsCreationMax =
              hasValue &&
              creationMaxCap !== undefined &&
              base + racialMod > creationMaxCap;
            const isDropHovered = isPresetPoolMode && dragOverTarget === code;
            const isBadgeSelectedHere =
              isPresetPoolMode && selectedBadge?.sourceStat === code;

            const isOptionDisabled = (v: number): boolean => {
              if (!isPointBuy || !pointBuy || v === base) return false;
              if (v === 0) return false;
              if (v === -1) {
                return pointBuy.weakCount >= POINT_BUY_MAX_WEAK_STATS;
              }
              if (v > 0) {
                const currentCost = base > 0 ? (POINT_BUY_COSTS[base] ?? 0) : 0;
                const newCost = POINT_BUY_COSTS[v];
                if (newCost === undefined) return true;
                const effectiveRemaining =
                  pointBuy.remaining - (base === -1 ? 1 : 0);
                return newCost - currentCost > effectiveRemaining;
              }
              return true;
            };

            return (
              <section
                key={code}
                aria-label={`${STAT_NAMES[code]} (${code})`}
                data-stat-drop-zone={isPresetPoolMode ? code : undefined}
                className={`flex items-center justify-between gap-2 p-3 rounded-lg border transition ${
                  isDropHovered
                    ? "bg-amber-950/35 border-amber-400 ring-2 ring-amber-500/60"
                    : isPrimary
                      ? "bg-stone-900/90 border-amber-800/60 shadow-xs ring-1 ring-amber-600/30"
                      : "bg-stone-900 border-stone-800"
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-stone-100 text-sm">
                      {STAT_NAMES[code]} ({code})
                    </span>
                    {isPrimary && (
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.2 rounded-sm font-mono">
                        Clé #{primaryIndex + 1}
                      </span>
                    )}
                    {creationMaxCap !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-sm font-mono border ${
                          exceedsCreationMax
                            ? "bg-rose-950/80 text-rose-200 border-rose-500 font-bold"
                            : "bg-stone-950 text-rose-300 border-rose-800/60"
                        }`}
                        title={`Plafond à la création pour ${selectedPeople.name}`}
                      >
                        max {formatSigned(creationMaxCap)}
                        {exceedsCreationMax ? " !" : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="w-11 h-10 rounded-lg bg-stone-950 border-2 border-amber-500/70 flex flex-col items-center justify-center font-mono shrink-0">
                      <span className="text-[7px] uppercase text-amber-300/80 font-bold leading-none">
                        TOTAL
                      </span>
                      <span
                        className={`text-sm font-black leading-tight ${
                          !hasValue
                            ? "text-stone-600"
                            : total >= 0
                              ? "text-amber-300"
                              : "text-red-400"
                        }`}
                      >
                        {hasValue ? formatSigned(total) : "—"}
                      </span>
                    </div>
                    <div className="w-10 h-8 rounded-sm bg-stone-950/90 border border-stone-700/80 flex flex-col items-center justify-center font-mono shrink-0">
                      <span className="text-[7px] text-stone-400 uppercase leading-none">
                        Init.
                      </span>
                      <span
                        className={`text-[11px] font-bold leading-tight ${
                          hasValue ? "text-stone-200" : "text-stone-600"
                        }`}
                      >
                        {hasValue ? formatSigned(base) : "—"}
                      </span>
                    </div>
                    <div className="w-10 h-8 rounded-sm bg-stone-950/90 border border-stone-700/80 flex flex-col items-center justify-center font-mono shrink-0">
                      <span className="text-[7px] text-stone-400 uppercase leading-none">
                        Peuple
                      </span>
                      <span
                        className={`text-[11px] font-bold leading-tight ${
                          racialMod > 0
                            ? "text-emerald-400"
                            : racialMod < 0
                              ? "text-red-400"
                              : "text-stone-500"
                        }`}
                      >
                        {racialMod > 0 ? `+${racialMod}` : racialMod}
                      </span>
                    </div>
                    <div className="w-10 h-8 rounded-sm bg-stone-950/90 border border-stone-700/80 flex flex-col items-center justify-center font-mono shrink-0">
                      <span className="text-[7px] text-stone-400 uppercase leading-none">
                        Autres
                      </span>
                      <span
                        className={`text-[11px] font-bold leading-tight ${
                          otherMod > 0
                            ? "text-amber-300"
                            : otherMod < 0
                              ? "text-red-400"
                              : "text-stone-500"
                        }`}
                      >
                        {otherMod > 0 ? `+${otherMod}` : otherMod}
                      </span>
                    </div>
                  </div>
                </div>

                {!arrayPreset ? (
                  <span className="text-xs font-mono text-stone-600 px-2.5 py-1.5 border border-dashed border-stone-800 rounded-md">
                    —
                  </span>
                ) : isPresetPoolMode ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {assignedBadge ? (
                      <>
                        <button
                          type="button"
                          onPointerDown={(e) =>
                            handleBadgePointerDown(assignedBadge, code, e)
                          }
                          onClick={() =>
                            handleClickBadgeOrSlot(code, assignedBadge)
                          }
                          aria-pressed={isBadgeSelectedHere}
                          className={`min-w-[3.25rem] px-3 py-1.5 rounded-lg border font-mono font-black text-sm cursor-grab active:cursor-grabbing touch-none transition select-none ${getStatBadgeClasses(assignedBadge.value, isBadgeSelectedHere)} ${activeDrag?.badge.id === assignedBadge.id ? "opacity-40" : ""}`}
                        >
                          {formatSigned(assignedBadge.value)}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedBadge?.sourceStat === code) {
                              setSelectedBadge(null);
                            }
                            handleRemoveStatBadge(code);
                          }}
                          aria-label={`Retirer la valeur de ${STAT_NAMES[code]}`}
                          title="Remettre dans le pool"
                          className="p-1 rounded-md border border-stone-700 bg-stone-950 hover:bg-stone-800 hover:border-red-700 text-stone-400 hover:text-red-300 transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleClickBadgeOrSlot(code, null)}
                        className={`min-w-[5.25rem] px-2.5 py-1.5 rounded-lg border border-dashed text-xs font-medium transition ${
                          selectedBadge
                            ? "border-amber-500 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40"
                            : "border-stone-700 bg-stone-950/70 text-stone-500 hover:border-stone-500"
                        }`}
                      >
                        {selectedBadge
                          ? `Poser ${formatSigned(selectedBadge.badge.value)}`
                          : "Déposer"}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="text-xs text-stone-400 font-medium">
                      Base :
                    </span>
                    <select
                      value={base}
                      onChange={(e) =>
                        handleSetStatValue(code, parseInt(e.target.value, 10))
                      }
                      className="bg-stone-950 border border-stone-700 rounded-sm px-2.5 py-1.5 text-xs font-mono font-bold text-amber-300 focus:border-amber-500 focus:outline-none"
                    >
                      {[-1, 0, 1, 2, 3, 4]
                        .sort((a, b) => b - a)
                        .map((v) => (
                          <option
                            key={v}
                            value={v}
                            disabled={isOptionDisabled(v)}
                          >
                            {formatPointBuyOptionLabel(v)}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {activeDrag && (
        <div
          aria-hidden="true"
          style={{ left: activeDrag.x, top: activeDrag.y }}
          className={`pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 min-w-[3.25rem] px-3 py-1.5 rounded-lg border font-mono font-black text-sm text-center shadow-xl ${getStatBadgeClasses(activeDrag.badge.value, true)}`}
        >
          {formatSigned(activeDrag.badge.value)}
        </div>
      )}
    </div>
  );
};
