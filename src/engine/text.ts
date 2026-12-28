/** Splitting client text into sentences and clauses while keeping exact positions. */

export interface Span {
  start: number;
  end: number;
}

export interface Sentence extends Span {
  isQuestion: boolean;
}

const ABBREVIATION = /(?:\b(?:rs|e\.g|i\.e|etc|mr|mrs|ms|dr|no|approx|a\.s\.a\.p))$/i;

export function sentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let start = 0;
  const push = (end: number, isQuestion: boolean) => {
    if (text.slice(start, end).trim()) out.push({ start, end, isQuestion });
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!".!?;\n".includes(c)) continue;
    const next = text[i + 1];
    if (c === ".") {
      // Not a sentence end inside "1.5", "Next.js" or after "Rs."
      if (next !== undefined && !/\s/.test(next)) continue;
      const nextWord = text.slice(i + 1).trimStart()[0];
      if (ABBREVIATION.test(text.slice(start, i)) && nextWord && !/[A-Z]/.test(nextWord)) continue;
    }
    push(i, c === "?");
    start = i + 1;
  }
  push(text.length, false);
  return out;
}

/** Commas and joining words that can change what a "no" or "maybe" applies to. */
const CLAUSE_BREAK =
  /,(?!\d{2,3}\b)|\bbut\b|\balthough\b|\bhowever\b|\b(?:and|or|plus)\s+(?=(?:maybe|perhaps|possibly|probably|ideally|not|no|without)\b)/gi;

export function clauses(text: string, sentence: Span): Span[] {
  const body = text.slice(sentence.start, sentence.end);
  const out: Span[] = [];
  let start = 0;
  for (const m of body.matchAll(CLAUSE_BREAK)) {
    out.push({ start: sentence.start + start, end: sentence.start + m.index });
    start = m.index + m[0].length;
  }
  out.push({ start: sentence.start + start, end: sentence.end });
  return out.filter((s) => text.slice(s.start, s.end).trim());
}

/** Shrinks a span so that it neither starts nor ends with spaces or loose punctuation. */
export function trimSpan(text: string, span: Span): Span {
  let { start, end } = span;
  while (start < end && /[\s,;:.!?\-–—*•]/.test(text[start])) start++;
  while (end > start && /[\s,;:.!?\-–—]/.test(text[end - 1])) end--;
  return { start, end };
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

export function sentenceCase(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}
