import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Crosshair,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { encodePortraitWebpAsync } from "../../engine/rustBridge";
import {
  clampPortraitOffset,
  computePortraitScaleBounds,
  drawPortraitToCanvas,
  PORTRAIT_HEIGHT,
  PORTRAIT_WIDTH,
  rgbaToBase64,
} from "../../utils/portrait";

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg, #292524 25%, transparent 25%), linear-gradient(-45deg, #292524 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #292524 75%), linear-gradient(-45deg, transparent 75%, #292524 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
  backgroundColor: "#1c1917",
};

interface PortraitModalProps {
  mode: "preview" | "crop" | null;
  currentPortrait?: string | null;
  sourceImage: HTMLImageElement | null;
  characterName: string;
  isReadOnly?: boolean;
  onApply: (dataUri: string) => void;
  onChangeImage: () => void;
  onRemove: () => void;
  onClose: () => void;
}

export const PortraitModal: React.FC<PortraitModalProps> = ({
  mode,
  currentPortrait,
  sourceImage,
  characterName,
  isReadOnly = false,
  onApply,
  onChangeImage,
  onRemove,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isEncoding, setIsEncoding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bounds = useMemo(() => {
    if (!sourceImage) {
      return {
        coverScale: 1,
        containScale: 1,
        containZoom: 1,
        minZoom: 0.5,
        maxZoom: 4,
      };
    }
    return computePortraitScaleBounds(
      sourceImage.naturalWidth,
      sourceImage.naturalHeight,
    );
  }, [sourceImage]);

  // Reset crop state whenever a new source image is loaded.
  useEffect(() => {
    if (mode === "crop" && sourceImage) {
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setError(null);
      setIsEncoding(false);
    }
  }, [mode, sourceImage]);

  // Close on Escape key.
  useEffect(() => {
    if (!mode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isEncoding) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, isEncoding, onClose]);

  // Redraw crop canvas on transform changes.
  useEffect(() => {
    if (mode !== "crop" || !sourceImage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawPortraitToCanvas(ctx, sourceImage, { zoom, offsetX, offsetY });
  }, [mode, sourceImage, zoom, offsetX, offsetY]);

  const applyZoom = useCallback(
    (nextZoomRaw: number, anchorCanvasX?: number, anchorCanvasY?: number) => {
      if (!sourceImage) return;
      const nextZoom = Math.max(
        bounds.minZoom,
        Math.min(bounds.maxZoom, nextZoomRaw),
      );
      setZoom((prevZoom) => {
        const ratio = nextZoom / prevZoom;
        const ax = anchorCanvasX ?? PORTRAIT_WIDTH / 2;
        const ay = anchorCanvasY ?? PORTRAIT_HEIGHT / 2;
        const relX = ax - PORTRAIT_WIDTH / 2;
        const relY = ay - PORTRAIT_HEIGHT / 2;

        setOffsetX((prevX) => {
          const targetX = relX - (relX - prevX) * ratio;
          return clampPortraitOffset(
            targetX,
            0,
            sourceImage.naturalWidth,
            sourceImage.naturalHeight,
            bounds.coverScale,
            nextZoom,
          ).offsetX;
        });
        setOffsetY((prevY) => {
          const targetY = relY - (relY - prevY) * ratio;
          return clampPortraitOffset(
            0,
            targetY,
            sourceImage.naturalWidth,
            sourceImage.naturalHeight,
            bounds.coverScale,
            nextZoom,
          ).offsetY;
        });
        return nextZoom;
      });
    },
    [bounds.coverScale, bounds.maxZoom, bounds.minZoom, sourceImage],
  );

  // Non-passive wheel listener for smooth zoom anchored under the cursor.
  useEffect(() => {
    if (mode !== "crop" || !sourceImage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const canvasX =
        ((event.clientX - rect.left) / rect.width) * PORTRAIT_WIDTH;
      const canvasY =
        ((event.clientY - rect.top) / rect.height) * PORTRAIT_HEIGHT;
      const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
      applyZoom(zoom * factor, canvasX, canvasY);
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [mode, sourceImage, zoom, applyZoom]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (isEncoding) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originOffsetX: offsetX,
      originOffsetY: offsetY,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !sourceImage) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = PORTRAIT_WIDTH / rect.width;
    const scaleY = PORTRAIT_HEIGHT / rect.height;
    const nextX = drag.originOffsetX + (event.clientX - drag.startX) * scaleX;
    const nextY = drag.originOffsetY + (event.clientY - drag.startY) * scaleY;
    const clamped = clampPortraitOffset(
      nextX,
      nextY,
      sourceImage.naturalWidth,
      sourceImage.naturalHeight,
      bounds.coverScale,
      zoom,
    );
    setOffsetX(clamped.offsetX);
    setOffsetY(clamped.offsetY);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const handleConfirmCrop = async () => {
    if (!sourceImage || isEncoding) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Impossible d'accéder au contexte graphique du navigateur.");
      return;
    }

    setIsEncoding(true);
    setError(null);
    try {
      drawPortraitToCanvas(ctx, sourceImage, { zoom, offsetX, offsetY });
      const imageData = ctx.getImageData(0, 0, PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
      const rgbaBase64 = rgbaToBase64(imageData.data);
      const dataUri = await encodePortraitWebpAsync(
        rgbaBase64,
        PORTRAIT_WIDTH,
        PORTRAIT_HEIGHT,
      );
      onApply(dataUri);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Échec de la compression WebP du portrait.",
      );
    } finally {
      setIsEncoding(false);
    }
  };

  if (!mode) return null;

  const displayName = characterName.trim() || "le personnage";

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-stone-900 border border-stone-700/80 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-stone-950/80 border-b border-stone-800">
          <h3 className="font-serif font-bold text-base text-amber-200">
            {mode === "crop"
              ? "Recadrer le portrait (ratio 2:3)"
              : `Portrait de ${displayName}`}
          </h3>
          <button
            type="button"
            disabled={isEncoding}
            onClick={onClose}
            className="text-stone-400 hover:text-stone-200 disabled:opacity-40 p-1 rounded-md hover:bg-stone-800 transition"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 flex flex-col items-center space-y-4">
          {mode === "preview" && currentPortrait && (
            <div
              style={CHECKERBOARD_STYLE}
              className="w-60 sm:w-64 aspect-[2/3] rounded-lg border-2 border-amber-800/70 overflow-hidden shadow-lg"
            >
              <img
                src={currentPortrait}
                alt={`Portrait de ${displayName}`}
                className="w-full h-full object-cover object-center"
              />
            </div>
          )}

          {mode === "crop" && sourceImage && (
            <>
              <div
                style={CHECKERBOARD_STYLE}
                className="w-60 sm:w-64 aspect-[2/3] rounded-lg border-2 border-amber-600/80 overflow-hidden shadow-lg relative"
              >
                <canvas
                  ref={canvasRef}
                  width={PORTRAIT_WIDTH}
                  height={PORTRAIT_HEIGHT}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
                />
              </div>

              <p className="text-[11px] text-stone-400 text-center">
                Glissez pour déplacer • Molette ou curseur pour zoomer. La
                transparence est préservée.
              </p>

              {/* Zoom controls */}
              <div className="w-full space-y-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isEncoding}
                    onClick={() => applyZoom(zoom / 1.15)}
                    className="p-1.5 rounded-md bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200 transition"
                    title="Dézoomer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <input
                    type="range"
                    min={bounds.minZoom}
                    max={bounds.maxZoom}
                    step={0.01}
                    value={zoom}
                    disabled={isEncoding}
                    onChange={(e) => applyZoom(Number(e.target.value))}
                    className="flex-1 accent-amber-500"
                    aria-label="Facteur de zoom du portrait"
                  />
                  <button
                    type="button"
                    disabled={isEncoding}
                    onClick={() => applyZoom(zoom * 1.15)}
                    className="p-1.5 rounded-md bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200 transition"
                    title="Zoomer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-right font-mono text-xs text-amber-300">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                {/* Quick framing presets */}
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={isEncoding}
                    onClick={() => {
                      setZoom(1);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-xs text-stone-200 transition"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Remplir</span>
                  </button>
                  <button
                    type="button"
                    disabled={isEncoding}
                    onClick={() => {
                      setZoom(bounds.containZoom);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-xs text-stone-200 transition"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Tout afficher</span>
                  </button>
                  <button
                    type="button"
                    disabled={isEncoding}
                    onClick={() => {
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-xs text-stone-200 transition"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Centrer</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="w-full rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 bg-stone-950/60 border-t border-stone-800">
          {mode === "preview" ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-300 transition"
              >
                Fermer
              </button>
              {!isReadOnly && (
                <>
                  <button
                    type="button"
                    onClick={onRemove}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-red-950/70 hover:bg-red-900/90 text-red-200 border border-red-800/60 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                  <button
                    type="button"
                    onClick={onChangeImage}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-stone-950 shadow-sm transition"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Changer</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isEncoding}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-300 transition"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isEncoding}
                onClick={handleConfirmCrop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-stone-950 shadow-sm transition"
              >
                {isEncoding ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Compression WebP...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Appliquer</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
