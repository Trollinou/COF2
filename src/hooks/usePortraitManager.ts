import { commands } from "@platform";
import { useCallback, useState } from "react";
import { formatIpcError } from "../engine/rustBridge";
import {
  loadImageElementFromDataUri,
  loadImageElementFromFile,
  validatePortraitFile,
} from "../utils/portrait";

interface UsePortraitManagerParams {
  portrait?: string | null;
  isReadOnly: boolean;
  onUpdatePortrait: (dataUri: string | undefined) => void;
}

export function usePortraitManager({
  portrait,
  isReadOnly,
  onUpdatePortrait,
}: UsePortraitManagerParams) {
  const [modalMode, setModalMode] = useState<"preview" | "crop" | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openFilePicker = useCallback(async () => {
    if (isReadOnly) return;
    setError(null);
    const res = await commands.pickPortraitImageFile();
    if (res.status === "error") {
      if (res.error.kind === "Cancelled") return;
      setError(formatIpcError(res.error, "Impossible de charger le portrait."));
      return;
    }
    try {
      const img = await loadImageElementFromDataUri(res.data);
      setSourceImage(img);
      setModalMode("crop");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger l'image sélectionnée.",
      );
    }
  }, [isReadOnly]);

  const handleFile = useCallback(
    async (file: File) => {
      if (isReadOnly) return;
      const validationError = validatePortraitFile(file);
      if (validationError) {
        setError(validationError);
        return;
      }
      setError(null);
      try {
        const img = await loadImageElementFromFile(file);
        setSourceImage(img);
        setModalMode("crop");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger l'image sélectionnée.",
        );
      }
    },
    [isReadOnly],
  );

  const handleHeroPortraitClick = useCallback(() => {
    if (portrait) {
      setError(null);
      setModalMode("preview");
    } else if (!isReadOnly) {
      void openFilePicker();
    }
  }, [portrait, isReadOnly, openFilePicker]);

  const applyPortrait = useCallback(
    (dataUri: string) => {
      onUpdatePortrait(dataUri);
      setModalMode(null);
      setSourceImage(null);
      setError(null);
    },
    [onUpdatePortrait],
  );

  const removePortrait = useCallback(() => {
    if (isReadOnly) return;
    onUpdatePortrait(undefined);
    setModalMode(null);
    setSourceImage(null);
    setError(null);
  }, [isReadOnly, onUpdatePortrait]);

  const closeModal = useCallback(() => {
    setModalMode(null);
    setSourceImage(null);
  }, []);

  return {
    modalMode,
    sourceImage,
    error,
    openFilePicker,
    handleFile,
    handleHeroPortraitClick,
    applyPortrait,
    removePortrait,
    closeModal,
  };
}
