import type React from "react";
import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Code,
  FileText,
  Layout,
  Lightbulb,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Sword,
  Target,
  UserCheck,
  Zap,
} from "lucide-react";
import type {
  ActionRank,
  RankChoiceOption,
  RankModifiers,
  ScalingBonusRule,
  StatSubstitutionRule,
  WeaponModifierRule,
} from "../../../../src/types/cof2.ts";
import { BonusesEditorSection } from "./modifiers/BonusesEditorSection";
import { StatsNotesChoicesSection } from "./modifiers/StatsNotesChoicesSection";
import { WeaponAndSubstitutionsSection } from "./modifiers/WeaponAndSubstitutionsSection";

interface ModifiersBuilderProps {
  modifiers?: RankModifiers;
  rank: ActionRank;
  onChange: (updated?: RankModifiers) => void;
}

type PresetType =
  | "stat"
  | "finesse"
  | "defRank"
  | "weaponTag"
  | "tactical"
  | "statToDef";

export const ModifiersBuilder: React.FC<ModifiersBuilderProps> = ({
  modifiers,
  rank,
  onChange,
}) => {
  const [viewMode, setViewMode] = useState<"visual" | "json">("visual");
  const [showAddMenu, setShowAddMenu] = useState<boolean>(false);
  const [showPresetsMenu, setShowPresetsMenu] = useState<boolean>(false);

  const currentMod: RankModifiers = modifiers || {};

  const updateModifiers = (patch: Partial<RankModifiers>) => {
    const next: RankModifiers = { ...currentMod, ...patch };
    if (next.stats && Object.keys(next.stats).length === 0) delete next.stats;
    if (next.bonuses && next.bonuses.length === 0) delete next.bonuses;
    if (next.statSubstitutions && next.statSubstitutions.length === 0)
      delete next.statSubstitutions;
    if (next.weaponModifiers && next.weaponModifiers.length === 0)
      delete next.weaponModifiers;
    if (next.situationalNotes && next.situationalNotes.length === 0)
      delete next.situationalNotes;
    if (next.choiceOptions && next.choiceOptions.length === 0)
      delete next.choiceOptions;
    onChange(Object.keys(next).length === 0 ? undefined : next);
  };

  const warnings: string[] = [];
  if (
    rank.isSpell &&
    currentMod.stats &&
    Object.keys(currentMod.stats).length > 0
  ) {
    warnings.push(
      "Cette capacité est marquée comme sort. En COF2, les sorts n'augmentent que très rarement une caractéristique de façon permanente.",
    );
  }
  if (!rank.isPassive && currentMod.bonuses && currentMod.bonuses.length > 0) {
    warnings.push(
      `Cette capacité est active (${rank.actionType}). Les bonus placés dans 'bonuses' s'appliquent de manière permanente sur la fiche. S'il s'agit d'un effet temporaire durant le tour, privilégiez un 'Rappel Tactique'.`,
    );
  }
  const hasGlobalCrit = currentMod.bonuses?.some(
    (b) => b.target === "critRange",
  );
  const hasWeaponCrit = currentMod.weaponModifiers?.some(
    (w) => !!w.critRangeBonus,
  );
  if (hasGlobalCrit && hasWeaponCrit) {
    warnings.push(
      "Dédoublement critique détecté : un bonus critique global et un bonus critique d'arme sont actifs simultanément. Vérifiez si le bonus ne doit pas cibler uniquement une catégorie d'armes.",
    );
  }

  const applyPreset = (presetType: PresetType) => {
    setShowPresetsMenu(false);
    if (presetType === "stat") {
      updateModifiers({ stats: { ...(currentMod.stats || {}), FOR: 1 } });
    } else if (presetType === "statToDef") {
      const bonus: ScalingBonusRule = {
        target: "defense",
        stat: "CHA",
        condition: "noArmor",
        cap: "rank",
        note: "+CHA en DEF sans armure (max rang dans la voie)",
      };
      updateModifiers({ bonuses: [...(currentMod.bonuses || []), bonus] });
    } else if (presetType === "finesse") {
      const sub: StatSubstitutionRule = {
        target: "attackContact",
        replacementStat: "AGI",
        baseStat: "FOR",
        weaponFilter: "lightWeapons",
        conditionNote: "Avec des armes légères",
      };
      updateModifiers({
        statSubstitutions: [...(currentMod.statSubstitutions || []), sub],
      });
    } else if (presetType === "defRank") {
      const bonus: ScalingBonusRule = {
        target: "defense",
        perRank: 1,
        condition: "lightArmor",
        note: "+1 DEF par rang dans la voie si armure légère",
      };
      updateModifiers({ bonuses: [...(currentMod.bonuses || []), bonus] });
    } else if (presetType === "weaponTag") {
      const rule: WeaponModifierRule = {
        tags: ["epee"],
        category: "contact",
        attackBonus: 1,
        damageBonus: 1,
        critRangeBonus: 1,
        note: "+1 ATQ, +1 DM et critique 19-20 avec les épées",
      };
      updateModifiers({
        weaponModifiers: [...(currentMod.weaponModifiers || []), rule],
      });
    } else if (presetType === "tactical") {
      updateModifiers({
        situationalNotes: [
          ...(currentMod.situationalNotes || []),
          "Avantage sur les tests d'attaque en cas de supériorité numérique",
        ],
      });
    }
  };

  return (
    <div className="bg-stone-950/60 border border-stone-800 rounded-xl overflow-hidden space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Modificateurs V2 Déclaratifs
          </span>
          {modifiers && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 font-mono">
              Actif
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowPresetsMenu(!showPresetsMenu);
                setShowAddMenu(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm bg-stone-900 border border-stone-700 text-amber-300 hover:bg-stone-800 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Presets COF2</span>
              <ChevronDown className="w-3 h-3 text-stone-400" />
            </button>

            {showPresetsMenu && (
              <div className="absolute right-0 mt-1 w-64 bg-stone-900 border border-stone-700 rounded-lg shadow-2xl py-1 z-30 divide-y divide-stone-800 text-xs">
                <button
                  type="button"
                  onClick={() => applyPreset("stat")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Target className="w-3.5 h-3.5 text-blue-400" />
                  <div>
                    <div className="font-semibold">+1 Caractéristique</div>
                    <div className="text-[10px] text-stone-400">
                      +1 FOR permanent
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("finesse")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <div>
                    <div className="font-semibold">Attaque Finesse (AGI)</div>
                    <div className="text-[10px] text-stone-400">
                      AGI au lieu de FOR au contact
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("defRank")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  <div>
                    <div className="font-semibold">+1 DEF par rang</div>
                    <div className="text-[10px] text-stone-400">
                      Avec armure légère
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("statToDef")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  <div>
                    <div className="font-semibold">
                      + Caractéristique en DEF
                    </div>
                    <div className="text-[10px] text-stone-400">
                      +CHA ou +CON en DEF (max rang)
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("weaponTag")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Sword className="w-3.5 h-3.5 text-purple-400" />
                  <div>
                    <div className="font-semibold">
                      Spécialisation d&apos;Arme
                    </div>
                    <div className="text-[10px] text-stone-400">
                      +1 ATQ, +1 DM, crit 19-20
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("tactical")}
                  className="w-full text-left px-3 py-2 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  <div>
                    <div className="font-semibold">Rappel Tactique</div>
                    <div className="text-[10px] text-stone-400">
                      Postures, conditions, avantages
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowAddMenu(!showAddMenu);
                setShowPresetsMenu(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un Effet</span>
              <ChevronDown className="w-3 h-3 text-stone-950" />
            </button>

            {showAddMenu && (
              <div className="absolute right-0 mt-1 w-56 bg-stone-900 border border-stone-700 rounded-lg shadow-2xl py-1 z-30 text-xs divide-y divide-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    updateModifiers({
                      stats: { ...(currentMod.stats || {}), FOR: 1 },
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Target className="w-3.5 h-3.5 text-blue-400" />
                  <span>Caractéristique (+1 STAT)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    updateModifiers({
                      bonuses: [
                        ...(currentMod.bonuses || []),
                        { target: "defense", flat: 1 },
                      ],
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>Bonus Chiffré (DEF, PV...)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    updateModifiers({
                      statSubstitutions: [
                        ...(currentMod.statSubstitutions || []),
                        {
                          target: "attackContact",
                          replacementStat: "AGI",
                          baseStat: "FOR",
                        },
                      ],
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Substitution de Caractéristique</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    updateModifiers({
                      weaponModifiers: [
                        ...(currentMod.weaponModifiers || []),
                        { tags: ["legere"], attackBonus: 1 },
                      ],
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <Sword className="w-3.5 h-3.5 text-purple-400" />
                  <span>Règle / Bonus d&apos;Arme</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    updateModifiers({
                      situationalNotes: [
                        ...(currentMod.situationalNotes || []),
                        "",
                      ],
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Rappel Tactique / Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false);
                    const newChoice: RankChoiceOption = {
                      id: `choix-${Date.now().toString(36)}`,
                      label: "+1 INT",
                      modifiers: { stats: { INT: 1 } },
                    };
                    updateModifiers({
                      choiceOptions: [
                        ...(currentMod.choiceOptions || []),
                        newChoice,
                      ],
                    });
                  }}
                  className="w-full text-left px-3 py-1.5 text-stone-200 hover:bg-stone-800 flex items-center gap-2"
                >
                  <UserCheck className="w-3.5 h-3.5 text-orange-400" />
                  <span>Choix du Joueur</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center rounded-sm bg-stone-900 border border-stone-800 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("visual")}
              className={`p-1 rounded-sm text-xs transition-colors ${
                viewMode === "visual"
                  ? "bg-amber-600 text-stone-950 font-bold"
                  : "text-stone-400 hover:text-stone-200"
              }`}
              title="Vue Visuelle"
            >
              <Layout className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("json")}
              className={`p-1 rounded-sm text-xs transition-colors ${
                viewMode === "json"
                  ? "bg-amber-600 text-stone-950 font-bold"
                  : "text-stone-400 hover:text-stone-200"
              }`}
              title="Aperçu JSON brut"
            >
              <Code className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="space-y-1.5">
          {warnings.map((warn, i) => (
            <div
              key={i}
              className="px-3 py-2 bg-amber-950/40 border border-amber-800/60 rounded-lg text-xs text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {viewMode === "json" ? (
        <div className="space-y-2">
          <textarea
            rows={8}
            value={modifiers ? JSON.stringify(modifiers, null, 2) : ""}
            onChange={(e) => {
              try {
                const val = e.target.value.trim();
                if (!val) {
                  onChange(undefined);
                } else {
                  onChange(JSON.parse(val));
                }
              } catch {
                // allow typing
              }
            }}
            placeholder="{\n  // Aucun modificateur actif\n}"
            className="w-full bg-stone-900 border border-stone-800 rounded-sm p-3 text-xs font-mono text-emerald-300 focus:outline-none focus:border-amber-500 leading-relaxed"
          />
          <p className="text-[11px] text-stone-500">
            Édition directe en JSON. Toute modification est immédiatement
            synchronisée avec la vue visuelle.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {!modifiers || Object.keys(modifiers).length === 0 ? (
            <div className="text-center py-6 px-4 bg-stone-900/30 border border-dashed border-stone-800 rounded-lg space-y-2">
              <Lightbulb className="w-6 h-6 text-stone-600 mx-auto" />
              <div className="text-xs text-stone-400">
                Aucun modificateur mécanique sur ce rang.
              </div>
              <div className="text-[11px] text-stone-500">
                Cliquez sur <strong>&quot;Ajouter un Effet&quot;</strong> ou
                choisissez un <strong>&quot;Preset COF2&quot;</strong>{" "}
                ci-dessus.
              </div>
            </div>
          ) : null}

          <BonusesEditorSection
            bonuses={currentMod.bonuses ?? []}
            onChange={(bonuses) => updateModifiers({ bonuses })}
          />

          <WeaponAndSubstitutionsSection
            statSubstitutions={currentMod.statSubstitutions ?? []}
            weaponModifiers={currentMod.weaponModifiers ?? []}
            onChangeSubstitutions={(statSubstitutions) =>
              updateModifiers({ statSubstitutions })
            }
            onChangeWeapons={(weaponModifiers) =>
              updateModifiers({ weaponModifiers })
            }
          />

          <StatsNotesChoicesSection
            stats={currentMod.stats}
            situationalNotes={currentMod.situationalNotes ?? []}
            choiceOptions={currentMod.choiceOptions ?? []}
            onChangeStats={(stats) => updateModifiers({ stats })}
            onChangeNotes={(situationalNotes) =>
              updateModifiers({ situationalNotes })
            }
            onChangeChoices={(choiceOptions) =>
              updateModifiers({ choiceOptions })
            }
          />
        </div>
      )}
    </div>
  );
};
