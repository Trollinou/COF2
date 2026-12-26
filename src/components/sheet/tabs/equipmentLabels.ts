import type {
  ArmorCustomization,
  CharacterWeaponInstance,
  ConsumableKind,
  DefenseMagicProperty,
  EquipmentSlot,
  MagicItem,
  MagicResourceTarget,
  MagicSetting,
  WeaponMagicProperty,
} from "../../../types/cof2";

export const MAGIC_SETTING_LABELS: Record<MagicSetting, string> = {
  classic: "Classique",
  high_fantasy: "High Fantasy",
  low_fantasy: "Low Fantasy",
};

export const EQUIPMENT_SLOT_OPTIONS: readonly {
  id: EquipmentSlot;
  label: string;
}[] = [
  { id: "none", label: "Aucun emplacement" },
  { id: "head", label: "Tête (1 max)" },
  { id: "neck", label: "Cou (1 max)" },
  { id: "back", label: "Dos / Cape (1 max)" },
  { id: "body", label: "Corps / Robe (1 max)" },
  { id: "hands", label: "Mains / Gantelets (1 max)" },
  { id: "ring", label: "Anneau (2 max)" },
  { id: "waist", label: "Taille / Ceinture (1 max)" },
  { id: "feet", label: "Pieds / Bottes (1 max)" },
  { id: "held", label: "En main" },
];

export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlot, string> = {
  none: "—",
  head: "Tête",
  neck: "Cou",
  back: "Dos",
  body: "Corps",
  hands: "Mains",
  ring: "Anneau",
  waist: "Taille",
  feet: "Pieds",
  held: "En main",
};

export const WEAPON_ELEMENTS = [
  "Feu",
  "Froid",
  "Foudre",
  "Acide",
  "Poison",
] as const;

export const WEAPON_BANE_TARGETS = [
  "Morts-vivants",
  "Dragons",
  "Géants",
  "Goblinoïdes",
  "Démons",
  "Animaux",
  "Lanceurs de sorts",
  "Lycanthropes",
  "Élémentaires",
] as const;

export const DEFENSE_SUBSTANCES = [
  "Feu",
  "Froid",
  "Électricité",
  "Acide",
  "Poison",
] as const;

export const MAGIC_RESOURCE_LABELS: Record<MagicResourceTarget, string> = {
  hp: "PV",
  dr: "DR",
  pc: "PC",
  pm: "PM",
};

export const CONSUMABLE_KIND_LABELS: Record<ConsumableKind, string> = {
  potion: "Potion",
  scroll: "Parchemin",
  ammo: "Projectiles",
};

export const DEFENSE_TOGGLE_PROPERTIES: readonly {
  kind:
    | "free_action"
    | "mobile"
    | "swimming"
    | "shadow"
    | "protection"
    | "magic_resistance";
  label: string;
  desc: string;
  armorOnly?: boolean;
}[] = [
  {
    kind: "free_action",
    label: "Action libre",
    desc: "Immunisé ralenti/immobilisé/paralysé par magie (+5 physique)",
  },
  {
    kind: "mobile",
    label: "Mobile",
    desc: "Réduit le malus d’armure de 4",
    armorOnly: true,
  },
  {
    kind: "swimming",
    label: "Natation",
    desc: "+5 aux tests de natation, flotte",
  },
  {
    kind: "shadow",
    label: "Ombre",
    desc: "+5 aux tests de discrétion (AGI)",
  },
  {
    kind: "protection",
    label: "Protection",
    desc: "Divise par 2 les DM critiques et sournoises",
  },
  {
    kind: "magic_resistance",
    label: "Résistance à la magie",
    desc: "+5 DEF ou tests pour résister à la magie",
  },
];

export function formatDefensePropertyBadge(prop: DefenseMagicProperty): string {
  switch (prop.kind) {
    case "free_action":
      return "Action libre";
    case "defense_rd":
      return "Défense (RD 2)";
    case "superior_defense_rd":
      return "Défense sup. (RD 4)";
    case "mobile":
      return "Mobile (-4 malus)";
    case "swimming":
      return "Natation (+5)";
    case "shadow":
      return "Ombre (+5)";
    case "protection":
      return "Protection";
    case "magic_resistance":
      return "Rés. magie (+5)";
    case "substance_resistance":
      return `Rés. ${prop.substance} ${prop.amount}`;
    case "custom":
      return prop.label;
  }
}

export function formatWeaponPropertyBadge(prop: WeaponMagicProperty): string {
  switch (prop.kind) {
    case "keen":
      return (prop.intensity ?? 1) > 1 ? "Affûtée ×2" : "Affûtée";
    case "elemental":
      return (prop.intensity ?? 1) > 1
        ? `${prop.element} intense`
        : prop.element;
    case "bane":
      return (prop.intensity ?? 1) > 1
        ? `Fléau ${prop.target} ×2`
        : `Fléau ${prop.target}`;
    case "parrying":
      return `Parade +${prop.defenseBonus}`;
    case "custom":
      return prop.label;
  }
}

