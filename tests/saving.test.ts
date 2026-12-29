import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as b from "@/engine/brief";
import type { Brief } from "@/engine/types";
import { readBriefFrom } from "@/engine/validate";
import { BriefSync, forgetList, saveNew, savedHere } from "@/lib/sync";
import { POST } from "@/app/api/briefs/route";
import { DELETE, GET, PUT } from "@/app/api/briefs/[key]/route";
import { POST as LINK } from "@/app/api/briefs/[key]/link/route";
import * as ask from "@/app/api/ask/[key]/route";

const TEXT = "We need a website for our bakery. Need it ASAP! We'll send the photos. Buyers reach us in one tap.";
const sample = () => b.addHints(b.reviewRequest(TEXT, true), [{ kind: "feature", quote: "reach us in one tap", clear: true }]);

describe("a brief from outside is checked again", () => {
  const tamper = (change: (x: Brief) => void) => {
    const brief = structuredClone(sample());
    change(brief);
    return readBriefFrom(brief);
  };
  it("accepts every state the app can produce", () => {
    let brief = sample();
    const site = brief.points[0].id;
    brief = b.editPoint(brief, site, "Website for our bakery with 12 pages");
    brief = b.recordAnswer(brief, { kind: "deadline", reply: "By 20 January please", quote: "20 January" }).brief;
    brief = b.addOwnPoint(b.dismissKind(brief, "page"), "done", "It loads fast");
    brief = b.editQuestion(b.hideQuestion(b.setNotes(brief, "note"), "gap:done"), "gap:feature", "What does it do?");
    const wire = JSON.parse(JSON.stringify(brief));
    expect(readBriefFrom(wire)).toEqual(wire);
    expect(b.restorePoint(readBriefFrom(wire)!, site).points[0].status).toBe("confirmed");
  });
  it.each<[string, (x: Brief) => void]>([
    ["a confirmed point without a receipt", (x) => void (x.points[0].receipts = [])],
    ["a forged quote", (x) => void (x.points[0].receipts[0].quote = "pay in gold")],
    ["a confirmed point that says more than its quote", (x) => void (x.points[0].text = "Website with 40 pages")],
    ["vague words marked confirmed", (x) => x.points.forEach((p) => (p.status = "confirmed"))],
    ["a forged original", (x) => void (x.points[0].original = { text: "Site with 9 pages", status: "confirmed" })],
    ["an unknown kind", (x) => void (x.points[0].kind = "price" as never)],
    ["no messages", (x) => void (x.messages = [])],
    ["oversized text", (x) => void (x.notes = "x".repeat(10_001))],
  ])("refuses %s", (_, change) => expect(tamper(change)).toBeNull());
  it("refuses things that are not briefs, and drops unknown fields", () => {
    for (const v of [null, 1, "x", [], {}]) expect(readBriefFrom(v)).toBeNull();
    expect(tamper((x) => void ((x as never as { admin: boolean }).admin = true))).not.toHaveProperty("admin");
  });
});

