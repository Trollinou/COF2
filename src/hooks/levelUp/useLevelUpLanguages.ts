import { type RefObject, useCallback, useState } from "react";
import type { CharacterSheet, ComputedCharacterStats } from "../../types/cof2";
import { isSameLanguage } from "../../utils/uiConstants";

interface UseLevelUpLanguagesParams {
  character: CharacterSheet;
  projectedStatsRef: RefObject<ComputedCharacterStats | null>;
}

export function useLevelUpLanguages({
  character,
  projectedStatsRef,
}: UseLevelUpLanguagesParams) {
  const [languagesLearned, setLanguagesLearned] = useState<string[]>([]);
  const [talentsLearned, setTalentsLearned] = useState<string[]>([]);

  const handleAddLanguage = useCallback(
    (lang: string) => {
      const projectedStats = projectedStatsRef.current;
      if (!projectedStats) return;
      const existing = [...(character.languages || []), ...languagesLearned];
      if (existing.some((l) => isSameLanguage(l, lang))) return;
      if (
        projectedStats.languagesInfo.automaticLanguages.some((l) =>
          isSameLanguage(l, lang),
        )
      ) {
        return;
      }
      setLanguagesLearned((prev) => [...prev, lang]);
    },
    [character.languages, languagesLearned, projectedStatsRef],
  );

  const handleRemoveLanguage = useCallback(
    (lang: string) => {
      if (languagesLearned.some((l) => isSameLanguage(l, lang))) {
        setLanguagesLearned((prev) =>
          prev.filter((l) => !isSameLanguage(l, lang)),
        );
      }
    },
    [languagesLearned],
  );

  const handleAddTalent = useCallback(
    (talent: string) => {
      const existing = [
        ...(character.secondaryTalents || []),
        ...talentsLearned,
      ];
      if (existing.some((t) => t.toLowerCase() === talent.toLowerCase()))
        return;
      setTalentsLearned((prev) => [...prev, talent]);
    },
    [character.secondaryTalents, talentsLearned],
  );

  const handleRemoveTalent = useCallback(
    (talent: string) => {
      if (
        talentsLearned.some((t) => t.toLowerCase() === talent.toLowerCase())
      ) {
        setTalentsLearned((prev) =>
          prev.filter((t) => t.toLowerCase() !== talent.toLowerCase()),
        );
      }
    },
    [talentsLearned],
  );

  return {
    languagesLearned,
    talentsLearned,
    handleAddLanguage,
    handleRemoveLanguage,
    handleAddTalent,
    handleRemoveTalent,
  };
}
