import type { Kind, Message, Point, Receipt } from "./types";
import { VAGUE } from "./lexicon";
import { trimSpan } from "./text";

/**
 * The receipt check: "No receipt, no confirm."
 *
 * Every route to a Confirmed point goes through whyNotConfirmed(). It does not matter
 * whether the point came from the rules, a language model or the user.
 */

/** True when the receipt still points at exactly the words it claims to quote. */
export function isGenuine(receipt: Receipt, messages: Message[]): boolean {
  const message = messages.find((m) => m.id === receipt.messageId);
  return !!message && receipt.quote.trim() !== "" && message.text.slice(receipt.start, receipt.end) === receipt.quote;
}

const plain = (c: string) => (/[‘’]/.test(c) ? "'" : /[“”]/.test(c) ? '"' : c.toLowerCase());

/**
 * Finds a quote in a message and returns a receipt for the client's original characters.
 * Only case, spacing and quote-mark style may differ. Returns null when it is not there.
 */
export function findReceipt(message: Message, quote: string): Receipt | null {
  const wanted = [...quote.trim()].map(plain).join("").replace(/\s+/g, " ");
  if (!wanted) return null;
  let flat = "";
  const at: number[] = [];
  for (let i = 0; i < message.text.length; i++) {
    const c = /\s/.test(message.text[i]) ? " " : plain(message.text[i]);
    if (c === " " && flat.endsWith(" ")) continue;
    // Lowercasing can lengthen a character, so record a position for each result.
    for (const unit of c) {
      flat += unit;
      for (let n = 0; n < unit.length; n++) at.push(i);
    }
  }
  const found = flat.indexOf(wanted);
  if (found < 0) return null;
  const start = at[found];
  const end = at[found + wanted.length - 1] + 1;
  return { messageId: message.id, start, end, quote: message.text.slice(start, end) };
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
};

/** Words that add no new claim, so they may appear without being in the quote. */
const FILLER = new Set(
  ("a an the and or of for to in on at by with from as is are be been will would should can it its this that these those " +
    "we our us i my me you your they their them he she his her people person user customer client visitor who which what when " +
    "do does have has not no without included include excluded website site page need want use see get there so if then all any " +
    "live done finished supply supplies send sends provide provides write writes").split(" "),
);

const NEGATIVE = /\b(?:no|not|never|without|skip|exclude[ds]?|excluding|\w+n['’]t)\b/i;

function stem(word: string): string {
  return word.replace(/(?:ies|y)$/, "i").replace(/(?:ing|ed|es|s|e)$/, "");
}

function claims(text: string): { numbers: Set<string>; words: Set<string> } {
  const numbers = new Set<string>();
  const words = new Set<string>();
  for (const raw of text.toLowerCase().replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?|[\p{L}]+(?:['’][\p{L}]+)?/gu) ?? []) {
    if (/^\d/.test(raw)) numbers.add(raw);
    else if (NUMBER_WORDS[raw]) numbers.add(NUMBER_WORDS[raw]);
    else {
      const word = raw.replace(/['’].*$/, "");
      if (word && !FILLER.has(word) && !FILLER.has(stem(word))) words.add(stem(word));
    }
  }
  return { numbers, words };
}

/** Words or numbers in the text that the quotes do not contain. Empty means the quotes back it up. */
export function unsupported(text: string, quotes: string[], kind?: Kind): string[] {
  const said = claims(quotes.join(" \n "));
  const stated = claims(text);
  const extra = [
    ...[...stated.numbers].filter((n) => !said.numbers.has(n)),
    ...[...stated.words].filter((w) => !said.words.has(w)),
  ];
  // "No login" must not turn into "login", nor the other way round.
  if (kind !== "exclusion" && NEGATIVE.test(text) !== quotes.some((q) => NEGATIVE.test(q))) extra.push("not");
  return extra;
}

const ONLY_VAGUE = VAGUE.map((v) => new RegExp(`^(?:${v.pattern}|\\s|,|and|&|but|something|very|really|it|need|needed)+$`, "i"));

/** True when a quote is nothing but vague wording, such as "ASAP" or "modern and simple". */
export function isOnlyVague(quote: string): boolean {
  return ONLY_VAGUE.some((r) => r.test(quote.trim()));
}

export type Refusal = "no-receipt" | "beyond-quote" | "vague";

/** Returns why a point may not be Confirmed, or null when it may. */
export function whyNotConfirmed(point: Pick<Point, "kind" | "text" | "receipts">, messages: Message[]): Refusal | null {
  const genuine = point.receipts.filter((r) => isGenuine(r, messages));
  if (genuine.length === 0 || genuine.length !== point.receipts.length) return "no-receipt";
  if (genuine.every((r) => isOnlyVague(r.quote))) return "vague";
  if (!point.text.trim() || unsupported(point.text, genuine.map((r) => r.quote), point.kind).length > 0) return "beyond-quote";
  return null;
}

export function receiptAt(message: Message, start: number, end: number): Receipt {
  const s = trimSpan(message.text, { start, end });
  return { messageId: message.id, ...s, quote: message.text.slice(s.start, s.end) };
}
