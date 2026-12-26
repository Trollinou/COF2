import type React from "react";
import { useId } from "react";
import { Shield } from "lucide-react";
import type {
  ArmorItem,
  PeopleData,
  PeopleEquipmentRules,
  WeaponItem,
} from "../../../../../src/types/cof2.ts";

interface PeopleEquipmentTabProps {
  people: PeopleData;
  allArmors: ArmorItem[];
  allWeapons: WeaponItem[];
  updateField: <K extends keyof PeopleData>(
    field: K,
    value: PeopleData[K],
  ) => void;
}

export const PeopleEquipmentTab: React.FC<PeopleEquipmentTabProps> = ({
  people,
  allArmors,
  allWeapons,
  updateField,
}) => {
  const idPrefix = useId();

  const updateEquipmentRule = <K extends keyof PeopleEquipmentRules>(
    field: K,
    val: PeopleEquipmentRules[K],
  ) => {
    const current = people.equipmentRules || {};
    updateField("equipmentRules", { ...current, [field]: val });
  };

  return (
    <div className="space-y-6">
      <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <div>
            <h4 className="text-base font-bold text-stone-100 flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-500" />
              Règles d&apos;Équipement &amp; Morphologie de Taille
              (`equipmentRules`)
            </h4>
            <p className="text-xs text-stone-400 mt-0.5">
              Indispensable pour les petites races (Halfelins, Gnomes, Gobelins,
              Fées, etc.) qui ont des restrictions d&apos;armes ou un bonus de
              DEF de taille.
            </p>
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-amber-400 bg-stone-950 px-3 py-1.5 rounded-lg border border-stone-800">
            <input
              type="checkbox"
              checked={
                people.equipmentRules !== null &&
                people.equipmentRules !== undefined
              }
              onChange={(e) => {
                if (e.target.checked) {
                  updateField("equipmentRules", {
                    forbiddenWeaponIds: [],
                    twoHandedWeaponIds: [],
                    summary: "",
                  });
                } else {
                  updateField("equipmentRules", null);
                }
              }}
              className="rounded-sm border-stone-700 text-amber-500 focus:ring-amber-500"
            />
            <span>Activer les règles spéciales</span>
          </label>
        </div>

        {people.equipmentRules ? (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor={`${idPrefix}-preferred-armor`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Armure de Prédilection (`preferredArmorId`, ex: cotte
                  d&apos;écorce)
                </label>
                <select
                  id={`${idPrefix}-preferred-armor`}
                  value={people.equipmentRules.preferredArmorId || ""}
                  onChange={(e) =>
                    updateEquipmentRule(
                      "preferredArmorId",
                      e.target.value || undefined,
                    )
                  }
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="">Aucune</option>
                  {allArmors
                    .filter((a) => a.type === "armor")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-size-def`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Bonus de DEF de Taille (`sizeDefenseBonus`, ex: +2 pour très
                  petite taille)
                </label>
                <input
                  id={`${idPrefix}-size-def`}
                  type="number"
                  value={people.equipmentRules.sizeDefenseBonus ?? ""}
                  onChange={(e) =>
                    updateEquipmentRule(
                      "sizeDefenseBonus",
                      e.target.value === ""
                        ? undefined
                        : parseInt(e.target.value, 10),
                    )
                  }
                  placeholder="ex: 2"
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor={`${idPrefix}-max-dice`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Dé max global (`maxDamageDice`, ex: 10 pour d10)
                </label>
                <input
                  id={`${idPrefix}-max-dice`}
                  type="number"
                  value={people.equipmentRules.maxDamageDice ?? ""}
                  onChange={(e) =>
                    updateEquipmentRule(
                      "maxDamageDice",
                      e.target.value === ""
                        ? undefined
                        : parseInt(e.target.value, 10),
                    )
                  }
                  placeholder="ex: 10"
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
                />
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-max-1h`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Dé max arme 1 main (`maxOneHandedDamageDice`, ex: 4 pour d4)
                </label>
                <input
                  id={`${idPrefix}-max-1h`}
                  type="number"
                  value={people.equipmentRules.maxOneHandedDamageDice ?? ""}
                  onChange={(e) =>
                    updateEquipmentRule(
                      "maxOneHandedDamageDice",
                      e.target.value === ""
                        ? undefined
                        : parseInt(e.target.value, 10),
                    )
                  }
                  placeholder="ex: 4"
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
                />
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-min-2h`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Seuil imposé 2 mains (`twoHandedMinDamageDice`, ex: 8 pour d8)
                </label>
                <input
                  id={`${idPrefix}-min-2h`}
                  type="number"
                  value={people.equipmentRules.twoHandedMinDamageDice ?? ""}
                  onChange={(e) =>
                    updateEquipmentRule(
                      "twoHandedMinDamageDice",
                      e.target.value === ""
                        ? undefined
                        : parseInt(e.target.value, 10),
                    )
                  }
                  placeholder="ex: 8"
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor={`${idPrefix}-forbidden`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Armes Interdites (`forbiddenWeaponIds`, ex: rapière, arc
                  long...)
                </label>
                <select
                  id={`${idPrefix}-forbidden`}
                  multiple
                  value={people.equipmentRules.forbiddenWeaponIds || []}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions).map(
                      (o) => o.value,
                    );
                    updateEquipmentRule(
                      "forbiddenWeaponIds",
                      selected.length > 0 ? selected : undefined,
                    );
                  }}
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 h-32 focus:outline-none focus:border-amber-500"
                >
                  {allWeapons.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-two-handed`}
                  className="block text-xs font-semibold text-stone-400 mb-1"
                >
                  Armes Imposées à Deux Mains (`twoHandedWeaponIds`)
                </label>
                <select
                  id={`${idPrefix}-two-handed`}
                  multiple
                  value={people.equipmentRules.twoHandedWeaponIds || []}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions).map(
                      (o) => o.value,
                    );
                    updateEquipmentRule(
                      "twoHandedWeaponIds",
                      selected.length > 0 ? selected : undefined,
                    );
                  }}
                  className="w-full bg-stone-950 border border-stone-700 rounded-sm px-3 py-1.5 text-xs text-stone-100 h-32 focus:outline-none focus:border-amber-500"
                >
                  {allWeapons.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-summary`}
                className="block text-xs font-semibold text-stone-400 mb-1"
              >
                Résumé officiel des règles d&apos;équipement (`summary`)
              </label>
              <textarea
                id={`${idPrefix}-summary`}
                rows={2}
                value={people.equipmentRules.summary || ""}
                onChange={(e) =>
                  updateEquipmentRule("summary", e.target.value || undefined)
                }
                placeholder="ex: Taille Halfelin : Armes 1d8 à 1d10 DM obligatoirement à deux mains..."
                className="w-full bg-stone-950 border border-stone-700 rounded-sm p-2.5 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-stone-500 bg-stone-950/40 rounded-lg">
            Ce peuple utilise les règles d&apos;équipement standards (taille
            moyenne sans interdiction d&apos;arme).
          </div>
        )}
      </div>
    </div>
  );
};
