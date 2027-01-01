import type {
  CharacterRecord,
  ComputedCharacterSheet,
  IpcError,
  LoadedCharacterResult,
  Result,
  ValidationResult,
} from "../bindings";
import {
  MAX_PORTRAIT_SOURCE_BYTES,
  PORTRAIT_FILE_ACCEPT,
  readPortraitFileAsDataUri,
  resolvePortraitMimeType,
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

/** Identifiant officiel de l'application inscrit dans les fichiers `.cof2`. */
export const APP_EDITOR = "Le Grimoire d'Osgild";

/** Sérialise une fiche COF2 au format JSON indenté identique à l'export Desktop. */
export function serializeCharacterForExport(record: CharacterRecord): string {
  const {
    id,
    editor: _ignoredEditor,
    version: _ignoredVersion,
    ...rest
  } = record;
  return JSON.stringify(
    { id, editor: APP_EDITOR, version: __APP_VERSION__, ...rest },
    null,
    2,
  );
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
): Promise<Result<LoadedCharacterResult, IpcError>> {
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

    const finish = (result: Result<LoadedCharacterResult, IpcError>) => {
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
        if (validation.data.isFatal) {
          finish({
            status: "error",
            error: {
              kind: "InvalidFormat",
              message:
                validation.data.warnings[0] ||
                "Fichier de personnage COF2 invalide.",
            },
          });
          return;
        }
        const computed = await callbacks.computeCharacter(
          validation.data.character,
        );
        if (computed.status === "error") {
          finish(computed);
          return;
        }
        finish({
          status: "ok",
          data: {
            sheet: computed.data,
            warnings: validation.data.warnings,
          },
        });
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

export interface PickPortraitOptions {
  validateSourceBytes?: (
    bytes: Uint8Array,
    mime: string,
  ) => Promise<Result<null, IpcError>>;
}

/**
 * Ouvre le sélecteur de fichier navigateur filtré aux formats d'image autorisés
 * et retourne son contenu validé sous forme de Data URI.
 */
export function pickPortraitImageFileWeb(
  options?: PickPortraitOptions,
): Promise<Result<string, IpcError>> {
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
        if (options?.validateSourceBytes) {
          const mime = resolvePortraitMimeType(file);
          if (!mime) {
            finish({
              status: "error",
              error: {
                kind: "InvalidFormat",
                message:
                  "Format d'image non reconnu. Utilisez PNG, JPEG, WebP, GIF ou AVIF.",
              },
            });
            return;
          }
          const bytes = new Uint8Array(await file.arrayBuffer());
          const headerCheck = await options.validateSourceBytes(bytes, mime);
          if (headerCheck.status === "error") {
            finish(headerCheck);
            return;
          }
        }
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

/**
 * Copie une chaîne texte dans le presse-papiers du navigateur avec repli `textarea` + `execCommand`.
 */
export async function copyTextToClipboardWeb(
  text: string,
): Promise<Result<null, IpcError>> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return { status: "ok", data: null };
    } catch {
      // Repli DOM ci-dessous si l'API Clipboard asynchrone est bloquée ou rejetée.
    }
  }

  if (typeof document !== "undefined" && document.body) {
    const textarea = document.createElement("textarea");
    try {
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      textarea.style.top = "0";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied =
        typeof document.execCommand === "function" &&
        document.execCommand("copy");
      if (copied) {
        return { status: "ok", data: null };
      }
    } catch {
      // Converti en erreur IpcError::Io ci-dessous.
    } finally {
      textarea.remove();
    }
  }

  return {
    status: "error",
    error: {
      kind: "Io",
      message: "Impossible de copier dans le presse-papiers.",
    },
  };
}
