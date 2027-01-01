import type React from "react";
import { useId } from "react";
import type {
  BookSource,
  ProfileData,
  ProfileEquipmentRule,
  PathData,
  ArmorItem,
  WeaponItem,
  StatCode,
  ProfileFamily,
  ShieldPermission,
} from "../../../../src/types/cof2.ts";
import { User, Shield, BookOpen, Plus, Trash2 } from "lucide-react";

interface ProfileFormProps {
  profile: ProfileData;
  allPaths: PathData[];
  allArmors: ArmorItem[];
  allWeapons: WeaponItem[];
  onChange: (updated: ProfileData) => void;
}

const DEFAULT_EQUIPMENT_RULES: ProfileEquipmentRule = {
  maxArmorId: null,
  shieldPermission: "none",
  summaryArmor: "",
  summaryShield: "",
  summaryWeapons: "",
  weaponRules: {},
};

const STATS: StatCode[] = ["FOR", "AGI", "CON", "PER", "INT", "VOL", "CHA"];
const FAMILIES: ProfileFamily[] = [
  "Aventuriers",
  "Combattants",
  "Mages",
  "Mystiques",
];
const SHIELD_PERMS: ShieldPermission[] = ["none", "small", "any"];

export const ProfileForm: React.FC<ProfileFormProps> = ({
  profile,
  allPaths,
  allArmors,
  allWeapons,
  onChange,
}) => {
  const idPrefix = useId();
  const updateField = <K extends keyof ProfileData>(
    field: K,
    value: ProfileData[K],
  ) => {
    onChange({ ...profile, [field]: value });
  };

  const updatePathAt = (index: number, pathId: string) => {
    const nextPaths = [...(profile.paths || [])];
    while (nextPaths.length < 5) nextPaths.push("");
    nextPaths[index] = pathId;
    updateField("paths", nextPaths);
  };

  const updateOptionalPathAt = (index: number, pathId: string) => {
    const next = [...(profile.optionalPaths || [])];
    next[index] = pathId;
    updateField("optionalPaths", next);
  };

  const addOptionalPath = () => {
    const next = [...(profile.optionalPaths || []), ""];
    updateField("optionalPaths", next);
  };

  const removeOptionalPath = (index: number) => {
    const next = (profile.optionalPaths || []).filter((_, i) => i !== index);
    updateField("optionalPaths", next.length > 0 ? next : undefined);
  };

  const formatPathOptionLabel = (p: PathData) => {
    const sourceTag = p.source && p.source !== "base" ? ` • ${p.source}` : "";
    return `${p.name} (${p.id}) [${p.type}${sourceTag}]`;
  };

  const togglePrimaryStat = (stat: StatCode) => {
    const current = profile.primaryStats || [];
    const next = current.includes(stat)
      ? current.filter((s: StatCode) => s !== stat)
      : [...current, stat];
    updateField("primaryStats", next);
  };

  const armorsOnly = allArmors.filter((a) => a.type === "armor");
  const shieldsOnly = allArmors.filter((a) => a.type === "shield");

  return (
    <div className="space-y-6 max-w-4xl pb-16">
      {/* Identity Card */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-bold text-stone-100">
              Profil : {profile.name || "(Sans nom)"}
            </h3>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-sm bg-amber-950/60 border border-amber-800/60 text-amber-300 font-mono">
            {profile.id}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-id`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Identifiant (kebab-case)
            </label>
            <input
              id={`${idPrefix}-id`}
              type="text"
              value={profile.id}
              onChange={(e) =>
                updateField(
                  "id",
                  e.target.value.toLowerCase().replace(/\s+/g, "-"),
                )
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm font-mono text-amber-300 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-name`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Nom du Profil
            </label>
            <input
              id={`${idPrefix}-name`}
              type="text"
              value={profile.name}
              onChange={(e) => updateField("name", e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-family`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Famille de Profil
            </label>
            <select
              id={`${idPrefix}-family`}
              value={profile.family ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "") {
                  onChange({
                    ...profile,
                    family: null,
                    isFamilySelectable: true,
                  });
                } else {
                  onChange({
                    ...profile,
                    family: val as ProfileFamily,
                    isFamilySelectable: false,
                  });
                }
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Au choix (famille sélectionnable)</option>
              {FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-source`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Ouvrage Source
            </label>
            <select
              id={`${idPrefix}-source`}
              value={profile.source || "base"}
              onChange={(e) =>
                updateField("source", e.target.value as BookSource)
              }
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="base">Livre de Base (base)</option>
              <option value="compagnon">Compagnon (compagnon)</option>
              <option value="couronne">Couronne (couronne)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-tagline`}
              className="block text-xs font-semibold text-stone-400 mb-1 uppercase tracking-wider"
            >
              Accroche (Tagline)
            </label>
            <input
              id={`${idPrefix}-tagline`}
              type="text"
              value={profile.tagline || ""}
              onChange={(e) => updateField("tagline", e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Profile Overrides (optional, inherited from profileFamilies when unset) */}
        <div className="pt-3 border-t border-stone-800 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${idPrefix}-hp-per-level`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              PV / Niveau (surcharge optionnelle)
            </label>
            <input
              id={`${idPrefix}-hp-per-level`}
              type="number"
              value={profile.hpPerLevel ?? ""}
              onChange={(e) => {
                const raw = e.target.value.trim();
                updateField(
                  "hpPerLevel",
                  raw === "" ? undefined : parseInt(raw, 10) || 0,
                );
              }}
              placeholder="Hérité de la famille"
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-voie-mage`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Accès Voie du Mage (surcharge optionnelle)
            </label>
            <select
              id={`${idPrefix}-voie-mage`}
              value={
                profile.canUseVoieDuMage === undefined
                  ? ""
                  : profile.canUseVoieDuMage
                    ? "true"
                    : "false"
              }
              onChange={(e) => {
                const v = e.target.value;
                updateField(
                  "canUseVoieDuMage",
                  v === "" ? undefined : v === "true",
                );
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Hérité de la famille</option>
              <option value="true">Autorisé</option>
              <option value="false">Interdit</option>
            </select>
          </div>
        </div>

        {/* Primary Stats Checkboxes */}
        <div className="pt-2">
          <span className="block text-xs font-semibold text-stone-400 mb-2 uppercase tracking-wider">
            Caractéristiques Clés (Sélectionner les 2-3 stats principales)
          </span>
          <div className="flex flex-wrap gap-2">
            {STATS.map((stat) => {
              const active = profile.primaryStats?.includes(stat);
              return (
                <button
                  key={stat}
                  type="button"
                  onClick={() => togglePrimaryStat(stat)}
                  className={`px-3 py-1 rounded-sm text-xs font-bold transition-colors ${
                    active
                      ? "bg-amber-600 text-stone-950 shadow-sm"
                      : "bg-stone-800 text-stone-400 hover:bg-stone-700"
                  }`}
                >
                  {stat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5 Paths of the Profile */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-500" />
            <h3 className="text-base font-bold text-stone-100">
              Les 5 Voies du Profil
            </h3>
          </div>
          <span className="text-xs text-stone-400">Exactement 5 voies</span>
        </div>

        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((idx) => {
            const currentPathId = profile.paths?.[idx] || "";
            const pathObj = allPaths.find((p) => p.id === currentPathId);

            return (
              <div key={idx} className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-stone-800 flex items-center justify-center text-xs font-bold text-stone-400">
                  {idx + 1}
                </span>
                <select
                  value={currentPathId}
                  onChange={(e) => updatePathAt(idx, e.target.value)}
                  className={`flex-1 bg-stone-950 border rounded-sm px-3 py-1.5 text-sm focus:outline-none focus:border-amber-500 ${
                    currentPathId && !pathObj
                      ? "border-red-600 text-red-300"
                      : "border-stone-700 text-stone-100"
                  }`}
                >
                  <option value="">-- Sélectionner une voie --</option>
                  {allPaths.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatPathOptionLabel(p)}
                    </option>
                  ))}
                </select>
                {pathObj && (
                  <span className="text-xs text-stone-400 px-2 py-1 bg-stone-800/80 rounded-sm font-mono">
                    {pathObj.ranks?.length || 0} rangs
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional Paths (Atlas / Variants) */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <h3 className="text-base font-bold text-stone-100">
              Voies Optionnelles (Atlas / Variantes)
            </h3>
          </div>
          <button
            type="button"
            onClick={addOptionalPath}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-indigo-950/70 border border-indigo-800/70 text-indigo-300 hover:bg-indigo-900/60 text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter une voie optionnelle
          </button>
        </div>

        {(profile.optionalPaths || []).length === 0 ? (
          <p className="text-xs text-stone-500 italic">
            Aucune voie optionnelle rattachée à ce profil.
          </p>
        ) : (
          <div className="space-y-3">
            {(profile.optionalPaths || []).map((optPathId, idx) => {
              const pathObj = allPaths.find((p) => p.id === optPathId);

              return (
                <div
                  key={`${idx}-${optPathId}`}
                  className="flex items-center gap-3"
                >
                  <span className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-800 flex items-center justify-center text-xs font-bold text-indigo-300">
                    {idx + 1}
                  </span>
                  <select
                    value={optPathId}
                    onChange={(e) => updateOptionalPathAt(idx, e.target.value)}
                    className={`flex-1 bg-stone-950 border rounded-sm px-3 py-1.5 text-sm focus:outline-none focus:border-amber-500 ${
                      optPathId && !pathObj
                        ? "border-red-600 text-red-300"
                        : "border-stone-700 text-stone-100"
                    }`}
                  >
                    <option value="">-- Sélectionner une voie --</option>
                    {allPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatPathOptionLabel(p)}
                      </option>
                    ))}
                  </select>
                  {pathObj && (
                    <span className="text-xs text-stone-400 px-2 py-1 bg-stone-800/80 rounded-sm font-mono">
                      {pathObj.ranks?.length || 0} rangs
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeOptionalPath(idx)}
                    className="p-1.5 text-stone-400 hover:text-red-400 hover:bg-red-950/40 rounded-sm transition-colors"
                    title="Retirer cette voie optionnelle"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Equipment Rules & Default Equipment */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-800 pb-3">
          <Shield className="w-5 h-5 text-amber-500" />
          <h3 className="text-base font-bold text-stone-100">
            Règles & Équipement de Départ
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-max-armor`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Armure Max Autorisée
            </label>
            <select
              id={`${idPrefix}-max-armor`}
              value={profile.equipmentRules?.maxArmorId || ""}
              onChange={(e) => {
                const nextVal = e.target.value || null;
                const rules = profile.equipmentRules ?? DEFAULT_EQUIPMENT_RULES;
                updateField("equipmentRules", {
                  ...rules,
                  maxArmorId: nextVal,
                });
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucune (Tissu / Vêtements)</option>
              {armorsOnly.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (+{a.def} DEF)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-shield-perm`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Autorisation Bouclier
            </label>
            <select
              id={`${idPrefix}-shield-perm`}
              value={profile.equipmentRules?.shieldPermission || "none"}
              onChange={(e) => {
                const rules = profile.equipmentRules ?? DEFAULT_EQUIPMENT_RULES;
                updateField("equipmentRules", {
                  ...rules,
                  shieldPermission: e.target.value as ShieldPermission,
                });
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              {SHIELD_PERMS.map((p) => (
                <option key={p} value={p}>
                  {p === "none"
                    ? "Aucun"
                    : p === "small"
                      ? "Petit bouclier"
                      : "Tous (grand bouclier)"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-start-armor`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Armure de départ
            </label>
            <select
              id={`${idPrefix}-start-armor`}
              value={profile.defaultEquipment?.armorId || ""}
              onChange={(e) => {
                const defEq = profile.defaultEquipment || {
                  armorId: null,
                  shieldId: null,
                  defaultWeaponIds: [],
                };
                updateField("defaultEquipment", {
                  ...defEq,
                  armorId: e.target.value || null,
                });
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucune</option>
              {armorsOnly.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label
              htmlFor={`${idPrefix}-start-shield`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Bouclier de départ
            </label>
            <select
              id={`${idPrefix}-start-shield`}
              value={profile.defaultEquipment?.shieldId || ""}
              onChange={(e) => {
                const defEq = profile.defaultEquipment || {
                  armorId: null,
                  shieldId: null,
                  defaultWeaponIds: [],
                };
                updateField("defaultEquipment", {
                  ...defEq,
                  shieldId: e.target.value || null,
                });
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-sm text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="">Aucun</option>
              {shieldsOnly.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (+{s.def} DEF)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-start-weapons`}
              className="block text-xs font-semibold text-stone-400 mb-1"
            >
              Armes de départ (IDs)
            </label>
            <select
              id={`${idPrefix}-start-weapons`}
              multiple
              value={profile.defaultEquipment?.defaultWeaponIds || []}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions).map(
                  (o) => o.value,
                );
                const defEq = profile.defaultEquipment || {
                  armorId: null,
                  shieldId: null,
                  defaultWeaponIds: [],
                };
                updateField("defaultEquipment", {
                  ...defEq,
                  defaultWeaponIds: selected,
                });
              }}
              className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 h-28 focus:outline-none focus:border-amber-500"
            >
              {allWeapons.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
