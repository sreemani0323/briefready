import { KINDS, type Brief, type Kind, type Message, type Point, type Reason, type Receipt, type Status, type Suggestion } from "./types";
import { isGenuine, whyNotConfirmed } from "./receipts";

/**
 * Checks a brief that arrives from outside, such as a save request. It is rebuilt
 * from known fields only. The receipt check runs again here, so a changed request
 * cannot store a Confirmed point without a real quote.
 */

const STATUSES: Status[] = ["confirmed", "unclear", "added"];
const REASONS: Reason[] = ["vague", "hedged", "relative", "mentioned", "ambiguous"];
export const MAX_TEXT = 10_000;
export const MAX_MESSAGES = 200;

class Invalid extends Error {}
type Fields = Record<string, unknown>;

const need: (ok: boolean) => asserts ok = (ok) => {
  if (!ok) throw new Invalid();
};
const fields = (v: unknown): Fields => {
  need(typeof v === "object" && v !== null && !Array.isArray(v));
  return v as Fields;
};
const text = (v: unknown, max = MAX_TEXT): string => {
  need(typeof v === "string" && v.length <= max);
  return v as string;
};
const id = (v: unknown): string => {
  const s = text(v, 80);
  need(/^[\w:-]+$/.test(s));
  return s;
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T => {
  need(allowed.includes(v as T));
  return v as T;
};
const list = <T>(v: unknown, max: number, read: (item: unknown) => T): T[] => {
  need(Array.isArray(v) && v.length <= max);
  return (v as unknown[]).map(read);
};
const reasonOf = (v: unknown) => (v === undefined ? {} : { reason: oneOf(v, REASONS) });

const message = (v: unknown): Message => {
  const m = fields(v);
  return {
    id: id(m.id),
    from: oneOf(m.from, ["request", "reply"] as const),
    text: text(m.text),
    ...(m.question !== undefined && { question: text(m.question) }),
  };
};
const receipt = (v: unknown): Receipt => {
  const r = fields(v);
  need(Number.isInteger(r.start) && Number.isInteger(r.end));
  return { messageId: id(r.messageId), start: r.start as number, end: r.end as number, quote: text(r.quote) };
};
const point = (v: unknown): Point => {
  const p = fields(v);
  const original = p.original === undefined ? null : fields(p.original);
  return {
    id: id(p.id),
    kind: oneOf(p.kind, KINDS),
    text: text(p.text),
    status: oneOf(p.status, STATUSES),
    receipts: list(p.receipts, 10, receipt),
    ...reasonOf(p.reason),
    ...(p.partial === true && { partial: true }),
    ...(original && { original: { text: text(original.text), status: oneOf(original.status, STATUSES), ...reasonOf(original.reason) } }),
  };
};
const suggestion = (v: unknown): Suggestion => {
  const s = fields(v);
  return { id: id(s.id), kind: oneOf(s.kind, KINDS), receipt: receipt(s.receipt), ...reasonOf(s.reason) };
};

export function readBriefFrom(v: unknown): Brief | null {
  try {
    const b = fields(v);
    const edits = Object.entries(fields(b.questionEdits)).map(([k, t]) => [id(k), text(t)]);
    need(edits.length <= 300);
    const brief: Brief = {
      id: id(b.id),
      title: text(b.title),
      messages: list(b.messages, MAX_MESSAGES, message),
      points: list(b.points, 300, point),
      dismissed: list(b.dismissed, KINDS.length, (k): Kind => oneOf(k, KINDS)),
      questionEdits: Object.fromEntries(edits),
      hiddenQuestions: list(b.hiddenQuestions, 300, id),
      notes: text(b.notes),
      ...(b.ai !== undefined && { ai: oneOf(b.ai, ["pending", "done", "failed"] as const) }),
      ...(b.suggestions !== undefined && { suggestions: list(b.suggestions, 20, suggestion) }),
      createdAt: text(b.createdAt, 40),
      updatedAt: text(b.updatedAt, 40),
    };
    need(brief.messages[0]?.from === "request");
    for (const p of brief.points) {
      need(p.receipts.every((r) => isGenuine(r, brief.messages)));
      if (p.status === "confirmed") need(whyNotConfirmed(p, brief.messages) === null);
      if (p.status === "unclear") need(p.receipts.length > 0);
      // Restoring brings this status back, so it must be true as well.
      if (p.original?.status === "confirmed") need(whyNotConfirmed({ ...p, text: p.original.text }, brief.messages) === null);
    }
    need((brief.suggestions ?? []).every((s) => isGenuine(s.receipt, brief.messages)));
    return brief;
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}
