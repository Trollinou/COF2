import type React from "react";
import { AlertTriangle, ShieldCheck, Sparkles } from "lucide-react";
import type { MagicEquipmentSummary } from "../../../types/cof2";
import { MAGIC_SETTING_LABELS } from "./equipmentLabels";

interface MagicSummaryBannerProps {
  summary: MagicEquipmentSummary;
}

export const MagicSummaryBanner: React.FC<MagicSummaryBannerProps> = ({
  summary,
}) => {
  const ratio =
    summary.recommendedTotalLimit > 0
      ? Math.min(
          100,
          Math.round(
            (summary.totalMagicLevel / summary.recommendedTotalLimit) * 100,
          ),
        )
      : summary.totalMagicLevel > 0
        ? 100
        : 0;

  return (
    <div className="bg-stone-900 border border-purple-900/50 rounded-xl p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-purple-400" />
          <h4 className="font-serif font-bold text-amber-200 text-sm">
            Magie &amp; Règles de cumul
          </h4>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-200 border border-purple-700/60 font-mono">
            {MAGIC_SETTING_LABELS[summary.setting]} • max {summary.maxStack}{" "}
            bonus
          </span>
        </div>
        <div className="text-xs font-mono text-stone-300">
          NM porté :{" "}
          <strong
            className={
              summary.exceedsTotalLimit ? "text-red-400" : "text-purple-300"
            }
          >
            {summary.totalMagicLevel}
          </strong>{" "}
          / {summary.recommendedTotalLimit}
          <span className="text-stone-500 ml-2">
            (majeur ≤ {summary.recommendedMajorItemCap})
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full rounded-full bg-stone-950 overflow-hidden border border-stone-800">
        <div
          className={`h-full transition-all ${
            summary.exceedsTotalLimit ? "bg-red-500" : "bg-purple-500"
          }`}
          style={{ width: `${ratio}%` }}
        />
      </div>

      {/* Brulepeste alert */}
      {summary.brulepestePenalty > 0 && (
        <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-700/70 flex items-start gap-2 text-xs text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>
            <strong>
              Brûlepeste active : -{summary.brulepestePenalty} à tous les tests
            </strong>{" "}
            (niveau de magie {summary.totalMagicLevel} / seuil{" "}
            {summary.brulepesteThreshold}). Rappel informatif : le malus
            n&apos;est pas soustrait automatiquement des jets affichés.
          </span>
        </div>
      )}

      {/* Shield overflow crit RD */}
      {summary.shieldOverflowCritRd > 0 && (
        <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-800/60 flex items-center gap-2 text-[11px] text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>
            Option RD critiques :{" "}
            <strong>RD +{summary.shieldOverflowCritRd}</strong> contre les coups
            critiques (bonus bouclier/armure non cumulé).
          </span>
        </div>
      )}

      {/* Superseded bonuses */}
      {summary.supersededBonuses.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300/90">
            Bonus non cumulés (ignorés)
          </div>
          <ul className="space-y-1 text-[11px] text-stone-300">
            {summary.supersededBonuses.map((s, idx) => (
              <li
                key={`${s.parameter}-${s.supersededSource}-${idx}`}
                className="bg-stone-950/70 border border-amber-900/40 rounded-sm px-2.5 py-1.5"
              >
                <span className="font-semibold text-amber-200">
                  {s.parameter}
                </span>{" "}
                :{" "}
                <span className="line-through text-stone-400">
                  {s.supersededSource} (+{s.supersededValue})
                </span>{" "}
                remplacé par{" "}
                <strong>
                  {s.keptSources.join(" + ")} (+{s.keptValue})
                </strong>
                {s.note ? (
                  <span className="text-stone-400"> — {s.note}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Slot & property warnings */}
      {(summary.slotWarnings.length > 0 ||
        summary.propertyWarnings.length > 0 ||
        summary.overCapItems.length > 0) && (
        <div className="space-y-1">
          {summary.overCapItems.length > 0 && (
            <div className="p-2 rounded-sm bg-amber-950/30 border border-amber-800/50 text-[11px] text-amber-300">
              Au-dessus du plafond recommandé (NM{" "}
              {summary.recommendedMajorItemCap}) :{" "}
              <strong>{summary.overCapItems.join(", ")}</strong>
            </div>
          )}
          {summary.slotWarnings.map((w, idx) => (
            <div
              key={`slot-${idx}`}
              className="p-2 rounded-sm bg-amber-950/30 border border-amber-800/50 flex items-start gap-1.5 text-[11px] text-amber-200"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
          {summary.propertyWarnings.map((w, idx) => (
            <div
              key={`prop-${idx}`}
              className="p-2 rounded-sm bg-stone-950 border border-stone-700 text-[11px] text-stone-300"
            >
              {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
