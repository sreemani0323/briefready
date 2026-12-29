import type { Brief, Kind, Message, Point, Reason } from "./types";
import { extract } from "./extract";
import { findReceipt, isOnlyVague, whyNotConfirmed, type Refusal } from "./receipts";
import { HEDGE, ROUGH_NUMBER } from "./lexicon";
import { fromSuggestion, toSuggestions, type Hint } from "./suggest";

/** Every change a user can make to a brief. Each function returns a new brief. */

const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const touch = (brief: Brief, change: Partial<Brief>): Brief => ({ ...brief, ...change, updatedAt: now() });

export const MAX_REQUEST_LENGTH = 8000;

export function reviewRequest(text: string, useAi = false): Brief {
  const message: Message = { id: newId(), from: "request", text };
  const points: Point[] = extract(message).map((p) => ({ ...p, id: newId() }));
  const deliverable = points.find((p) => p.kind === "deliverable");
  return {
    id: newId(),
    title: deliverable?.text ?? "Untitled brief",
    messages: [message],
    points,
    dismissed: [],
    questionEdits: {},
    hiddenQuestions: [],
    notes: "",
    ...(useAi && { ai: "pending" as const }),
    createdAt: now(),
    updatedAt: now(),
  };
}

/** Stores what the model noticed. The points in the brief do not change. */
export function addHints(brief: Brief, hints: Hint[]): Brief {
  return touch(brief, { ai: "done", suggestions: toSuggestions(brief, hints, newId) });
}
export const failHints = (brief: Brief): Brief => touch(brief, { ai: "failed" });
export const retryHints = (brief: Brief): Brief => touch(brief, { ai: "pending" });

const without = (brief: Brief, id: string) => (brief.suggestions ?? []).filter((s) => s.id !== id);

/** The user agrees with a suggestion. Its status still comes from the receipt check. */
export function acceptSuggestion(brief: Brief, id: string): Brief {
  const suggestion = brief.suggestions?.find((s) => s.id === id);
  const point = suggestion && fromSuggestion(suggestion, brief.messages);
  return touch(brief, { suggestions: without(brief, id), points: point ? [...brief.points, point] : brief.points });
}
export function dismissSuggestion(brief: Brief, id: string): Brief {
  return touch(brief, { suggestions: without(brief, id) });
}

const update = (brief: Brief, id: string, change: (p: Point) => Point) =>
  touch(brief, { points: brief.points.map((p) => (p.id === id ? change(p) : p)) });

/** Rewording is fine while the receipt still backs it up. Otherwise the point becomes "Added by you". */
export function editPoint(brief: Brief, id: string, text: string): Brief {
  const clean = text.trim();
  if (!clean) return brief;
  return update(brief, id, (p) => {
    if (p.text === clean) return p;
    if (p.receipts.length === 0) return { ...p, text: clean };
    const original = p.original ?? { text: p.text, status: p.status, reason: p.reason };
    if (clean === original.text) return { ...p, ...original, original: undefined };
    const backed = whyNotConfirmed({ ...p, text: clean }, brief.messages) !== "beyond-quote";
    return backed
      ? { ...p, text: clean, status: original.status, reason: original.reason, original }
      : { ...p, text: clean, status: "added", reason: undefined, original };
  });
}

export function restorePoint(brief: Brief, id: string): Brief {
  return update(brief, id, (p) => (p.original ? { ...p, ...p.original, original: undefined } : p));
}

export function removePoint(brief: Brief, id: string): Brief {
  return touch(brief, { points: brief.points.filter((p) => p.id !== id) });
}

/** The user's own detail. It never counts as confirmed, so the question to the client stays open. */
export function addOwnPoint(brief: Brief, kind: Kind, text: string): Brief {
  const clean = text.trim();
  if (!clean) return brief;
  return touch(brief, { points: [...brief.points, { id: newId(), kind, text: clean, status: "added", receipts: [] }] });
}

