import type React from "react";
import { useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";

interface PortraitSectionProps {
  portrait?: string | null;
  characterName: string;
  isReadOnly?: boolean;
  error?: string | null;
  onImportClick: () => void;
  onFileDrop: (file: File) => void;
  onRemove: () => void;
}

export const PortraitSection: React.FC<PortraitSectionProps> = ({
  portrait,
  characterName,
  isReadOnly = false,
  error,
  onImportClick,
  onFileDrop,
  onRemove,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (event: React.DragEvent<HTMLButtonElement>) => {
    if (isReadOnly) return;
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLButtonElement>) => {
    if (isReadOnly) return;
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileDrop(file);
    }
  };

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 shadow-sm space-y-3">
      <h4 className="font-serif font-bold text-amber-200 text-base border-b border-stone-800 pb-2">
        Portrait du Héros
      </h4>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <button
          type="button"
          disabled={isReadOnly}
          onClick={onImportClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`w-28 aspect-[2/3] shrink-0 rounded-lg overflow-hidden border-2 transition flex flex-col items-center justify-center relative ${
            isDragging
              ? "border-amber-400 bg-amber-950/30"
              : portrait
                ? "border-amber-800/70 hover:border-amber-500 bg-stone-950"
                : "border-dashed border-stone-700 hover:border-amber-500/80 bg-stone-950/60"
          } disabled:cursor-default disabled:hover:border-stone-700`}
          title={
            isReadOnly
              ? "Portrait du personnage"
              : portrait
                ? "Cliquez ou déposez une image pour changer le portrait"
                : "Cliquez ou déposez une image pour importer un portrait"
          }
        >
          {portrait ? (
            <img
              src={portrait}
              alt={`Portrait de ${characterName || "Héros"}`}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 px-2 text-center text-stone-500">
              {isDragging ? (
                <Upload className="w-5 h-5 text-amber-400" />
              ) : (
                <ImagePlus className="w-5 h-5 text-stone-500" />
              )}
              <span className="text-[10px] leading-tight">
                {isDragging ? "Déposer ici" : "Ajouter un portrait"}
              </span>
            </div>
          )}
        </button>

        <div className="space-y-2.5 flex-1 min-w-0">
          <p className="text-xs text-stone-300 leading-relaxed">
            Optionnel. Affiché dans le bandeau du héros et sur la fiche PDF
            imprimable. Format <strong>WebP</strong> compressé automatiquement
            (ratio <strong>2:3</strong>, 480×720 px max, transparence préservée)
            et sauvegardé directement dans le fichier <code>.cof2</code>.
          </p>
          <p className="text-[11px] text-stone-500">
            Formats acceptés : PNG, JPEG, WebP, GIF, AVIF (max 10 Mo, SVG
            refusé).
          </p>

          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onImportClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-stone-950 transition shadow-sm"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{portrait ? "Changer" : "Importer un portrait"}</span>
              </button>
              {portrait && (
                <button
                  type="button"
                  onClick={onRemove}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-950/70 hover:bg-red-900/90 text-red-200 border border-red-800/60 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer</span>
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-1.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
