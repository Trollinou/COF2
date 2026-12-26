export type RuleTextSegment =
  | { type: "text"; value: string }
  | { type: "italic"; value: string };

/**
 * Découpe un texte de règle COF2 en segments texte brut / italique (`*mot*`),
 * en convertissant les astérisques échappés (`\*`) en `*` littéral sans déclencher d'italique.
 */
export function tokenizeRuleMarkdown(text: string): RuleTextSegment[] {
  if (!text?.includes("*")) {
    return [{ type: "text", value: text }];
  }

  const segments: RuleTextSegment[] = [];
  let buffer = "";
  let i = 0;

  const flushText = () => {
    if (buffer.length > 0) {
      segments.push({ type: "text", value: buffer });
      buffer = "";
    }
  };

  while (i < text.length) {
    // Séquence échappée `\*` -> `*` littéral.
    if (text[i] === "\\" && i + 1 < text.length && text[i + 1] === "*") {
      buffer += "*";
      i += 2;
      continue;
    }

    // Début potentiel d'italique `*...*` (pas `**`, pas suivi d'un espace).
    if (
      text[i] === "*" &&
      i + 1 < text.length &&
      text[i + 1] !== "*" &&
      !/\s/.test(text[i + 1])
    ) {
      let j = i + 1;
      let italicBuf = "";
      let foundClose = false;

      while (j < text.length) {
        if (text[j] === "\\" && j + 1 < text.length && text[j + 1] === "*") {
          italicBuf += "*";
          j += 2;
          continue;
        }
        if (text[j] === "*") {
          const prevChar = text[j - 1];
          if (italicBuf.length > 0 && !/\s/.test(prevChar)) {
            foundClose = true;
          }
          break;
        }
        italicBuf += text[j];
        j += 1;
      }

      if (foundClose) {
        flushText();
        segments.push({ type: "italic", value: italicBuf });
        i = j + 1;
        continue;
      }
    }

    buffer += text[i];
    i += 1;
  }

  flushText();
  return segments.length > 0 ? segments : [{ type: "text", value: text }];
}
