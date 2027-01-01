import type React from "react";
import type {
  BookSource,
  DeityData,
  PathData,
  WeaponItem,
} from "../../../../src/types/cof2.ts";

interface DeityFormProps {
  deity: DeityData;
  allPaths: PathData[];
  allWeapons: WeaponItem[];
  onChange: (updated: DeityData) => void;
}

export const DeityForm: React.FC<DeityFormProps> = ({
  deity,
  allPaths,
  allWeapons,
  onChange,
}) => {
  const domainPaths = allPaths.filter((p) => p.type === "domain");
  const toggleSacredWeapon = (weaponId: string) => {
    const current = deity.sacredWeaponIds ?? [];
    const next = current.includes(weaponId)
      ? current.filter((id) => id !== weaponId)
      : [...current, weaponId];
    onChange({ ...deity, sacredWeaponIds: next });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-amber-400 font-serif border-b border-stone-800 pb-2">
          Identité de la divinité
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Identifiant (id)
            </span>
            <input
              type="text"
              value={deity.id}
              onChange={(e) => onChange({ ...deity, id: e.target.value })}
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs font-mono text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Nom
            </span>
            <input
              type="text"
              value={deity.name}
              onChange={(e) => onChange({ ...deity, name: e.target.value })}
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Livre source
            </span>
            <select
              value={deity.source}
              onChange={(e) =>
                onChange({ ...deity, source: e.target.value as BookSource })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="base">base (Livre de base)</option>
              <option value="compagnon">compagnon (Compagnon)</option>
              <option value="atlas">atlas (Atlas)</option>
              <option value="couronne">couronne (Couronne)</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Alignement
            </span>
            <select
              value={deity.alignmentGroup}
              onChange={(e) =>
                onChange({
                  ...deity,
                  alignmentGroup: e.target.value as "protective" | "evil",
                })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="protective">protectrice (protective)</option>
              <option value="evil">maléfique / discrète (evil)</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-stone-400">
            Titre / Domaine
          </span>
          <input
            type="text"
            value={deity.domainTitle}
            onChange={(e) =>
              onChange({ ...deity, domainTitle: e.target.value })
            }
            className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-stone-400">
            Symbole
          </span>
          <textarea
            rows={2}
            value={deity.symbolDesc}
            onChange={(e) => onChange({ ...deity, symbolDesc: e.target.value })}
            className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
          />
        </label>
      </div>

      <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-amber-400 font-serif border-b border-stone-800 pb-2">
          Domaine & Capacité divine
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Voie de domaine (optionnelle)
            </span>
            <select
              value={deity.domainPathId ?? ""}
              onChange={(e) =>
                onChange({
                  ...deity,
                  domainPathId: e.target.value ? e.target.value : null,
                })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucune</option>
              {domainPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Voie source capacité divine
            </span>
            <select
              value={deity.divineAbility.sourcePathId ?? ""}
              onChange={(e) =>
                onChange({
                  ...deity,
                  divineAbility: {
                    ...deity.divineAbility,
                    sourcePathId: e.target.value ? e.target.value : null,
                  },
                })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucune (capacité personnalisée)</option>
              {allPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-400">
              Rang de la capacité divine
            </span>
            <input
              type="number"
              min={1}
              max={5}
              value={deity.divineAbility.rank}
              onChange={(e) =>
                onChange({
                  ...deity,
                  divineAbility: {
                    ...deity.divineAbility,
                    rank: Number(e.target.value) || 1,
                  },
                })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </label>
        </div>
      </div>

      <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-amber-400 font-serif border-b border-stone-800 pb-2">
          Arme sacrée
        </h3>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-stone-400">
            Libellé de l&apos;arme sacrée
          </span>
          <input
            type="text"
            value={deity.sacredWeapon}
            onChange={(e) =>
              onChange({ ...deity, sacredWeapon: e.target.value })
            }
            className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
          />
        </label>

        <div className="space-y-2">
          <span className="text-[11px] font-semibold text-stone-400 block">
            Identifiants d&apos;armes sacrées ({deity.sacredWeaponIds.length})
          </span>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto p-2 bg-stone-950 border border-stone-800 rounded-lg">
            {allWeapons.map((w) => {
              const checked = deity.sacredWeaponIds.includes(w.id);
              return (
                <label
                  key={w.id}
                  className="flex items-center gap-2 text-[11px] text-stone-300 cursor-pointer hover:text-amber-300"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSacredWeapon(w.id)}
                    className="accent-amber-500"
                  />
                  <span className="truncate">{w.name}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
