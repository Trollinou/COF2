import type {
  CharacterRecord,
  ComputedCharacterSheet,
  IpcError,
  Result,
  ValidationResult,
} from "../bindings";
import {
  MAX_PORTRAIT_SOURCE_BYTES,
  PORTRAIT_FILE_ACCEPT,
  readPortraitFileAsDataUri,
  validatePortraitFile,
} from "../utils/portrait";

/** Taille maximale autorisée pour une fiche importée côté Web (10 Mo, alignée sur Rust). */
export const MAX_CHARACTER_FILE_BYTES = 10 * 1024 * 1024;

/** Retire un éventuel BOM UTF-8 en début de chaîne. */
export function stripUtf8Bom(raw: string): string {
  return raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
}

/** Vérifie la taille en octets d'un fichier importé avant lecture complète. */
export function validateCharacterFileSize(size: number): IpcError | null {
  if (size > MAX_CHARACTER_FILE_BYTES) {
    return {
      kind: "FileTooLarge",
      message: `${size} octets (maximum autorisé : ${MAX_CHARACTER_FILE_BYTES} octets)`,
    };
  }
  return null;
}

/** Sérialise une fiche COF2 au format JSON indenté identique à l'export Desktop. */
export function serializeCharacterForExport(record: CharacterRecord): string {
  return JSON.stringify(record, null, 2);
}

/**
 * Exporte la fiche au format `.cof2` via un téléchargement navigateur (`Blob` + `<a download>`).
 */
export async function saveCharacterFileWeb(
  record: CharacterRecord,
  defaultFilename: string,
): Promise<Result<string, IpcError>> {
  try {
    const json = serializeCharacterForExport(record);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = defaultFilename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    return { status: "ok", data: defaultFilename };
  } catch (err: unknown) {
    return {
      status: "error",
      error: {
        kind: "Io",
        message:
          err instanceof Error && err.message
            ? err.message
            : "Impossible de déclencher le téléchargement de la fiche.",
      },
    };
  }
}

export interface WebImportCallbacks {
  validateCharacter(
    rawJson: string,
  ): Promise<Result<ValidationResult, IpcError>>;
  computeCharacter(
    record: CharacterRecord,
  ): Promise<Result<ComputedCharacterSheet, IpcError>>;
}

/**
 * Ouvre le sélecteur de fichier navigateur pour importer une fiche `.cof2`/`.json`,
 * contrôle sa taille, la valide et calcule ses statistiques via le module WASM.
 */
export function loadCharacterFileWeb(
  callbacks: WebImportCallbacks,
): Promise<Result<ComputedCharacterSheet, IpcError>> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".cof2,.json,application/json";
    input.style.display = "none";

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (focusTimer !== undefined) {
        clearTimeout(focusTimer);
        focusTimer = undefined;
      }
      input.removeEventListener("change", handleChange);
      input.removeEventListener("cancel", handleCancel);
      window.removeEventListener("focus", handleWindowFocus);
      input.remove();
    };

    const finish = (result: Result<ComputedCharacterSheet, IpcError>) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const handleCancel = () => {
      finish({ status: "error", error: { kind: "Cancelled" } });
    };

    const handleWindowFocus = () => {
      // Laisse le temps à l'événement `change` de se déclencher avant de conclure à une annulation.
      focusTimer = setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish({ status: "error", error: { kind: "Cancelled" } });
        }
      }, 300);
    };

    const handleChange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ status: "error", error: { kind: "Cancelled" } });
        return;
      }

      const sizeError = validateCharacterFileSize(file.size);
      if (sizeError) {
        finish({ status: "error", error: sizeError });
        return;
      }

      try {
        const rawText = stripUtf8Bom(await file.text());
        const validation = await callbacks.validateCharacter(rawText);
        if (validation.status === "error") {
          finish(validation);
          return;
        }
        const computed = await callbacks.computeCharacter(
          validation.data.character,
        );
        finish(computed);
      } catch (err: unknown) {
        finish({
          status: "error",
          error: {
            kind: "InvalidFormat",
            message:
              err instanceof Error && err.message
                ? err.message
                : "Impossible de lire le fichier sélectionné.",
          },
        });
      }
    };

    input.addEventListener("change", handleChange);
    input.addEventListener("cancel", handleCancel);
    window.addEventListener("focus", handleWindowFocus);
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Ouvre le sélecteur de fichier navigateur filtré aux formats d'image autorisés
 * et retourne son contenu validé sous forme de Data URI.
 */
export function pickPortraitImageFileWeb(): Promise<Result<string, IpcError>> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = PORTRAIT_FILE_ACCEPT;
    input.style.display = "none";

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (focusTimer !== undefined) {
        clearTimeout(focusTimer);
        focusTimer = undefined;
      }
      input.removeEventListener("change", handleChange);
      input.removeEventListener("cancel", handleCancel);
      window.removeEventListener("focus", handleWindowFocus);
      input.remove();
    };

    const finish = (result: Result<string, IpcError>) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const handleCancel = () => {
      finish({ status: "error", error: { kind: "Cancelled" } });
    };

    const handleWindowFocus = () => {
      focusTimer = setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish({ status: "error", error: { kind: "Cancelled" } });
        }
      }, 300);
    };

    const handleChange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ status: "error", error: { kind: "Cancelled" } });
        return;
      }

      const validationError = validatePortraitFile(file);
      if (validationError) {
        finish({
          status: "error",
          error:
            file.size > MAX_PORTRAIT_SOURCE_BYTES
              ? { kind: "FileTooLarge", message: validationError }
              : { kind: "InvalidFormat", message: validationError },
        });
        return;
      }

      try {
        const dataUri = await readPortraitFileAsDataUri(file);
        finish({ status: "ok", data: dataUri });
      } catch (err: unknown) {
        finish({
          status: "error",
          error: {
            kind: "InvalidFormat",
            message:
              err instanceof Error && err.message
                ? err.message
                : "Impossible de lire le fichier image sélectionné.",
          },
        });
      }
    };

    input.addEventListener("change", handleChange);
    input.addEventListener("cancel", handleCancel);
    window.addEventListener("focus", handleWindowFocus);
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Déclenche l'impression native du navigateur en s'appuyant sur le gabarit A4 `@media print`.
 */
export async function printCharacterSheetWeb(): Promise<
  Result<null, IpcError>
> {
  try {
    window.print();
    return { status: "ok", data: null };
  } catch (err: unknown) {
    return {
      status: "error",
      error: {
        kind: "Window",
        message:
          err instanceof Error && err.message
            ? err.message
            : "Impossible d'ouvrir la boîte de dialogue d'impression.",
      },
    };
  }
}