/** The user decides that wording the rules doubted is clear enough. Vague words cannot be waved through. */
export function confirmPoint(brief: Brief, id: string): { brief: Brief; refusal: Refusal | null } {
  const point = brief.points.find((p) => p.id === id);
  if (!point) return { brief, refusal: "no-receipt" };
  const refusal = whyNotConfirmed(point, brief.messages);
  if (refusal) return { brief, refusal };
  return { brief: update(brief, id, (p) => ({ ...p, status: "confirmed", reason: undefined })), refusal: null };
}

export function markUnclear(brief: Brief, id: string): Brief {
  return update(brief, id, (p) => (p.receipts.length ? { ...p, status: "unclear", reason: "mentioned" } : p));
}

export interface Answer {
  kind: Kind;
  /** The unclear point being answered, if there is one. */
  pointId?: string;
  /** The client's reply, exactly as they wrote it. */
  reply: string;
  /** The part of the reply that settles this decision. Defaults to all of it. */
  quote?: string;
  /** The message the reply is already stored in, if any. */
  messageId?: string;
}

/** Records a client's answer. The quote must really be in the reply, and a vague answer stays unclear. */
export function recordAnswer(brief: Brief, answer: Answer): { brief: Brief; problem: "not-in-reply" | null; stillUnclear: boolean } {
  const reply = answer.reply.trim();
  const known = brief.messages.find((m) => (answer.messageId ? m.id === answer.messageId : m.from === "reply" && m.text === reply));
  const message: Message = known ?? { id: newId(), from: "reply", text: reply };
  const receipt = findReceipt(message, answer.quote?.trim() || reply);
  if (!receipt) return { brief, problem: "not-in-reply", stillUnclear: false };

  let reason: Reason | undefined;
  if (isOnlyVague(receipt.quote)) reason = "vague";
  else if (HEDGE.test(receipt.quote) || ROUGH_NUMBER.test(receipt.quote)) reason = "hedged";
  else if (answer.kind === "deadline") {
    const dates = extract({ ...message, text: `need it ${receipt.quote}` }).filter((p) => p.kind === "deadline");
    if (!dates.some((d) => d.status === "confirmed")) reason = dates[0]?.reason ?? "vague";
  }

  const text = receipt.quote.replace(/\s+/g, " ").trim();
  const point: Point = {
    id: answer.pointId ?? newId(),
    kind: answer.kind,
    text: text[0].toUpperCase() + text.slice(1),
    status: reason ? "unclear" : "confirmed",
    receipts: [receipt],
    ...(reason && { reason }),
  };
  const messages = known ? brief.messages : [...brief.messages, message];
  if (point.status === "confirmed" && whyNotConfirmed(point, messages)) Object.assign(point, { status: "unclear", reason: "vague" });
  const points = answer.pointId
    ? brief.points.map((p) => (p.id === answer.pointId ? point : p))
    : [...brief.points, point];
  // A new wording means a new question, so an old edit must not hide it.
  const questionEdits = { ...brief.questionEdits };
  delete questionEdits[point.id];
  return { brief: touch(brief, { messages, points, questionEdits }), problem: null, stillUnclear: point.status !== "confirmed" };
}

export function dismissKind(brief: Brief, kind: Kind): Brief {
  return touch(brief, { dismissed: [...new Set([...brief.dismissed, kind])] });
}
export function restoreKind(brief: Brief, kind: Kind): Brief {
  return touch(brief, { dismissed: brief.dismissed.filter((k) => k !== kind) });
}
export function editQuestion(brief: Brief, id: string, text: string): Brief {
  return text.trim() ? touch(brief, { questionEdits: { ...brief.questionEdits, [id]: text.trim() } }) : brief;
}
export function hideQuestion(brief: Brief, id: string): Brief {
  return touch(brief, { hiddenQuestions: [...brief.hiddenQuestions, id] });
}
export function setTitle(brief: Brief, title: string): Brief {
  return title.trim() ? touch(brief, { title: title.trim() }) : brief;
}
export function setNotes(brief: Brief, notes: string): Brief {
  return touch(brief, { notes });
}
