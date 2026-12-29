import type { Brief, Kind, Point } from "./types";
import { KINDS } from "./types";
import { KIND_LABEL, openKinds, missingKinds } from "./gaps";
import { MAX_QUESTIONS, questions } from "./questions";
import { PAGE_NAME } from "./lexicon";
import { sentenceCase } from "./text";

export const TBC = "To be confirmed";

export interface Section {
  kind: Kind;
  label: string;
  points: Point[];
  /** True when nothing confirmed settles a must-answer decision. */
  open: boolean;
  dismissed: boolean;
}

export function sections(brief: Brief): Section[] {
  const open = openKinds(brief);
  return KINDS.map((kind) => ({
    kind,
    label: KIND_LABEL[kind],
    points: brief.points.filter((p) => p.kind === kind),
    open: open.includes(kind),
    dismissed: brief.dismissed.includes(kind),
  })).filter((s) => s.points.length > 0 || s.open || s.dismissed);
}

export interface ChecklistItem {
  id: string;
  text: string;
}

/** Deliverables to tick off. Built from confirmed points only. */
export function checklist(brief: Brief): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const confirmed = (kind: Kind) => brief.points.filter((p) => p.kind === kind && p.status === "confirmed");
  for (const p of confirmed("deliverable")) items.push({ id: p.id, text: p.text });
  for (const p of confirmed("page")) {
    const names = p.text.match(new RegExp(`(?<![\\p{L}])${PAGE_NAME}(?![\\p{L}])`, "giu"));
    if (!names || /\d/.test(p.text)) items.push({ id: p.id, text: p.text });
    else {
      names.forEach((name, i) =>
        items.push({ id: `${p.id}:${i}`, text: `${sentenceCase(name.toLowerCase().replace(/ ?page$/, ""))} page` }),
      );
    }
  }
  for (const p of confirmed("feature")) items.push({ id: p.id, text: p.text });
  return items;
}

const said = (p: Point) => p.receipts.map((r) => `“${r.quote.replace(/\s+/g, " ")}”`).join(", ");

function line(p: Point): string {
  if (p.status === "added") return `- ${p.text} (added by us, not yet confirmed by the client)`;
  if (p.status === "unclear") return `- ${TBC}: the client said ${said(p)}`;
  return p.original ? `- ${p.text} (client: ${said(p)})` : `- ${p.text}`;
}

export function readiness(brief: Brief): string {
  const n = openKinds(brief).length;
  return n === 0 ? "Ready to start" : `${n} ${n === 1 ? "answer" : "answers"} left`;
}

export function questionsText(brief: Brief): string {
  return questions(brief)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => `${i + 1}. ${q.text}`)
    .join("\n");
}

/** The message that sends the client to their link. */
export function inviteText(brief: Brief, link: string): string {
  const n = Math.min(questions(brief).length, MAX_QUESTIONS);
  const about = brief.title === "Untitled brief" ? "your project" : `“${brief.title}”`;
  return `Hi! Before I start on ${about}, I have ${n} quick ${n === 1 ? "question" : "questions"}. You can answer here, no sign-in needed: ${link}`;
}
export const whatsApp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export function briefText(brief: Brief): string {
  const missing = missingKinds(brief);
  const out = [brief.title.toUpperCase(), `Status: ${readiness(brief)}${openKinds(brief).length ? " before work can start" : ""}`];
  for (const s of sections(brief)) {
    out.push("", s.label);
    if (s.dismissed && s.points.length === 0) out.push("- Not needed for this project");
    for (const p of s.points) out.push(line(p));
    if (missing.includes(s.kind)) out.push(`- ${TBC}`);
  }
  const items = checklist(brief);
  if (items.length) out.push("", "Deliverables checklist", ...items.map((i) => `[ ] ${i.text}`));
  if (brief.notes.trim()) out.push("", "Our notes", brief.notes.trim());
  const ask = questionsText(brief);
  if (ask) out.push("", "Questions for the client", ask);
  for (const m of brief.messages) out.push("", m.from === "request" ? "Original request" : m.question ? `Client reply to “${m.question}”` : "Client reply", m.text.trim());
  return out.join("\n");
}
