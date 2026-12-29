import { describe, expect, it } from "vitest";
import { addClientAnswer } from "@/engine/answers";
import * as b from "@/engine/brief";
import { questions } from "@/engine/questions";
import type { Brief } from "@/engine/types";
import { readBriefFrom } from "@/engine/validate";
import { inviteText, whatsApp } from "@/engine/format";

let n = 0;
/** Answers the first open question of a kind, as the client would on their page. */
function answer(brief: Brief, kind: string, reply: string): Brief {
  const q = questions(brief).find((x) => x.kind === kind)!;
  const next = addClientAnswer(brief, { id: `m${n++}`, kind: q.kind, pointId: q.pointId, question: q.text, standard: !(q.id in brief.questionEdits), reply });
  // Whatever the client types, the brief must stay one the server accepts.
  expect(readBriefFrom(JSON.parse(JSON.stringify(next)))).not.toBeNull();
  return next;
}
const of = (brief: Brief, kind: string) => brief.points.filter((p) => p.kind === kind).map((p) => [p.status, p.text]);

describe("answers from the client's own page", () => {
  const site = b.reviewRequest("Need a website for my bakery ASAP. Maybe online booking.");
  it("confirms a clear answer with the client's words", () => {
    const next = answer(site, "deadline", "20 January 2027, for our opening");
    expect(of(next, "deadline")).toEqual([["confirmed", "20 January 2027, for our opening"]]);
    expect(next.messages.at(-1)!.question).toContain("ASAP");
  });
  it("asks again when the answer is still vague", () => {
    const next = answer(site, "deadline", "soon");
    expect(of(next, "deadline")[0][0]).toBe("unclear");
    expect(questions(next).some((q) => q.kind === "deadline" && q.text.includes("soon"))).toBe(true);
  });
  it.each(["not sure", "I don't know", "you decide", "Up to you", "ok", "yes", "No.", "everything", "later", "idk"])("does not confirm %j as pages", (reply) => {
    const next = answer(site, "page", reply);
    expect(of(next, "page")).toEqual([]);
    expect(next.messages.at(-1)!.text).toBe(reply);
    expect(questions(next).some((q) => q.kind === "page")).toBe(true);
  });
  it("reads yes and no to a feature", () => {
    expect(site.points.find((p) => p.kind === "feature")!.text).toBe("Maybe online booking");
    const text = "Online booking";
    for (const yes of ["Yes", "yes please!", "Yeah, sure"]) expect(of(answer(site, "feature", yes), "feature")).toEqual([["confirmed", text]]);
    expect(of(answer(site, "feature", "Yes, with UPI payment"), "feature")).toEqual([["confirmed", `${text}: with UPI payment`]]);
    const no = answer(site, "feature", "No thanks");
    expect(of(no, "feature")).toEqual([]);
    expect(of(no, "exclusion")).toEqual([["confirmed", text]]);
    expect(of(answer(site, "feature", "yes maybe later"), "feature")[0][0]).toBe("unclear");
  });
  it("does not guess what yes means when the user rewrote the question", () => {
    const point = site.points.find((p) => p.kind === "feature")!;
    const edited = b.editQuestion(site, point.id, "Do you already use a booking tool?");
    expect(of(answer(edited, "feature", "yes"), "feature")).toEqual([["unclear", point.text]]);
  });
  it("keeps an answer whose point is gone", () => {
    const q = questions(site).find((x) => x.kind === "deadline")!;
    const next = addClientAnswer(b.removePoint(site, q.pointId!), { id: "late", kind: q.kind, pointId: q.pointId, question: q.text, standard: true, reply: "20 January 2027" });
    expect(of(next, "deadline")).toEqual([["confirmed", "20 January 2027"]]);
    expect(addClientAnswer(next, { id: "late", kind: "deadline", question: "", standard: true, reply: "again" })).toBe(next);
  });
  it("names the brief once the client says what they want", () => {
    expect(answer(b.reviewRequest("Hi, can you help me?"), "deliverable", "A website for my salon").title).toBe("A website for my salon");
  });
  it("writes the WhatsApp message", () => {
    const text = inviteText(site, "https://x.test/a/k");
    expect(text).toContain("https://x.test/a/k");
    expect(whatsApp("a & b?")).toBe("https://wa.me/?text=a%20%26%20b%3F");
  });
});
