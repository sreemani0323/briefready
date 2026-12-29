import type { Brief, Kind, Message, Point } from "./types";
import { recordAnswer } from "./brief";
import { whyNotConfirmed } from "./receipts";
import { HEDGE } from "./lexicon";

/**
 * Answers the client types on their own link. They pass the same receipt check as
 * everything else. An answer that settles nothing is kept as a message, and its
 * question stays open.
 */
export interface ClientAnswer {
  /** Becomes the id of the message, so the same answer is never added twice. */
  id: string;
  kind: Kind;
  /** The unclear point the question was about, if there was one. */
  pointId?: string;
  question: string;
  /** False when the user rewrote the question, so a bare "yes" could mean anything. */
  standard: boolean;
  reply: string;
}

const YES = /^(?:yes|yeah|yep|yup|ya|sure|ok(?:ay)?|correct|right|exactly|definitely|of course|absolutely)\b/i;
const MORE_YES = /^(?:[\s,.!]|please|thanks|thank you|definitely|that(?:['’]s| is) (?:right|correct|it)|i do|it is|we do|sure|(?:in )?the first version)*$/i;
const NO = /^(?:no|nope|nah|not now|not needed|not (?:in|for) the first version)(?:[\s,.!]|thanks|thank you|not needed|not now)*$/i;
const NOT_AN_ANSWER =
  /^(?:(?:i(?:['’]m| am)? |we(?:['’]re| are)? )?(?:not sure|don['’]?t know|do not know|dunno|no idea)|idk|(?:you|u) (?:can )?(?:decide|choose)|up to you|as you (?:like|wish)|anything|whatever|everything|all(?: of (?:it|them))?|none|nothing|n\/?a|later|tbd|will (?:tell|let) you(?: know)?)(?: yet| later| is fine| works?| ok(?:ay)?)?[\s.!]*$/i;

/** Questions of the form "You mentioned X. Is that right?", where "yes" is a full answer. */
const isYesNo = (p: Point) =>
  p.kind === "deliverable" || (p.kind === "deadline" && p.reason === "mentioned") || (p.kind === "feature" && p.reason !== "vague" && p.reason !== "mentioned");

export function addClientAnswer(brief: Brief, answer: ClientAnswer): Brief {
  if (brief.messages.some((m) => m.id === answer.id)) return brief;
  const reply = answer.reply.trim();
  const message: Message = { id: answer.id, from: "reply", text: reply, question: answer.question };
  const heard: Brief = { ...brief, messages: [...brief.messages, message], updatedAt: new Date().toISOString() };
  const point = brief.points.find((p) => p.id === answer.pointId && p.status === "unclear");

  if (point && answer.standard && isYesNo(point)) {
    const settled = settle(point, reply, message, heard.messages);
    if (settled) return { ...heard, points: heard.points.map((p) => (p === point ? settled : p)) };
  }
  if (NOT_AN_ANSWER.test(reply) || NO.test(reply) || (YES.test(reply) && MORE_YES.test(reply.replace(YES, "")))) return heard;

  // The point may be gone or settled by now. Then the answer is added beside it.
  const { brief: next } = recordAnswer(heard, { kind: answer.kind, pointId: point?.id, reply, messageId: message.id });
  const what = next.points.find((p) => p.kind === "deliverable" && p.status === "confirmed")?.text;
  return next.title === "Untitled brief" && what && what.length <= 80 ? { ...next, title: what } : next;
}

/** "Yes" confirms what the client said before. "No" to a feature leaves it out. */
function settle(point: Point, reply: string, message: Message, messages: Message[]): Point | null {
  const receipts = [...point.receipts, { messageId: message.id, start: 0, end: reply.length, quote: reply }];
  const base = { id: point.id, status: "confirmed" as const, receipts };
  // "Maybe online booking" is no longer a maybe.
  const firm = point.text.replace(HEDGE, "").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
  const text = firm ? firm[0].toUpperCase() + firm.slice(1) : point.text;
  let next: Point | null = null;
  if (YES.test(reply) && !HEDGE.test(reply)) {
    // The earlier words must be good enough on their own. "Yes" does not make "nice" clear.
    if (whyNotConfirmed(point, messages)) return null;
    const rest = reply.replace(YES, "");
    if (MORE_YES.test(rest)) next = { ...base, kind: point.kind, text };
    else if (point.kind !== "deadline") next = { ...base, kind: point.kind, text: `${text}: ${rest.replace(/^[\s,.!:-]+/, "").replace(/\s+/g, " ")}` };
  } else if (point.kind === "feature" && NO.test(reply)) next = { ...base, kind: "exclusion", text };
  return next && whyNotConfirmed(next, messages) === null ? next : null;
}
