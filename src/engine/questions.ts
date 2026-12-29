import type { Brief, Kind, Point } from "./types";
import { openKinds } from "./gaps";

export interface Question {
  /** "gap:<kind>" or the id of the unclear point it settles. */
  id: string;
  text: string;
  mustAnswer: boolean;
  kind: Kind;
  /** The unclear point it settles, if there is one. */
  pointId?: string;
}

export const MAX_QUESTIONS = 5;

const GAP_QUESTION: Partial<Record<Kind, string>> = {
  deliverable: "What exactly would you like made: a website, an app or something else?",
  deadline: "What date do you need this finished, and is anything driving that date?",
  page: "Which pages do you need?",
  feature: "What should people be able to do on it?",
  content: "Who will provide the text and other content, and when will it be ready?",
  done: "What must be working for you to call this finished?",
};

function askAbout(point: Point): string {
  const said = `“${point.receipts[0]?.quote ?? point.text}”`;
  switch (point.kind) {
    case "deliverable":
      return `You mentioned ${said}. Is that what you would like made?`;
    case "deadline":
      if (point.reason === "relative") return `You said ${said}. Which exact date is that?`;
      if (point.reason === "ambiguous") return `You wrote ${said}. Which day and month is that?`;
      if (point.reason === "mentioned") return `You mentioned ${said}. Is that the date you need this finished?`;
      return `You said ${said}. What date do you need this finished, and is anything driving that date?`;
    case "page":
      return `You said ${said}. How many pages do you need, and which ones?`;
    case "feature":
      if (point.reason === "vague") return `You said ${said}. What exactly should be included?`;
      if (point.reason === "mentioned") return `You mentioned ${said}. What should it do?`;
      return `You said ${said}. Do you want this in the first version?`;
    case "content":
      return `You said ${said}. Who will provide it, and when will it be ready?`;
    case "constraint":
      return point.reason === "vague"
        ? `You said ${said}. What budget range do you have in mind?`
        : `You said ${said}. Is that fixed, or can it change?`;
    case "style":
      return `You said ${said}. Can you share two or three examples whose style you like?`;
    default:
      return `You said ${said}. Can you explain what you mean?`;
  }
}

/** Every open question, most important first. The first MAX_QUESTIONS make up the Ask. */
export function questions(brief: Brief): Question[] {
  const unclear = brief.points.filter((p) => p.status === "unclear");
  const used = new Set<string>();
  const out: Question[] = [];
  for (const kind of openKinds(brief)) {
    const point = unclear.find((p) => p.kind === kind);
    if (point) used.add(point.id);
    out.push({
      id: point?.id ?? `gap:${kind}`,
      kind,
      ...(point && { pointId: point.id }),
      text: point ? askAbout(point) : GAP_QUESTION[kind]!,
      mustAnswer: true,
    });
  }
  const order: Kind[] = ["deliverable", "deadline", "page", "feature", "constraint", "content", "style", "exclusion", "done"];
  const rest = unclear.filter((p) => !used.has(p.id)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const point of rest) out.push({ id: point.id, kind: point.kind, pointId: point.id, text: askAbout(point), mustAnswer: false });
  return out
    .filter((q) => !brief.hiddenQuestions.includes(q.id))
    .map((q) => ({ ...q, text: brief.questionEdits[q.id] ?? q.text }));
}
