export const PORTRAIT_WIDTH = 480;
export const PORTRAIT_HEIGHT = 720;
export const PORTRAIT_ASPECT_RATIO = PORTRAIT_WIDTH / PORTRAIT_HEIGHT;
export const MAX_PORTRAIT_SOURCE_BYTES = 10 * 1024 * 1024;
export const MAX_PORTRAIT_SOURCE_DIMENSION = 8192;
export const MAX_PORTRAIT_SOURCE_PIXELS = 33_000_000;
export const MAX_PORTRAIT_DATA_URI_BYTES = 512 * 1024;

export const ACCEPTED_PORTRAIT_MIME_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
];

export const PORTRAIT_FILE_EXTENSIONS: readonly string[] = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
];

export const PORTRAIT_FILE_ACCEPT = [
  ...PORTRAIT_FILE_EXTENSIONS,
  ...ACCEPTED_PORTRAIT_MIME_TYPES,
].join(",");

export interface PortraitScaleBounds {
  coverScale: number;
  containScale: number;
  containZoom: number;
  minZoom: number;
  maxZoom: number;
}

export interface PortraitCropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Valide le fichier image sélectionné (refuse SVG, formats non supportés et > 10 Mo).
 * Retourne un message d'erreur en français ou `null` si le fichier est valide.
 */
export function validatePortraitFile(file: File): string | null {
  const mime = file.type.toLowerCase();
  if (mime === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    return "Les fichiers SVG ne sont pas autorisés pour le portrait. Utilisez PNG, JPEG, WebP, GIF ou AVIF.";
  }

  if (mime && !ACCEPTED_PORTRAIT_MIME_TYPES.includes(mime)) {
    return "Format d'image non pris en charge. Utilisez PNG, JPEG, WebP, GIF ou AVIF.";
  }

  if (!mime) {
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith(".png") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".webp") ||
      lowerName.endsWith(".gif") ||
      lowerName.endsWith(".avif");
    if (!hasAllowedExt) {
      return "Format d'image non reconnu. Utilisez PNG, JPEG, WebP, GIF ou AVIF.";
    }
  }

  if (file.size === 0) {
    return "Le fichier image sélectionné est vide.";
  }

  if (file.size > MAX_PORTRAIT_SOURCE_BYTES) {
    return "L'image dépasse la taille maximale autorisée (10 Mo).";
  }

  return null;
}

/**
 * Lit un fichier image local en Data URI (`data:image/...;base64,...`)
 * sans utiliser `URL.createObjectURL` / `blob:` (CSP `img-src 'self' data:`).
 */
export function readPortraitFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error("Impossible de lire le fichier image sélectionné."));
    };
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string" || !result.startsWith("data:image/")) {
        reject(new Error("Contenu d'image invalide."));
        return;
      }
      if (result.startsWith("data:image/svg+xml")) {
        reject(new Error("Les images SVG ne sont pas autorisées."));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Résout le type MIME d'image autorisé à partir de `file.type` ou de l'extension du fichier.
 */
export function resolvePortraitMimeType(file: File): string | null {
  const mime = file.type.toLowerCase();
  if (mime && ACCEPTED_PORTRAIT_MIME_TYPES.includes(mime)) {
    return mime;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".png")) return "image/png";
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lowerName.endsWith(".webp")) return "image/webp";
  if (lowerName.endsWith(".gif")) return "image/gif";
  if (lowerName.endsWith(".avif")) return "image/avif";
  return null;
}

/**
 * Charge un `HTMLImageElement` à partir d'une Data URI d'image valide (SVG refusé).
 */
