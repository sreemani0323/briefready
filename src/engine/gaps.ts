import type { Brief, Kind, Point } from "./types";

/** The gap check: a fixed checklist decides what is missing. No model is involved. */

export const KIND_LABEL: Record<Kind, string> = {
  deliverable: "Deliverable",
  page: "Pages",
  feature: "Features",
  exclusion: "Not included",
  content: "Content",
  deadline: "Deadline",
  constraint: "Constraints",
  style: "Style",
  done: "Done when",
};

export const GAP_LABEL: Partial<Record<Kind, string>> = {
  deliverable: "What is being made",
  page: "Which pages are needed",
  feature: "What it must do",
  content: "Who provides the text and other content",
  deadline: "When it is needed",
  done: "What counts as finished",
};

/** Must-answer decisions, in the order they block a quote or the start of work. */
const WEB: Kind[] = ["deliverable", "deadline", "page", "feature", "content", "done"];
const APP: Kind[] = ["deliverable", "deadline", "feature", "content", "done"];
const OTHER: Kind[] = ["deliverable", "deadline", "content", "done"];

type Work = Pick<Brief, "points" | "dismissed">;

export function requiredKinds(brief: Work): Kind[] {
  const what = brief.points
    .filter((p) => p.kind === "deliverable" && p.status !== "added")
    .map((p) => p.text)
    .join(" ");
  const web = /re-?design|revamp|rebuild|web|site|landing|store|shop|portal|platform|marketplace|page/i.test(what);
  const list = !what || web ? WEB : /\bapps?\b|dashboard/i.test(what) ? APP : OTHER;
  return list.filter((k) => !brief.dismissed.includes(k));
}

const settles = (p: Point, kind: Kind) =>
  p.status === "confirmed" &&
  ((p.kind === kind && !p.partial) ||
    // "A landing page" and "a one-page site" already say how many pages.
    (kind === "page" && p.kind === "deliverable" && /landing page|(?:one|single)[- ]page/i.test(p.text)));

/** Must-answer decisions that nothing confirmed settles. */
export function openKinds(brief: Work): Kind[] {
  return requiredKinds(brief).filter((k) => !brief.points.some((p) => settles(p, k)));
}

/** Open decisions the client said nothing about. These are the Missing points. */
export function missingKinds(brief: Work): Kind[] {
  return openKinds(brief).filter((k) => !brief.points.some((p) => p.kind === k && p.status === "unclear"));
}

export const isReady = (brief: Work) => openKinds(brief).length === 0;
