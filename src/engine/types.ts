/** The kinds of decision a brief is made of, in the order the brief shows them. */
export const KINDS = [
  "deliverable",
  "page",
  "feature",
  "exclusion",
  "content",
  "deadline",
  "constraint",
  "style",
  "done",
] as const;
export type Kind = (typeof KINDS)[number];

/**
 * confirmed: the client said it, and a receipt proves it
 * unclear:   the client said something, but it does not settle the decision
 * added:     the user wrote it, so it is never presented as the client's words
 *
 * "Missing" is not stored. It is worked out from what is not confirmed (see gaps.ts).
 */
export type Status = "confirmed" | "unclear" | "added";

/** Why a point is unclear. It decides which question the client is asked. */
export type Reason = "vague" | "hedged" | "relative" | "mentioned" | "ambiguous";

export interface Message {
  id: string;
  from: "request" | "reply";
  text: string;
  /** The question the client was answering, when they used their own link. */
  question?: string;
}

/** The exact place in a client message that a point comes from. */
export interface Receipt {
  messageId: string;
  start: number;
  end: number;
  quote: string;
}

export interface Point {
  id: string;
  kind: Kind;
  text: string;
  status: Status;
  receipts: Receipt[];
  reason?: Reason;
  /** False when the point is true but does not settle its decision, e.g. "We'll send the photos". */
  partial?: boolean;
  /** What the point said before the user reworded it, so the change can be undone. */
  original?: { text: string; status: Status; reason?: Reason };
}

/** Something the language model noticed and the user has not accepted yet. It is not part of the brief. */
export interface Suggestion {
  id: string;
  kind: Kind;
  receipt: Receipt;
  /** Set when the words would not settle the decision. */
  reason?: Reason;
}

export interface Brief {
  id: string;
  title: string;
  messages: Message[];
  points: Point[];
  /** Decisions the user says do not apply to this project. */
  dismissed: Kind[];
  questionEdits: Record<string, string>;
  hiddenQuestions: string[];
  notes: string;
  /** Where the AI check stands. Absent when the user chose a rules-only review. */
  ai?: "pending" | "done" | "failed";
  suggestions?: Suggestion[];
  createdAt: string;
  updatedAt: string;
}
