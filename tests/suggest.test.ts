import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as b from "@/engine/brief";
import { readHints, type Hint } from "@/engine/suggest";
import { briefText } from "@/engine/format";
import { openKinds } from "@/engine/gaps";
import type { Kind } from "@/engine/types";

const hint = (kind: Kind, quote: string, clear = true): Hint => ({ kind, quote, clear });
const suggest = (text: string, ...hints: Hint[]) => b.addHints(b.reviewRequest(text, true), hints);
const only = (text: string, h: Hint) => {
  const brief = suggest(text, h);
  expect(brief.suggestions).toHaveLength(1);
  return b.acceptSuggestion(brief, brief.suggestions![0].id);
};

const TEXT = "We sell cakes and need a website. Folks could pick a time slot themselves? Buyers reach us in one tap. We are not keen on stock photos.";

describe("suggestions face the receipt check", () => {
  it("drops a quote the client never wrote", () => {
    expect(suggest(TEXT, hint("feature", "take card payments"), hint("deadline", "by 5 March")).suggestions).toEqual([]);
  });
  it("drops what the rules already found", () => expect(suggest(TEXT, hint("deliverable", "a website")).suggestions).toEqual([]));
  it("drops a whole sentence wrapped round a known point", () =>
    expect(suggest("We need a website for our bakery.", hint("feature", "We need a website for our bakery")).suggestions).toEqual([]));
  it("drops part of a word and repeats", () => {
    expect(suggest(TEXT, hint("feature", "uyers must reach us")).suggestions).toEqual([]);
    expect(suggest(TEXT, hint("feature", "reach us in one tap"), hint("done", "reach us in one tap")).suggestions).toHaveLength(1);
  });
  it("changes nothing in the brief until accepted", () => {
    const plain = b.reviewRequest(TEXT);
    const brief = suggest(TEXT, hint("feature", "reach us in one tap"));
    expect(brief.points).toHaveLength(plain.points.length);
    expect(openKinds(brief)).toEqual(openKinds(plain));
    expect(briefText(brief)).not.toMatch(/^- .*one tap/m);
  });
  it("confirms a clear, genuine quote once accepted", () => {
    const point = only(TEXT, hint("feature", "reach us in one tap")).points.at(-1)!;
    expect(point).toMatchObject({ status: "confirmed", text: "Reach us in one tap" });
  });
  it("keeps the client's characters, not the model's", () => {
    const point = only("Buyers REACH  us in one tap", hint("feature", "reach us in one tap")).points.at(-1)!;
    expect(point.receipts[0].quote).toBe("REACH  us in one tap");
  });
});

describe("the model cannot talk its way to confirmed", () => {
  it.each<[string, string, Hint]>([
    ["a question", "Folks could pick a time slot themselves?", hint("feature", "pick a time slot themselves")],
    ["a maybe", "Maybe buyers reach us in one tap", hint("feature", "reach us in one tap")],
    ["a negated wish", "We are not keen on stock photos", hint("style", "stock photos")],
    ["an exclusion without its no", "We are not keen on stock photos", hint("exclusion", "stock photos")],
    ["a deadline with no date", "Finish it when the hall is painted", hint("deadline", "when the hall is painted")],
    ["an item in a list ruled out", "We don't want pop art, gradients or neon", hint("style", "neon")],
    ["a deliverable that names no thing", "I want batch timings online", hint("deliverable", "online")],
    ["the model's own doubt", "Buyers reach us in one tap", hint("feature", "reach us in one tap", false)],
  ])("%s stays unclear", (_, text, h) => {
    expect(only(text, h).points.at(-1)!.status).toBe("unclear");
  });
  it("does not let one refusal cast doubt on the rest", () =>
    expect(only("Buyers reach us in one tap, but no blog", hint("feature", "reach us in one tap")).points.at(-1)!.status).toBe("confirmed"));
  it("ignores a tampered receipt", () => {
    const brief = suggest(TEXT, hint("feature", "reach us in one tap"));
    brief.suggestions![0].receipt.quote = "pay in gold";
    const next = b.acceptSuggestion(brief, brief.suggestions![0].id);
    expect(next.points).toHaveLength(brief.points.length);
  });
});

it("reads only well-formed hints", () => {
  expect(readHints(null)).toEqual([]);
  expect(readHints({ points: "x" })).toEqual([]);
  expect(readHints({ points: [null, { kind: "price", quote: "a", clear: true }, { kind: "style", quote: 4, clear: true }, hint("style", "bold")] })).toEqual([hint("style", "bold")]);
});

describe("POST /api/suggest", () => {
  let POST: (r: Request) => Promise<Response>;
  const send = (body: unknown, ip = "1.1.1.1") =>
    POST(new Request("http://x/api/suggest", { method: "POST", headers: { "x-forwarded-for": ip }, body: typeof body === "string" ? body : JSON.stringify(body) }));
  const answer = (content: string, status = 200) => vi.fn(async () => Response.json({ choices: [{ message: { content } }] }, { status }));

  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    ({ POST } = await import("@/app/api/suggest/route"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns hints, and does not send the same message twice", async () => {
    const model = answer(JSON.stringify({ points: [hint("style", "bold")] }));
    vi.stubGlobal("fetch", model);
    for (let i = 0; i < 2; i++) expect(await (await send({ text: "bold" })).json()).toEqual({ hints: [hint("style", "bold")] });
    expect(model).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["an error status", answer("{}", 429)],
    ["broken JSON", answer("not json")],
    ["a network failure", vi.fn(async () => Promise.reject(new Error("down")))],
  ])("reports %s without leaking the message", async (_, model) => {
    vi.stubGlobal("fetch", model);
    expect((await send({ text: "secret plan" })).status).toBe(502);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret plan");
  });
  it("refuses empty, oversized and malformed input", async () => {
    for (const body of [{ text: "" }, { text: "x".repeat(8001) }, { text: 5 }, "{", "null"]) expect((await send(body)).status).toBe(400);
  });
  it("limits one visitor without blocking another", async () => {
    vi.stubGlobal("fetch", answer('{"points":[]}'));
    for (let i = 0; i < 20; i++) expect((await send({ text: `m${i}` })).status).toBe(200);
    expect((await send({ text: "one more" })).status).toBe(429);
    expect((await send({ text: "one more" }, "2.2.2.2")).status).toBe(200);
  });
  it("is off without a key", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    expect((await send({ text: "hello" })).status).toBe(503);
  });
});
