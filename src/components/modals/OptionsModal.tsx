import type React from "react";
import { useEffect, useId, useState } from "react";
import {
  BookOpen,
  KeyRound,
  Lock,
  LockOpen,
  RotateCcw,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import {
  ATLAS_RULES,
  type AppOptions,
  type AtlasRuleId,
  type BaseRulesOptions,
  COMPAGNON_RULES,
  type CompagnonRuleId,
  COURONNE_RULES,
  type CouronneRuleId,
  type ExtensionBookId,
  type MagicSetting,
  type UnlockedBooks,
  countActiveOptions,
} from "../../config/sourceBooks";
import { SourceBadge } from "../shared/SourceBadge";
import { BookUnlockPanel } from "./BookUnlockPanel";

interface OptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: AppOptions;
  unlockedBooks: UnlockedBooks;
  initialUnlockBook?: ExtensionBookId | null;
  onUnlockBook: (book: ExtensionBookId) => void;
  onUpdateBaseRules: (patch: Partial<BaseRulesOptions>) => void;
  onSetMagicSetting: (setting: MagicSetting) => void;
  onToggleAtlasRule: (rule: AtlasRuleId) => void;
  onToggleCompagnonRule: (rule: CompagnonRuleId) => void;
  onToggleCouronneRule: (rule: CouronneRuleId) => void;
  onSetAllAtlasRules: (enabled: boolean) => void;
  onSetAllCompagnonRules: (enabled: boolean) => void;
  onSetAllCouronneRules: (enabled: boolean) => void;
  onReset: () => void;
}