describe("saving", () => {
  let server: PGLiteSocketServer;
  let db: PGlite;
  let online = true;
  const stores = [new Map<string, string>(), new Map<string, string>()];
  const useBrowser = (n: number) => {
    const m = stores[n];
    const api = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
    vi.stubGlobal("localStorage", new Proxy(api, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }));
    forgetList(); // A new page starts with nothing in memory.
  };
  const call = (path: string, init: RequestInit = {}) => {
    const request = new Request(`http://x${path}`, init);
    const [, , area, key, part] = path.split("/");
    if (area === "ask") return ask[init.method as "POST" ?? "GET"](request, { params: Promise.resolve({ key }) });
    if (part === "link") return LINK(request, { params: Promise.resolve({ key }) });
    if (!key) return POST(request);
    const context = { params: Promise.resolve({ key }) };
    return { GET, PUT, DELETE }[init.method ?? "GET"]!(request, context);
  };

  beforeAll(async () => {
    db = await PGlite.create();
    server = new PGLiteSocketServer({ db, port: 54329, host: "127.0.0.1", maxConnections: 5 });
    await server.start();
    // The live database had this table before client links existed.
    await db.exec("create table briefs (key text primary key, revision integer not null default 1, data json not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now())");
    vi.stubEnv("DATABASE_URL", "postgres://postgres:postgres@127.0.0.1:54329/postgres");
    vi.spyOn(console, "error").mockImplementation(() => {});
  }, 30_000);
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await server.stop();
    await db.close();
  });
  beforeEach(() => {
    online = true;
    stores.forEach((s) => s.clear());
    useBrowser(0);
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (!online) throw new TypeError("offline");
      return call(path, init);
    });
  });
  const opened = async (key: string) => {
    const sync = new BriefSync(key);
    await sync.open();
    return sync;
  };

  it("saves, reopens elsewhere and lists it only where it was opened", async () => {
    const brief = sample();
    const key = (await saveNew(brief))!;
    expect(key).toMatch(/^[\w-]{24}$/);
    expect(savedHere().map((s) => s.key)).toEqual([key]);
    useBrowser(1);
    expect(savedHere()).toEqual([]);
    expect((await opened(key)).getState()).toEqual({ status: "saved", brief: JSON.parse(JSON.stringify(brief)) });
    expect(savedHere()).toHaveLength(1);
  });
  it("stores awkward text exactly", async () => {
    const odd = "Need a website 🧁 ‘quotes’ \u0000 '; drop table briefs; --\r\n\ttabs";
    const key = (await saveNew(b.reviewRequest(odd)))!;
    expect((await opened(key)).getState().brief!.messages[0].text).toBe(odd);
  });
  it("saves a change, and a change made while sending", async () => {
    const sync = await opened((await saveNew(sample()))!);
    sync.change(b.setNotes(sync.getState().brief!, "one"));
    const first = sync.push();
    sync.change(b.setNotes(sync.getState().brief!, "two"));
    await first;
    expect(sync.getState().status).toBe("saved");
    expect((await opened(savedHere()[0].key)).getState().brief!.notes).toBe("two");
  });
  it("keeps changes made offline and sends them after a reload", async () => {
    const key = (await saveNew(sample()))!;
    const sync = await opened(key);
    online = false;
    sync.change(b.setNotes(sync.getState().brief!, "offline"));
    await sync.push();
    expect(sync.getState().status).toBe("offline");
    online = true;
    expect((await opened(key)).getState()).toMatchObject({ status: "saved", brief: { notes: "offline" } });
    useBrowser(1);
    expect((await opened(key)).getState().brief!.notes).toBe("offline");
  });
  it.each(["mine", "theirs"])("never overwrites another person silently, then keeps %s", async (choice) => {
    const key = (await saveNew(sample()))!;
    const [me, other] = [await opened(key), await opened(key)];
    other.change(b.setNotes(other.getState().brief!, "theirs"));
    await other.push();
    me.change(b.setNotes(me.getState().brief!, "mine"));
    await me.push();
    expect(me.getState()).toMatchObject({ status: "conflict", brief: { notes: "mine" } });
    await (choice === "mine" ? me.keepMine() : me.takeTheirs());
    expect(me.getState()).toMatchObject({ status: "saved", brief: { notes: choice } });
    useBrowser(1);
    expect((await opened(key)).getState().brief!.notes).toBe(choice);
  });
  it("deletes for everyone", async () => {
    const key = (await saveNew(sample()))!;
    const other = await opened(key);
    expect(await (await opened(key)).remove()).toBe(true);
    expect((await db.query("select 1 from briefs where key = $1", [key])).rows).toEqual([]);
    other.change(b.setNotes(other.getState().brief!, "late"));
    await other.push();
    expect(other.getState()).toEqual({ status: "missing", brief: null });
    expect(savedHere()).toEqual([]);
  });
  const linked = async (brief = sample()) => {
    const key = (await saveNew(brief))!;
    const sync = await opened(key);
    expect(await sync.createLink()).toBe(true);
    const clientKey = sync.getState().clientKey!;
    const questions = async () => (await (await call(`/api/ask/${clientKey}`)).json()).questions as { id: string; text: string }[];
    const answer = async (replies: Record<string, string>) => {
      const list = (await questions()).filter((q) => q.id in replies);
      return call(`/api/ask/${clientKey}`, { method: "POST", body: JSON.stringify({ answers: list.map((q) => ({ id: q.id, question: q.text, text: replies[q.id] })) }) });
    };
    return { key, sync, clientKey, questions, answer };
  };
  it("shows the client the title and questions, and nothing else", async () => {
    const { key, clientKey, sync } = await linked(b.setNotes(sample(), "charge extra"));
    const text = await (await call(`/api/ask/${clientKey}`)).text();
    expect(Object.keys(JSON.parse(text))).toEqual(["title", "questions"]);
    expect(text).not.toContain("charge extra");
    expect(text).not.toContain(key);
    expect(clientKey).not.toBe(key);
    await sync.createLink();
    expect(sync.getState().clientKey).toBe(clientKey);
    // The client's key must not open the brief itself.
    expect((await call(`/api/briefs/${clientKey}`)).status).toBe(404);
  });
  it("adds the client's answers to the open brief", async () => {
    const { key, sync, answer, questions } = await linked();
    expect((await answer({ "gap:page": "Home, Menu and Contact" })).status).toBe(200);
    await sync.check();
    const { brief, answered } = sync.getState();
    expect(answered).toBe(1);
    const page = brief!.points.find((p) => p.kind === "page")!;
    expect(page).toMatchObject({ status: "confirmed", text: "Home, Menu and Contact" });
    expect(brief!.messages.at(-1)).toMatchObject({ from: "reply", text: "Home, Menu and Contact", question: "Which pages do you need?" });
    expect((await questions()).map((q) => q.id)).not.toContain("gap:page");
    sync.change(b.setNotes(brief!, "still saves"));
    await sync.push();
    expect(sync.getState().status).toBe("saved");
    expect((await opened(key)).getState().brief!.notes).toBe("still saves");
  });
  it("does not lose an answer when two versions clash", async () => {
    const { sync, answer } = await linked();
    sync.change(b.setNotes(sync.getState().brief!, "mine"));
    await answer({ "gap:page": "Home and Menu" });
    await sync.push();
    expect(sync.getState().status).toBe("conflict");
    await sync.keepMine();
    await sync.check();
    expect(sync.getState().brief).toMatchObject({ notes: "mine" });
    expect(sync.getState().brief!.points.filter((p) => p.kind === "page").map((p) => p.text)).toEqual(["Home and Menu"]);
  });
  it("adds an answer once when two people open the brief together", async () => {
    const { key, answer } = await linked();
    await answer({ "gap:page": "Home" });
    await Promise.all([opened(key), opened(key), opened(key)]);
    expect((await opened(key)).getState().brief!.points.filter((p) => p.kind === "page")).toHaveLength(1);
  });
  it("refuses bad answers and outdated questions, and stops with the brief", async () => {
    const { key, clientKey, sync, questions } = await linked();
    const post = (body: unknown) => call(`/api/ask/${clientKey}`, { method: "POST", body: JSON.stringify(body) });
    const [q] = await questions();
    for (const bad of [{}, { answers: [] }, { answers: [null] }, { answers: [{ id: q.id, question: q.text, text: " " }] }, { answers: [{ id: q.id, question: q.text, text: "x".repeat(2001) }] }])
      expect((await post(bad)).status).toBe(400);
    expect((await post({ answers: [{ id: q.id, question: "Something else?", text: "yes" }] })).status).toBe(409);
    expect((await call(`/api/ask/${key}`)).status).toBe(404);
    await sync.remove();
    expect((await call(`/api/ask/${clientKey}`)).status).toBe(404);
    expect((await db.query("select 1 from client_answers where brief_key = $1", [key])).rows).toEqual([]);
  });
  it("refuses a forged save and a wrong key", async () => {
    const forged = sample();
    forged.points[0].receipts = [];
    const post = (body: string) => call("/api/briefs", { method: "POST", body });
    expect((await post(JSON.stringify({ brief: forged }))).status).toBe(400);
    expect((await post("{")).status).toBe(400);
    expect((await post("x".repeat(400_001))).status).toBe(400);
    expect((await call("/api/briefs/short")).status).toBe(404);
    expect((await call(`/api/briefs/${"a".repeat(24)}`)).status).toBe(404);
  });
});
