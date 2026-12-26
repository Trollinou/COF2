import type {
  BonusTarget,
  StatCode,
  WeaponTag,
} from "../../../../../src/types/cof2.ts";

export const STATS: StatCode[] = [
  "FOR",
  "AGI",
  "CON",
  "PER",
  "INT",
  "VOL",
  "CHA",
];

export const BONUS_TARGETS: Array<{ value: BonusTarget; label: string }> = [
  { value: "defense", label: "Défense (DEF)" },
  { value: "hp", label: "Points de Vie (PV)" },
  { value: "initiative", label: "Initiative (INIT)" },
  { value: "pc", label: "Points de Chance (PC)" },
  { value: "dr", label: "Dés de Récupération (DR)" },
  { value: "pm", label: "Points de Mana (PM)" },
  { value: "damageReduction", label: "Réduction des Dégâts (RD)" },
  { value: "atkContact", label: "Attaque au Contact" },
  { value: "atkDistance", label: "Attaque à Distance" },
  { value: "atkMagic", label: "Attaque Magique" },
  { value: "dmContact", label: "Dégâts Contact" },
  { value: "dmDistance", label: "Dégâts Distance" },
  { value: "dmMagic", label: "Dégâts Magiques" },
  { value: "critRange", label: "Plage de Critique Globale" },
];

export const WEAPON_TAGS: WeaponTag[] = [
  "legere",
  "lancer",
  "allonge",
  "deux-mains",
  "polyvalente",
  "epee",
  "sabre",
  "hache",
  "marteau",
  "masse",
  "lance",
  "baton",
  "arc",
  "arbalete",
  "poudre",
  "fronde",
  "mains-nues",
  "escrime",
  "duelliste",
  "danseur",
  "outil",
];

export const formatAtRank = (atRank?: Record<string, number>): string => {
  if (!atRank) return "";
  return Object.entries(atRank)
    .map(([r, v]) => `${r}:${v}`)
    .join(", ");
};

export const parseAtRank = (
  str: string,
): Record<string, number> | undefined => {
  const trimmed = str.trim();
  if (!trimmed) return undefined;
  const result: Record<string, number> = {};
  const parts = trimmed.split(/[,;]+/);
  for (const part of parts) {
    const [r, v] = part.split(":").map((s) => s.trim());
    if (r && v && !Number.isNaN(Number(r)) && !Number.isNaN(Number(v))) {
      result[r] = parseInt(v, 10);
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
};