export const OptionsModal: React.FC<OptionsModalProps> = ({
  isOpen,
  onClose,
  options,
  unlockedBooks,
  initialUnlockBook = null,
  onUnlockBook,
  onUpdateBaseRules,
  onSetMagicSetting,
  onToggleAtlasRule,
  onToggleCompagnonRule,
  onToggleCouronneRule,
  onSetAllAtlasRules,
  onSetAllCompagnonRules,
  onSetAllCouronneRules,
  onReset,
}) => {
  const idPrefix = useId();
  const [unlockingBook, setUnlockingBook] = useState<ExtensionBookId | null>(
    initialUnlockBook,
  );

  useEffect(() => {
    if (!isOpen) return;
    setUnlockingBook(initialUnlockBook ?? null);
  }, [isOpen, initialUnlockBook]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCount = countActiveOptions(options);
  const allAtlasEnabled = ATLAS_RULES.every((r) => options.atlasRules[r.id]);
  const allCompagnonEnabled = COMPAGNON_RULES.every(
    (r) => options.compagnonRules[r.id],
  );
  const allCouronneEnabled = COURONNE_RULES.every(
    (r) => options.couronneRules[r.id],
  );
  const isAtlasUnlocked = unlockedBooks.atlas;
  const isCompagnonUnlocked = unlockedBooks.compagnon;
  const isCouronneUnlocked = unlockedBooks.couronne;

  const handleBookUnlocked = (book: ExtensionBookId) => {
    onUnlockBook(book);
    setUnlockingBook(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="options-modal-title"
    >
      <button
        type="button"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 bg-black/80 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-stone-900 border border-amber-800/70 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-linear-to-r from-amber-950/90 via-stone-900 to-amber-950/90 px-5 py-4 border-b border-amber-900/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500 text-stone-950 shadow-md">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="options-modal-title"
                className="font-serif font-bold text-lg text-amber-200"
              >
                Options &amp; Extensions
              </h3>
              <p className="text-xs text-stone-400">
                Sélectionnez les extensions et règles optionnelles prises en
                compte dans l&apos;application.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les options"
            className="text-stone-400 hover:text-stone-200 p-1.5 rounded-lg hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          {/* Core book (always active) */}
          <div className="bg-stone-950/80 border border-stone-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-serif font-bold text-sm text-stone-100">
                  Livre de Base (COF2)
                </div>
                <p className="text-xs text-stone-400">
                  8 peuples, 14 profils (dont l&apos;option Profil Hybride) et
                  règles fondamentales.
                </p>
              </div>
              <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 font-mono font-semibold shrink-0">
                Toujours actif
              </span>
            </div>

            <div className="space-y-2 pt-2 border-t border-stone-800/80">
              <label className="flex items-start justify-between gap-4 p-2.5 rounded-lg border border-stone-800 bg-stone-900/50 cursor-pointer hover:border-stone-700 transition">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-stone-100">
                    RD critiques bouclier / armure
                  </div>
                  <p className="text-[11px] text-stone-400 leading-relaxed">
                    Si une armure et un bouclier sont tous deux magiques et non
                    cumulés en DEF, le bonus non retenu est converti en RD
                    contre les coups critiques.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={options.baseRules.shieldOverflowCritRd}
                  onChange={() =>
                    onUpdateBaseRules({
                      shieldOverflowCritRd:
                        !options.baseRules.shieldOverflowCritRd,
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded-sm border-stone-600 bg-stone-900 text-amber-500 accent-amber-500 cursor-pointer shrink-0"
                />
              </label>

              <div className="p-2.5 rounded-lg border border-stone-800 bg-stone-900/50 space-y-2">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-stone-100">
                      Brûlepeste (alerte &amp; rappel)
                    </div>
                    <p className="text-[11px] text-stone-400 leading-relaxed">
                      Signale un malus de -1 à tous les tests par niveau de
                      magie excédant le seuil autorisé (bandeau d&apos;alerte et
                      note situationnelle).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={options.baseRules.brulepeste}
                    onChange={() =>
                      onUpdateBaseRules({
                        brulepeste: !options.baseRules.brulepeste,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded-sm border-stone-600 bg-stone-900 text-amber-500 accent-amber-500 cursor-pointer shrink-0"
                  />
                </label>
                {options.baseRules.brulepeste && (
                  <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-stone-800/70">
                    <label
                      htmlFor={`${idPrefix}-brulepeste-override`}
                      className="text-[11px] text-stone-300"
                    >
                      Seuil personnalisé (vide = plafond du cadre)
                    </label>
                    <input
                      id={`${idPrefix}-brulepeste-override`}
                      type="number"
                      min={0}
                      placeholder="Auto"
                      value={
                        options.baseRules.brulepesteThresholdOverride ?? ""
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === "") {
                          onUpdateBaseRules({
                            brulepesteThresholdOverride: null,
                          });
                        } else {
                          const parsed = Number.parseInt(raw, 10);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            onUpdateBaseRules({
                              brulepesteThresholdOverride: parsed,
                            });
                          }
                        }
                      }}
                      className="w-20 bg-stone-950 border border-stone-700 rounded-sm px-2 py-1 text-xs font-mono text-amber-200 text-center focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 1: Atlas & Optional Rules */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <h4 className="font-serif font-bold text-sm text-sky-200 uppercase tracking-wider">
                  Atlas &amp; Règles Optionnelles
                </h4>
                {isAtlasUnlocked ? (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 font-mono font-semibold">
                    <LockOpen className="w-2.5 h-2.5" />
                    Déverrouillé
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700 font-mono font-semibold">
                    <Lock className="w-2.5 h-2.5" />
                    Verrouillé
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isAtlasUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSetAllAtlasRules(!allAtlasEnabled)}
                    className="text-[11px] font-medium text-sky-300 hover:text-sky-200 px-2 py-0.5 rounded-sm border border-sky-800/70 bg-sky-950/40 hover:bg-sky-950/70 transition"
                  >
                    {allAtlasEnabled ? "Tout désactiver" : "Tout activer"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setUnlockingBook("atlas")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-200 hover:text-white px-2.5 py-1 rounded-sm border border-sky-600/70 bg-sky-950/60 hover:bg-sky-900/70 transition"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Déverrouiller</span>
                  </button>
                )}
              </div>
            </div>

            {unlockingBook === "atlas" && !isAtlasUnlocked && (
              <BookUnlockPanel
                book="atlas"
                onUnlocked={handleBookUnlocked}
                onCancel={() => setUnlockingBook(null)}
              />
            )}

            <div className="space-y-2">
              {ATLAS_RULES.map((rule) => {
                const checked = options.atlasRules[rule.id];
                return (
                  <label
                    key={rule.id}
                    className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border transition ${
                      !isAtlasUnlocked
                        ? "opacity-50 cursor-not-allowed bg-stone-950/50 border-stone-800"
                        : checked
                          ? "cursor-pointer bg-sky-950/25 border-sky-600/70 shadow-xs"
                          : "cursor-pointer bg-stone-950/70 border-stone-800 hover:border-stone-700"
                    }`}
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif font-bold text-sm text-stone-100">
                          {rule.label}
                        </span>
                        <SourceBadge source="atlas" size="md" />
                      </div>
                      <p className="text-xs text-stone-400 leading-relaxed">
                        {rule.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isAtlasUnlocked}
                      checked={checked}
                      onChange={() => onToggleAtlasRule(rule.id)}
                      className="mt-1 h-4 w-4 rounded-sm border-stone-600 bg-stone-900 text-sky-500 focus:ring-sky-500 accent-sky-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                  </label>
                );
              })}
              <div
                className={`p-3.5 rounded-xl border transition space-y-2.5 ${
                  !isAtlasUnlocked
                    ? "opacity-50 bg-stone-950/50 border-stone-800"
                    : options.atlasRules.magicSetting !== "classic"
                      ? "bg-sky-950/25 border-sky-600/70 shadow-xs"
                      : "bg-stone-950/70 border-stone-800"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-serif font-bold text-sm text-stone-100">
                      Cadre de magie (objets magiques)
                    </span>
                    <SourceBadge source="atlas" size="md" />
                  </div>
                  <p className="text-xs text-stone-400 leading-relaxed">
                    Classique : 1 bonus magique max / paramètre (limite = niv.).
                    High Fantasy : 2 bonus cumulables (limite = 2× niv.). Low
                    Fantasy : magie rare (limite = niv. / 4).
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "classic", label: "Classique" },
                      { id: "high_fantasy", label: "High Fantasy" },
                      { id: "low_fantasy", label: "Low Fantasy" },
                    ] as const
                  ).map((opt) => {
                    const active = options.atlasRules.magicSetting === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isAtlasUnlocked}
                        onClick={() => onSetMagicSetting(opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition disabled:cursor-not-allowed ${
                          active
                            ? "bg-sky-600 border-sky-400 text-stone-950 shadow-sm"
                            : "bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-600"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Compagnon */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <h4 className="font-serif font-bold text-sm text-amber-200 uppercase tracking-wider">
                  Compagnon
                </h4>
                {isCompagnonUnlocked ? (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 font-mono font-semibold">
                    <LockOpen className="w-2.5 h-2.5" />
                    Déverrouillé
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700 font-mono font-semibold">
                    <Lock className="w-2.5 h-2.5" />
                    Verrouillé
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isCompagnonUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSetAllCompagnonRules(!allCompagnonEnabled)}
                    className="text-[11px] font-medium text-amber-300 hover:text-amber-200 px-2 py-0.5 rounded-sm border border-amber-800/70 bg-amber-950/40 hover:bg-amber-950/70 transition"
                  >
                    {allCompagnonEnabled ? "Tout désactiver" : "Tout activer"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setUnlockingBook("compagnon")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200 hover:text-white px-2.5 py-1 rounded-sm border border-amber-600/70 bg-amber-950/60 hover:bg-amber-900/70 transition"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Déverrouiller</span>
                  </button>
                )}
              </div>
            </div>

            {unlockingBook === "compagnon" && !isCompagnonUnlocked && (
              <BookUnlockPanel
                book="compagnon"
                onUnlocked={handleBookUnlocked}
                onCancel={() => setUnlockingBook(null)}
              />
            )}

            <div className="space-y-2">
              {COMPAGNON_RULES.map((rule) => {
                const checked = options.compagnonRules[rule.id];
                return (
                  <label
                    key={rule.id}
                    className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border transition ${
                      !isCompagnonUnlocked
                        ? "opacity-50 cursor-not-allowed bg-stone-950/50 border-stone-800"
                        : checked
                          ? "cursor-pointer bg-amber-950/30 border-amber-600/70 shadow-xs"
                          : "cursor-pointer bg-stone-950/70 border-stone-800 hover:border-stone-700"
                    }`}
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif font-bold text-sm text-stone-100">
                          {rule.label}
                        </span>
                        <SourceBadge source="compagnon" size="md" />
                      </div>
                      <p className="text-xs text-stone-400 leading-relaxed">
                        {rule.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isCompagnonUnlocked}
                      checked={checked}
                      onChange={() => onToggleCompagnonRule(rule.id)}
                      className="mt-1 h-4 w-4 rounded-sm border-stone-600 bg-stone-900 text-amber-500 focus:ring-amber-500 accent-amber-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Section 3: Couronne */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-400" />
                <h4 className="font-serif font-bold text-sm text-teal-200 uppercase tracking-wider">
                  Couronne
                </h4>
                {isCouronneUnlocked ? (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 font-mono font-semibold">
                    <LockOpen className="w-2.5 h-2.5" />
                    Déverrouillé
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700 font-mono font-semibold">
                    <Lock className="w-2.5 h-2.5" />
                    Verrouillé
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isCouronneUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSetAllCouronneRules(!allCouronneEnabled)}
                    className="text-[11px] font-medium text-teal-300 hover:text-teal-200 px-2 py-0.5 rounded-sm border border-teal-800/70 bg-teal-950/40 hover:bg-teal-950/70 transition"
                  >
                    {allCouronneEnabled ? "Tout désactiver" : "Tout activer"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setUnlockingBook("couronne")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-200 hover:text-white px-2.5 py-1 rounded-sm border border-teal-600/70 bg-teal-950/60 hover:bg-teal-900/70 transition"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Déverrouiller</span>
                  </button>
                )}
              </div>
            </div>

            {unlockingBook === "couronne" && !isCouronneUnlocked && (
              <BookUnlockPanel
                book="couronne"
                onUnlocked={handleBookUnlocked}
                onCancel={() => setUnlockingBook(null)}
              />
            )}

            <div className="space-y-2">
              {COURONNE_RULES.map((rule) => {
                const checked = options.couronneRules[rule.id];
                return (
                  <label
                    key={rule.id}
                    className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border transition ${
                      !isCouronneUnlocked
                        ? "opacity-50 cursor-not-allowed bg-stone-950/50 border-stone-800"
                        : checked
                          ? "cursor-pointer bg-teal-950/30 border-teal-600/70 shadow-xs"
                          : "cursor-pointer bg-stone-950/70 border-stone-800 hover:border-stone-700"
                    }`}
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif font-bold text-sm text-stone-100">
                          {rule.label}
                        </span>
                        <SourceBadge source="couronne" size="md" />
                      </div>
                      <p className="text-xs text-stone-400 leading-relaxed">
                        {rule.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isCouronneUnlocked}
                      checked={checked}
                      onChange={() => onToggleCouronneRule(rule.id)}
                      className="mt-1 h-4 w-4 rounded-sm border-stone-600 bg-stone-900 text-teal-500 focus:ring-teal-500 accent-teal-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="bg-stone-950/90 px-5 py-3.5 border-t border-stone-800 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={activeCount === 0}
            onClick={onReset}
            className="flex items-center gap-1.5 text-xs font-medium text-stone-400 hover:text-stone-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Réinitialiser (Base seul)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold transition shadow-sm"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
