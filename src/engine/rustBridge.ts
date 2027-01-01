import { commands } from "@platform";
import type {
  CharacterRecord,
  ComputedCharacterSheet,
  IpcError,
  LevelProgressionStep,
} from "../bindings";
import { seedComputedSheetCache } from "../hooks/useComputedSheet";

/**
 * Formate une erreur IPC structurée (`IpcError`) en message lisible.
 */
export function formatIpcError(err: IpcError, fallback = "Erreur IPC"): string {
  if (err.kind === "Cancelled") {
    return "Annulé";
  }
  return err.message || fallback;
}

/**
 * Calcule les statistiques dérivées exclusivement via le moteur Rust (`cof2-core`).
 */
export async function computeSheetAsync(
  char: CharacterRecord,
): Promise<ComputedCharacterSheet> {
  const res = await commands.computeCharacter(char);
  if (res.status === "ok") {
    return res.data;
  }
  throw new Error(formatIpcError(res.error));
}

/**
 * Applique une montée de niveau via le moteur Rust (`cof2-core`).
 */
export async function applyLevelUpAsync(
  char: CharacterRecord,
  step: LevelProgressionStep,
): Promise<CharacterRecord> {
  const res = await commands.applyLevelUpCharacter(char, step);
  if (res.status === "ok") {
    seedComputedSheetCache(res.data);
    return res.data.record;
  }
  throw new Error(formatIpcError(res.error));
}

/**
 * Rétrograde un personnage à un niveau antérieur via le moteur Rust (`cof2-core`).
 */
export async function rollbackLevelAsync(
  char: CharacterRecord,
  targetLevel: number,
): Promise<CharacterRecord> {
  const res = await commands.rollbackCharacterLevel(char, targetLevel);
  if (res.status === "ok") {
    seedComputedSheetCache(res.data);
    return res.data.record;
  }
  throw new Error(formatIpcError(res.error));
}

/**
 * Convertit un personnage issu d'une ancienne édition d'un peuple vers sa révision `supersededBy`.
 */
export async function upgradePeopleRevisionAsync(
  char: CharacterRecord,
  keepRacialPath: boolean,
): Promise<CharacterRecord> {
  const res = await commands.upgradeCharacterPeopleRevision(
    char,
    keepRacialPath,
  );
  if (res.status === "ok") {
    seedComputedSheetCache(res.data);
    return res.data.record;
  }
  throw new Error(formatIpcError(res.error));
}

/**
 * Compresse un tampon RGBA8 (base64) en Data URI WebP lossy via le moteur Rust (`cof2-core`).
 */
export async function encodePortraitWebpAsync(
  rgbaBase64: string,
  width: number,
  height: number,
): Promise<string> {
  const res = await commands.encodePortraitWebp(rgbaBase64, width, height);
  if (res.status === "ok") {
    return res.data;
  }
  throw new Error(formatIpcError(res.error, "Échec de la compression WebP."));
}