export function formatMagicItemCategoryLabel(item: MagicItem): string {
  switch (item.effect.category) {
    case "defense":
      return item.effect.replacesArmorDef ? "Armure de subst." : "Défense";
    case "power_stat":
      return `Puissance ${item.effect.stat}`;
    case "power_resource":
      return `Puissance ${MAGIC_RESOURCE_LABELS[item.effect.resource]}`;
    case "scepter":
      return "Sceptre";
    case "skill":
      return "Compétence";
    case "power_ability":
      return "Pouvoir";
    case "wand":
      return "Baguette";
    case "grimoire":
      return `Grimoire (${item.effect.school === "profane" ? "Profane" : "Divine"})`;
    case "consumable":
      return CONSUMABLE_KIND_LABELS[item.effect.kind];
  }
}

export function summarizeMagicItemEffect(item: MagicItem): string {
  const e = item.effect;
  switch (e.category) {
    case "defense": {
      const parts: string[] = [];
      if (e.defenseBonus > 0) parts.push(`DEF +${e.defenseBonus}`);
      for (const p of e.properties ?? []) {
        parts.push(formatDefensePropertyBadge(p));
      }
      return parts.join(" • ") || "Objet défensif";
    }
    case "power_stat":
      return `${e.stat} +${e.bonus}`;
    case "power_resource":
      return `${MAGIC_RESOURCE_LABELS[e.resource]} +${e.bonus}`;
    case "scepter": {
      const parts = [
        `ATQ mag. +${e.magicAttackBonus}`,
        `DM +${e.magicDamageBonus}`,
      ];
      if (e.elementRestriction) parts.push(`(${e.elementRestriction})`);
      return parts.join(" ");
    }
    case "skill":
      return `+${e.skillBonus ?? 5} ${e.skillLabel}`;
    case "power_ability":
      return `${e.abilityLabel} (R${e.abilityRank})`;
    case "wand":
      return `${e.spellName} (R${e.spellRank})`;
    case "grimoire": {
      const count = e.spells?.length ?? 0;
      return `${count} sort${count > 1 ? "s" : ""}`;
    }
    case "consumable":
      return e.spellRank
        ? `Sort rang ${e.spellRank}`
        : e.description || "Consommable";
  }
}

export function formatWeaponElementalSuffix(
  weapon: CharacterWeaponInstance,
): string {
  if (weapon.tier !== "magic") return "";
  return (weapon.magicProperties ?? [])
    .filter(
      (p): p is Extract<WeaponMagicProperty, { kind: "elemental" }> =>
        p.kind === "elemental",
    )
    .map((p) => `+ ${p.intensity ?? 1}d4° ${p.element}`)
    .join(" ");
}

export function formatWeaponSecondaryNotes(
  weapon: CharacterWeaponInstance,
): string[] {
  if (weapon.tier !== "magic") return [];
  const notes: string[] = [];
  for (const p of weapon.magicProperties ?? []) {
    switch (p.kind) {
      case "keen":
        notes.push(`+${p.intensity ?? 1}d4° crit.`);
        break;
      case "bane":
        notes.push(`+${p.intensity ?? 1}d4° vs ${p.target}`);
        break;
      case "parrying":
        notes.push(`+${p.defenseBonus} DEF`);
        break;
      case "custom":
        if (p.label.trim()) notes.push(p.label.trim());
        break;
      case "elemental":
        break;
    }
  }
  return notes;
}

export function formatArmorCustomizationSummary(
  custom: ArmorCustomization | null | undefined,
): string {
  if (!custom) return "";
  const parts: string[] = [];
  if (custom.tier === "quality") {
    parts.push("Qualité");
  } else if (custom.tier === "magic") {
    if (custom.magicBonus > 0) {
      parts.push(`+${custom.magicBonus}`);
    }
    for (const p of custom.properties ?? []) {
      parts.push(formatDefensePropertyBadge(p));
    }
  }
  return parts.join(", ");
}

export function formatMagicItemForPrint(item: MagicItem): string {
  const e = item.effect;
  let detail = summarizeMagicItemEffect(item);

  switch (e.category) {
    case "wand":
      detail = `${detail}, ${e.currentCharges}/${e.maxCharges} ch.`;
      break;
    case "power_ability": {
      const freq =
        e.permanent || !e.usesPerDay ? "permanent" : `${e.usesPerDay} u/jour`;
      detail = `${detail}, ${freq}`;
      break;
    }
    case "grimoire":
      if (e.spells && e.spells.length > 0) {
        detail = e.spells.map((s) => `${s.name} R${s.rank}`).join(", ");
      }
      break;
    case "consumable": {
      const qty = e.quantity ?? 1;
      if (qty > 1) {
        detail = `${detail} ×${qty}`;
      }
      break;
    }
    default:
      break;
  }

  const label = `${item.name} (${detail})`;
  return item.equipped === false ? `${label} [rangé]` : label;
}

export function isProjectileWeapon(tags: string[] | undefined): boolean {
  if (!tags) return false;
  return (
    tags.includes("arc") || tags.includes("arbalete") || tags.includes("fronde")
  );
}

export function generateItemId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
