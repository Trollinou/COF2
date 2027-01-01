import type { ExtensionBookId } from "../../bindings";
import bookManifest from "../../data/book-manifest.json";

interface BookManifestData {
  books: string[];
  peoples: Record<string, string>;
  profiles: Record<string, string>;
  paths: Record<string, string>;
  deities: Record<string, string>;
  deityAliases: Record<string, string>;
  armors: Record<string, string>;
  weapons: Record<string, string>;
}

const MANIFEST = bookManifest as BookManifestData;

interface RequiredBookFlags {
  atlas: boolean;
  compagnon: boolean;
  couronne: boolean;
}

function markSource(
  source: string | undefined,
  needs: RequiredBookFlags,
): void {
  if (source === "atlas") needs.atlas = true;
  else if (source === "compagnon") needs.compagnon = true;
  else if (source === "couronne") needs.couronne = true;
}

function scanPathList(list: unknown, needs: RequiredBookFlags): void {
  if (!Array.isArray(list)) return;
  for (const item of list) {
    if (typeof item === "string") {
      markSource(MANIFEST.paths[item], needs);
    }
  }
}

function scanAbilityList(list: unknown, needs: RequiredBookFlags): void {
  if (!Array.isArray(list)) return;
  for (const item of list) {
    if (item && typeof item === "object") {
      const pathId = (item as { pathId?: unknown }).pathId;
      if (typeof pathId === "string") {
        markSource(MANIFEST.paths[pathId], needs);
      }
    }
  }
}

function scanExternalChoices(choices: unknown, needs: RequiredBookFlags): void {
  if (!choices || typeof choices !== "object" || Array.isArray(choices)) return;
  for (const value of Object.values(choices as Record<string, unknown>)) {
    if (value && typeof value === "object") {
      const pathId = (value as { pathId?: unknown }).pathId;
      if (typeof pathId === "string") {
        markSource(MANIFEST.paths[pathId], needs);
      }
    }
  }
}

/**
 * Détecte les livres d'extension requis par un enregistrement brut (ordre canonique : atlas, compagnon, couronne)
 * à partir du seul manifeste léger `book-manifest.json`, avant même le chargement des packs.
 */
export function detectRequiredBooksFromRecordLike(
  obj: Record<string, unknown>,
): ExtensionBookId[] {
  const needs: RequiredBookFlags = {
    atlas: false,
    compagnon: false,
    couronne: false,
  };

  const preset = obj.statArrayPreset;
  if (preset === "achat" || preset === "libre") needs.atlas = true;
  if (
    typeof obj.startingAgeCategory === "string" &&
    obj.startingAgeCategory.trim() !== ""
  ) {
    needs.atlas = true;
  }
  if (obj.useHistoricalPaths === true) needs.atlas = true;

  const magicRules = obj.magicRules;
  if (magicRules && typeof magicRules === "object") {
    const setting = (magicRules as { setting?: unknown }).setting;
    if (typeof setting === "string" && setting !== "classic") {
      needs.atlas = true;
    }
  }

  if (typeof obj.deity === "string" && obj.deity.trim() !== "") {
    const lower = obj.deity.trim().toLowerCase();
    markSource(MANIFEST.deityAliases[lower] ?? MANIFEST.deities[lower], needs);
  }

  if (typeof obj.peopleId === "string") {
    markSource(MANIFEST.peoples[obj.peopleId], needs);
  }
  if (typeof obj.profileId === "string") {
    markSource(MANIFEST.profiles[obj.profileId], needs);
  }
  if (typeof obj.secondaryProfileId === "string") {
    markSource(MANIFEST.profiles[obj.secondaryProfileId], needs);
  }
  if (typeof obj.equippedArmorId === "string") {
    markSource(MANIFEST.armors[obj.equippedArmorId], needs);
  }
  if (typeof obj.equippedShieldId === "string") {
    markSource(MANIFEST.armors[obj.equippedShieldId], needs);
  }

  if (Array.isArray(obj.weapons)) {
    for (const weapon of obj.weapons) {
      if (weapon && typeof weapon === "object") {
        const refId = (weapon as { weaponRefId?: unknown }).weaponRefId;
        if (typeof refId === "string") {
          markSource(MANIFEST.weapons[refId], needs);
        }
      }
    }
  }

  scanPathList(obj.selectedPathIds, needs);
  scanAbilityList(obj.acquiredAbilities, needs);
  scanExternalChoices(obj.externalAbilityChoices, needs);

  if (Array.isArray(obj.progressionHistory)) {
    for (const step of obj.progressionHistory) {
      if (!step || typeof step !== "object") continue;
      const s = step as Record<string, unknown>;
      scanPathList(s.selectedPathIds, needs);
      scanAbilityList(s.abilitiesLearned, needs);
      scanExternalChoices(s.externalAbilityChoices, needs);
    }
  }

  const required: ExtensionBookId[] = [];
  if (needs.atlas) required.push("atlas");
  if (needs.compagnon) required.push("compagnon");
  if (needs.couronne) required.push("couronne");
  return required;
}

/**
 * Détecte les livres d'extension requis depuis un JSON brut (retourne `[]` si JSON invalide/non-objet).
 */
export function detectRequiredBooksFromRawJson(
  rawJson: string,
): ExtensionBookId[] {
  const cleaned = rawJson.startsWith("\uFEFF") ? rawJson.slice(1) : rawJson;
  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return [];
    }
    return detectRequiredBooksFromRecordLike(parsed as Record<string, unknown>);
  } catch {
    return [];
  }
}