export function loadImageElementFromDataUri(
  dataUri: string,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (!dataUri.startsWith("data:image/")) {
      reject(new Error("Contenu d'image invalide."));
      return;
    }
    if (dataUri.startsWith("data:image/svg+xml")) {
      reject(new Error("Les images SVG ne sont pas autorisées."));
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error("Dimensions d'image invalides."));
        return;
      }
      if (
        img.naturalWidth > MAX_PORTRAIT_SOURCE_DIMENSION ||
        img.naturalHeight > MAX_PORTRAIT_SOURCE_DIMENSION ||
        img.naturalWidth * img.naturalHeight > MAX_PORTRAIT_SOURCE_PIXELS
      ) {
        reject(
          new Error(
            `Dimensions d'image trop grandes (${img.naturalWidth}×${img.naturalHeight} px ; maximum ${MAX_PORTRAIT_SOURCE_DIMENSION}×${MAX_PORTRAIT_SOURCE_DIMENSION} px et 33 millions de pixels).`,
          ),
        );
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      reject(
        new Error(
          "Le navigateur n'a pas pu décoder cette image. Essayez PNG, JPEG ou WebP.",
        ),
      );
    };
    img.src = dataUri;
  });
}

/**
 * Charge une image locale en `HTMLImageElement` via `FileReader.readAsDataURL`
 * (compatible avec la CSP air-gapped `img-src 'self' data:`, sans `blob:`).
 */
export async function loadImageElementFromFile(
  file: File,
): Promise<HTMLImageElement> {
  const dataUri = await readPortraitFileAsDataUri(file);
  return loadImageElementFromDataUri(dataUri);
}

/**
 * Convertit un tampon RGBA (`Uint8ClampedArray`) en chaîne base64 par blocs
 * pour éviter tout dépassement de pile d'appels.
 */
export function rgbaToBase64(data: Uint8ClampedArray): string {
  const chunkSize = 8192;
  const chunks: string[] = [];
  for (let i = 0; i < data.length; i += chunkSize) {
    const slice = data.subarray(i, Math.min(i + chunkSize, data.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(""));
}

/**
 * Calcule les bornes de zoom relatives au mode « Remplir » (`zoom = 1`).
 */
export function computePortraitScaleBounds(
  imgWidth: number,
  imgHeight: number,
  canvasWidth = PORTRAIT_WIDTH,
  canvasHeight = PORTRAIT_HEIGHT,
): PortraitScaleBounds {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const coverScale = Math.max(canvasWidth / safeW, canvasHeight / safeH);
  const containScale = Math.min(canvasWidth / safeW, canvasHeight / safeH);
  const containZoom = containScale / coverScale;
  const minZoom = Math.min(0.5, containZoom * 0.8);
  const maxZoom = 4;

  return {
    coverScale,
    containScale,
    containZoom,
    minZoom,
    maxZoom,
  };
}

/**
 * Borne le décalage (en pixels canvas) afin que l'image reste manipulable
 * dans le cadre sans pouvoir disparaître totalement hors champ.
 */
export function clampPortraitOffset(
  offsetX: number,
  offsetY: number,
  imgWidth: number,
  imgHeight: number,
  coverScale: number,
  zoom: number,
  canvasWidth = PORTRAIT_WIDTH,
  canvasHeight = PORTRAIT_HEIGHT,
): { offsetX: number; offsetY: number } {
  const drawW = imgWidth * coverScale * zoom;
  const drawH = imgHeight * coverScale * zoom;

  const maxOffsetX =
    drawW >= canvasWidth
      ? (drawW - canvasWidth) / 2
      : (canvasWidth - drawW) / 2;
  const maxOffsetY =
    drawH >= canvasHeight
      ? (drawH - canvasHeight) / 2
      : (canvasHeight - drawH) / 2;

  return {
    offsetX: Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX)) || 0,
    offsetY: Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY)) || 0,
  };
}

/**
 * Dessine l'image recadrée dans le canvas cible en préservant la transparence (alpha).
 */
export function drawPortraitToCanvas(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  state: PortraitCropState,
  canvasWidth = PORTRAIT_WIDTH,
  canvasHeight = PORTRAIT_HEIGHT,
): void {
  const { coverScale } = computePortraitScaleBounds(
    image.naturalWidth,
    image.naturalHeight,
    canvasWidth,
    canvasHeight,
  );
  const drawW = image.naturalWidth * coverScale * state.zoom;
  const drawH = image.naturalHeight * coverScale * state.zoom;
  const x = (canvasWidth - drawW) / 2 + state.offsetX;
  const y = (canvasHeight - drawH) / 2 + state.offsetY;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x, y, drawW, drawH);
}
