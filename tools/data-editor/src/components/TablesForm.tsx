import type React from "react";
import { useId } from "react";
import { Database, Shield } from "lucide-react";
import type {
  ProfileFamily,
  ProfileFamilyRules,
} from "../../../../src/types/cof2.ts";

interface TablesFormProps {
  tables: Record<string, unknown>;
  onChange: (updated: Record<string, unknown>) => void;
}

const FAMILY_ORDER: ProfileFamily[] = [
  "Aventuriers",
  "Combattants",
  "Mages",
  "Mystiques",
];

export const TablesForm: React.FC<TablesFormProps> = ({ tables, onChange }) => {
  const idPrefix = useId();
  const profileFamilies =
    (tables.profileFamilies as
      | Record<string, ProfileFamilyRules>
      | undefined) || {};

  const updateFamilyField = <K extends keyof ProfileFamilyRules>(
    family: ProfileFamily,
    key: K,
    value: ProfileFamilyRules[K],
  ) => {
    const current = profileFamilies[family] || {
      hpPerLevel: 4,
      hd: "d8",
      bonusPC: 0,
      bonusDR: 0,
      hasMageBonus: false,
      canUseVoieDuMage: false,
    };
    onChange({
      ...tables,
      profileFamilies: {
        ...profileFamilies,
        [family]: {
          ...current,
          [key]: value,
        },
      },
    });
  };

  return (
    <div className="space-y-6 max-w-4xl pb-16">
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-800 pb-3">
          <Shield className="w-5 h-5 text-amber-500" />
          <h3 className="text-base font-bold text-stone-100">
            Règles des Familles de Profils (profileFamilies)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FAMILY_ORDER.map((fam) => {
            const rules = profileFamilies[fam];
            if (!rules) return null;
            return (
              <div
                key={fam}
                className="bg-stone-950/80 border border-stone-800 rounded-lg p-3.5 space-y-3"
              >
                <div className="font-bold text-sm text-amber-300">{fam}</div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label
                      htmlFor={`${idPrefix}-${fam}-hp`}
                      className="block text-stone-400 mb-1"
                    >
                      PV / Niveau
                    </label>
                    <input
                      id={`${idPrefix}-${fam}-hp`}
                      type="number"
                      value={rules.hpPerLevel}
                      onChange={(e) =>
                        updateFamilyField(
                          fam,
                          "hpPerLevel",
                          parseInt(e.target.value, 10) || 0,
                        )
                      }
                      className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-${fam}-hd`}
                      className="block text-stone-400 mb-1"
                    >
                      Dé de Récupération
                    </label>
                    <input
                      id={`${idPrefix}-${fam}-hd`}
                      type="text"
                      value={rules.hd}
                      onChange={(e) =>
                        updateFamilyField(fam, "hd", e.target.value)
                      }
                      className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-${fam}-pc`}
                      className="block text-stone-400 mb-1"
                    >
                      Bonus PC
                    </label>
                    <input
                      id={`${idPrefix}-${fam}-pc`}
                      type="number"
                      value={rules.bonusPC}
                      onChange={(e) =>
                        updateFamilyField(
                          fam,
                          "bonusPC",
                          parseInt(e.target.value, 10) || 0,
                        )
                      }
                      className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${idPrefix}-${fam}-dr`}
                      className="block text-stone-400 mb-1"
                    >
                      Bonus DR
                    </label>
                    <input
                      id={`${idPrefix}-${fam}-dr`}
                      type="number"
                      value={rules.bonusDR}
                      onChange={(e) =>
                        updateFamilyField(
                          fam,
                          "bonusDR",
                          parseInt(e.target.value, 10) || 0,
                        )
                      }
                      className="w-full bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 text-stone-100"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-stone-300 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rules.hasMageBonus}
                      onChange={(e) =>
                        updateFamilyField(fam, "hasMageBonus", e.target.checked)
                      }
                    />
                    Cap. R2 bonus (Niv. 1)
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rules.canUseVoieDuMage}
                      onChange={(e) =>
                        updateFamilyField(
                          fam,
                          "canUseVoieDuMage",
                          e.target.checked,
                        )
                      }
                    />
                    Accès Voie du Mage
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-800 pb-3">
          <Database className="w-5 h-5 text-amber-500" />
          <h3 className="text-base font-bold text-stone-100">
            Tables Référentielles & Aléatoires (tables.json)
          </h3>
        </div>
        <p className="text-xs text-stone-400">
          Ce fichier contient les tables d'aide à la création (coûts des
          caractéristiques, idéaux, travers, etc.).
        </p>

        <textarea
          rows={24}
          value={JSON.stringify(tables, null, 2)}
          onChange={(e) => {
            try {
              const parsed = JSON.parse(e.target.value);
              onChange(parsed);
            } catch {
              // ignore invalid json during typing
            }
          }}
          className="w-full bg-stone-950 border border-stone-700 rounded-sm p-3 font-mono text-xs text-amber-300 focus:outline-none focus:border-amber-500 leading-relaxed"
        />
      </div>
    </div>
  );
};
