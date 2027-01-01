import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { commands } from "@platform";
import { AlertCircle, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import type { BookChallengeQuestion } from "../../bindings";
import {
  type ExtensionBookId,
  getExtensionBookLabel,
} from "../../config/sourceBooks";

interface BookUnlockPanelProps {
  book: ExtensionBookId;
  onUnlocked: (book: ExtensionBookId) => void;
  onCancel: () => void;
}

const REQUIRED_ANSWERS = 2;

function pickRandomPair(
  pool: BookChallengeQuestion[],
): BookChallengeQuestion[] {
  if (pool.length <= REQUIRED_ANSWERS) {
    return [...pool];
  }
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, REQUIRED_ANSWERS);
}

const BOOK_ACCENT_STYLES: Record<
  ExtensionBookId,
  { border: string; bg: string; text: string; button: string }
> = {
  atlas: {
    border: "border-sky-600/70",
    bg: "bg-sky-950/35",
    text: "text-sky-200",
    button: "bg-sky-500 hover:bg-sky-400 text-stone-950",
  },
  compagnon: {
    border: "border-amber-600/70",
    bg: "bg-amber-950/35",
    text: "text-amber-200",
    button: "bg-amber-500 hover:bg-amber-400 text-stone-950",
  },
  couronne: {
    border: "border-teal-600/70",
    bg: "bg-teal-950/35",
    text: "text-teal-200",
    button: "bg-teal-500 hover:bg-teal-400 text-stone-950",
  },
};

export const BookUnlockPanel: React.FC<BookUnlockPanelProps> = ({
  book,
  onUnlocked,
  onCancel,
}) => {
  const [pool, setPool] = useState<BookChallengeQuestion[]>([]);
  const [selected, setSelected] = useState<BookChallengeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [invalidIds, setInvalidIds] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const label = getExtensionBookLabel(book);
  const {
    border: accentBorder,
    bg: accentBg,
    text: accentText,
    button: accentButton,
  } = BOOK_ACCENT_STYLES[book];

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    setAnswers({});
    setInvalidIds({});

    commands
      .getBookChallengeQuestions(book)
      .then((questions) => {
        if (cancelled) return;
        setPool(questions);
        setSelected(pickRandomPair(questions));
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMessage(
          `Impossible de charger les questions de vérification pour l'ouvrage ${label}.`,
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [book, label]);

  const handleReroll = useCallback(() => {
    if (pool.length === 0) return;
    setSelected(pickRandomPair(pool));
    setAnswers({});
    setInvalidIds({});
    setErrorMessage(null);
  }, [pool]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (selected.length < REQUIRED_ANSWERS || isSubmitting) return;

      setIsSubmitting(true);
      setErrorMessage(null);
      try {
        const payload = selected.map((q) => ({
          questionId: q.id,
          answer: answers[q.id] ?? "",
        }));
        const result = await commands.verifyBookChallenge(book, payload);
        if (result.valid) {
          onUnlocked(book);
          return;
        }
        const nextInvalid: Record<string, boolean> = {};
        for (const item of result.questionResults) {
          if (!item.valid) {
            nextInvalid[item.questionId] = true;
          }
        }
        setInvalidIds(nextInvalid);
        setErrorMessage(
          "Au moins une réponse ne correspond pas à l'ouvrage. Vérifiez la page indiquée ou changez de questions.",
        );
      } catch {
        setErrorMessage(
          "Une erreur est survenue lors de la vérification. Veuillez réessayer.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [answers, book, isSubmitting, onUnlocked, selected],
  );

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border ${accentBorder} ${accentBg} p-4 space-y-3`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <KeyRound className={`w-4 h-4 shrink-0 ${accentText}`} />
          <div>
            <p className={`font-serif font-bold text-sm ${accentText}`}>
              Vérification de possession — {label}
            </p>
            <p className="text-[11px] text-stone-300">
              Répondez aux 2 questions tirées au sort dans votre exemplaire
              (papier ou PDF). Majuscules et accents ignorés.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReroll}
          disabled={isLoading || pool.length <= REQUIRED_ANSWERS}
          className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-sm border border-stone-700 bg-stone-900/80 hover:bg-stone-800 text-stone-200 disabled:opacity-40 transition shrink-0"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Changer de questions</span>
        </button>
      </div>

      {isLoading ? (
        <p className="text-xs text-stone-300 py-2">
          Tirage des questions en cours...
        </p>
      ) : (
        <div className="space-y-2.5">
          {selected.map((question, idx) => {
            const hasError = Boolean(invalidIds[question.id]);
            const inputId = `book-check-${book}-${question.id}`;
            return (
              <div key={question.id} className="space-y-1">
                <label
                  htmlFor={inputId}
                  className="block text-xs font-medium text-stone-100"
                >
                  {idx + 1}. {question.prompt}
                </label>
                <input
                  id={inputId}
                  type="text"
                  autoComplete="off"
                  value={answers[question.id] ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setAnswers((prev) => ({ ...prev, [question.id]: value }));
                    if (invalidIds[question.id]) {
                      setInvalidIds((prev) => ({
                        ...prev,
                        [question.id]: false,
                      }));
                    }
                  }}
                  placeholder="Saisissez le mot ou la valeur exacte..."
                  className={`w-full rounded-lg bg-stone-950 px-3 py-2 text-xs text-stone-100 border focus:outline-none transition ${
                    hasError
                      ? "border-rose-500 focus:border-rose-400"
                      : "border-stone-700 focus:border-amber-400"
                  }`}
                />
              </div>
            );
          })}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-rose-950/60 border border-rose-700/70 px-3 py-2 text-[11px] text-rose-200"
        >
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg border border-stone-700 bg-stone-900 hover:bg-stone-800 text-xs font-medium text-stone-300 transition"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={
            isLoading || isSubmitting || selected.length < REQUIRED_ANSWERS
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-40 ${accentButton}`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            {isSubmitting ? "Vérification..." : "Vérifier et déverrouiller"}
          </span>
        </button>
      </div>
    </form>
  );
};
