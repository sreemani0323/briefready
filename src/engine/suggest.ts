import { KINDS, type Brief, type Kind, type Message, type Point, type Reason, type Suggestion } from "./types";
import { DELIVERABLE_NOUN, NEGATOR, NOT_NEEDED, ROUGH_NUMBER, WRITTEN_CONTENT } from "./lexicon";
import { extract, readClauses } from "./extract";
import { findReceipt, isGenuine, isOnlyVague, receiptAt, whyNotConfirmed } from "./receipts";
import { overlaps, sentenceCase } from "./text";

/**
 * Suggestions from a language model.
 *
 * The model may only point at words in the client's message and say what kind of
 * decision they are about. Code then checks that the words are really there and
 * works out the status. Nothing enters the brief until the user accepts it.
 */

/** What the model is allowed to say. */
export interface Hint {
  kind: Kind;
  quote: string;
  clear: boolean;
}

const MAX_SUGGESTIONS = 8;
const MAX_QUOTE = 240;

/** Keeps the well-formed entries of a model's answer and ignores the rest. */
export function readHints(answer: unknown): Hint[] {
  const list = (answer as { points?: unknown } | null)?.points;
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (h): h is Hint =>
        !!h && KINDS.includes(h.kind) && typeof h.quote === "string" && h.quote.length <= MAX_QUOTE && typeof h.clear === "boolean",
    )
    .map(({ kind, quote, clear }) => ({ kind, quote, clear }));
}

/** Why the quoted words do not settle a decision, or undefined when they do. */
export function doubt(kind: Kind, message: Message, start: number, end: number): Reason | undefined {
  const quote = message.text.slice(start, end);
  if (isOnlyVague(quote)) return "vague";
  // Read the words around the quote the same way the rules do.
  const read = readClauses(message.text).filter((c) => overlaps(c, { start, end }));
  if (ROUGH_NUMBER.test(quote) || read.some((c) => c.mood === "hedged" || c.mood === "open")) return "hedged";
  // "We don't need a blog" quoted as "a blog" would say the opposite.
  const saysNo = NEGATOR.test(quote) || NOT_NEEDED.test(quote);
  if (kind === "exclusion" ? !saysNo : saysNo || read.some((c) => c.mood === "negated" && end > c.negatedFrom)) return "mentioned";
  // The deliverable decides the whole checklist, so "online" alone must not settle it.
  if (kind === "deliverable" && !new RegExp(`\\b${DELIVERABLE_NOUN}\\b`, "i").test(quote)) return "mentioned";
  if (kind === "deadline") {
    const dates = extract({ ...message, text: `need it ${quote}` }).filter((p) => p.kind === "deadline");
    if (!dates.some((d) => d.status === "confirmed")) return dates[0]?.reason ?? "vague";
  }
  return undefined;
}

const mostly = (inner: { start: number; end: number }, outer: { start: number; end: number }) =>
  overlaps(inner, outer) &&
  Math.min(inner.end, outer.end) - Math.max(inner.start, outer.start) > (inner.end - inner.start) / 2;

/** Turns hints into suggestions. A hint without a real quote, or one the rules already found, is dropped. */
export function toSuggestions(brief: Pick<Brief, "messages" | "points">, hints: Hint[], newId: () => string): Suggestion[] {
  const message = brief.messages.find((m) => m.from === "request");
  if (!message) return [];
  const known = brief.points.flatMap((p) => p.receipts).filter((r) => r.messageId === message.id);
  const out: Suggestion[] = [];
  for (const hint of hints) {
    const found = findReceipt(message, hint.quote);
    if (!found) continue;
    const receipt = receiptAt(message, found.start, found.end);
    if (receipt.quote.length < 3 || splitsWord(message.text, receipt.start, receipt.end)) continue;
    // Either way round: a repeat of a known point, or a whole sentence wrapped around one.
    if ([...known, ...out.map((s) => s.receipt)].some((r) => mostly(receipt, r) || mostly(r, receipt))) continue;
    const reason = doubt(hint.kind, message, receipt.start, receipt.end) ?? (hint.clear ? undefined : "mentioned");
    out.push({ id: newId(), kind: hint.kind, receipt, ...(reason && { reason }) });
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out.sort((a, b) => a.receipt.start - b.receipt.start);
}

const splitsWord = (text: string, start: number, end: number) =>
  /[\p{L}\d]{2}/u.test(text.slice(Math.max(0, start - 1), start + 1)) || /[\p{L}\d]{2}/u.test(text.slice(end - 1, end + 1));

/** The point a suggestion becomes when the user accepts it. It faces the same receipt check as every other point. */
export function fromSuggestion(s: Suggestion, messages: Message[]): Point | null {
  if (!isGenuine(s.receipt, messages)) return null;
  const point: Point = {
    id: s.id,
    kind: s.kind,
    text: sentenceCase(s.receipt.quote.replace(/\s+/g, " ")),
    status: "confirmed",
    receipts: [s.receipt],
    ...(s.kind === "content" && !WRITTEN_CONTENT.test(s.receipt.quote) && { partial: true }),
  };
  if (s.reason) return { ...point, status: "unclear", reason: s.reason };
  return whyNotConfirmed(point, messages) ? { ...point, status: "unclear", reason: "vague" } : point;
}
