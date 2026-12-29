import type { Brief } from "@/engine/types";

/**
 * Keeps one saved brief in step with the server. Every change is stored in this
 * browser first and sent a moment later, so a lost connection never loses work.
 */
export type SyncStatus = "loading" | "saved" | "saving" | "offline" | "conflict" | "missing";
export interface SyncState {
  brief: Brief | null;
  status: SyncStatus;
  /** The key of the client's link, once there is one. */
  clientKey?: string;
  /** How many client answers arrived since the user last looked. */
  answered?: number;
}
interface Copy {
  brief: Brief;
  revision: number;
  /** True while the server does not have the latest change. */
  dirty: boolean;
}

const PREFIX = "briefready:b:";
const WAIT_MS = 700;
const path = (key: string) => `/api/briefs/${key}`;
const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function readCopy(key: string): Copy | null {
  try {
    const copy = JSON.parse(localStorage.getItem(PREFIX + key) ?? "null");
    return copy?.brief?.messages?.length && Number.isInteger(copy.revision) ? copy : null;
  } catch {
    return null;
  }
}
let listed: { key: string; brief: Brief }[] | undefined;
const watchers = new Set<() => void>();
/** Makes the next look at the list read it afresh. */
export function forgetList() {
  listed = undefined;
  watchers.forEach((w) => w());
}

function writeCopy(key: string, copy: Copy | null) {
  try {
    if (copy) localStorage.setItem(PREFIX + key, JSON.stringify(copy));
    else localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage can be blocked or full. The server still has the brief.
  }
  forgetList();
}

/** Saves a brief for the first time and returns its key, or null when it could not be saved. */
export async function saveNew(brief: Brief): Promise<string | null> {
  try {
    const response = await fetch("/api/briefs", send("POST", { brief }));
    if (!response.ok) return null;
    const { key, revision } = await response.json();
    writeCopy(key, { brief, revision, dirty: false });
    return key;
  } catch {
    return null;
  }
}

/** Makes the client's link for a saved brief, or returns the one it has. */
export async function makeClientLink(key: string): Promise<string | null> {
  try {
    const response = await fetch(`${path(key)}/link`, { method: "POST" });
    return response.ok ? (await response.json()).clientKey : null;
  } catch {
    return null;
  }
}

/** The saved briefs opened in this browser, newest first. */
export function savedHere(): { key: string; brief: Brief }[] {
  return (listed ??= readList());
}
export const watchSaved = (watcher: () => void) => {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
};
function readList(): { key: string; brief: Brief }[] {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .flatMap((k) => {
        const key = k.slice(PREFIX.length);
        const copy = readCopy(key);
        return copy ? [{ key, brief: copy.brief }] : [];
      })
      .sort((a, b) => (a.brief.updatedAt < b.brief.updatedAt ? 1 : -1));
  } catch {
    return [];
  }
}

export class BriefSync {
  private state: SyncState = { brief: null, status: "loading" };
  private revision = 0;
  private dirty = false;
  private sending = false;
  private opened = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  constructor(private readonly key: string) {}

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Makes the client's link, after sending any change so the client sees the latest questions. */
  createLink = async (): Promise<boolean> => {
    await this.push();
    if (this.dirty) return false;
    const clientKey = await makeClientLink(this.key);
    if (clientKey) this.set({ clientKey });
    return !!clientKey;
  };
  seen = () => this.set({ answered: undefined });
  /** Looks for new client answers. Quiet when there is nothing to do. */
  check = async () => {
    if (this.state.status !== "saved" || !this.state.clientKey) return;
    await this.fetchLatest();
  };

  private set(change: Partial<SyncState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((l) => l());
  }
  private keep() {
    if (this.state.brief) writeCopy(this.key, { brief: this.state.brief, revision: this.revision, dirty: this.dirty });
  }
  private forget() {
    clearTimeout(this.timer);
    writeCopy(this.key, null);
    this.dirty = false;
    this.set({ brief: null, status: "missing" });
  }

  open = async () => {
    // Next.js can hide a page and show it again. The brief may have changed meanwhile.
    if (this.opened) return this.fetchLatest();
    this.opened = true;
    const copy = readCopy(this.key);
    if (copy) {
      this.revision = copy.revision;
      this.dirty = copy.dirty;
      this.set({ brief: copy.brief });
    }
    await this.fetchLatest();
  };

  private async fetchLatest() {
    try {
      const response = await fetch(path(this.key), { cache: "no-store" });
      if (response.status === 404) return this.forget();
      if (!response.ok) throw new Error();
      const latest: { brief: Brief; revision: number; clientKey: string | null } = await response.json();
      if (latest.clientKey && latest.clientKey !== this.state.clientKey) this.set({ clientKey: latest.clientKey });
      if (!this.dirty) {
        // An older answer than the one already shown must not undo it.
        if (this.state.status === "saved" && latest.revision <= this.revision) return;
        this.revision = latest.revision;
        const had = new Set(this.state.brief?.messages.map((m) => m.id));
        const fresh = this.state.brief ? latest.brief.messages.filter((m) => m.question && !had.has(m.id)).length : 0;
        this.set({ brief: latest.brief, status: "saved", ...(fresh && { answered: (this.state.answered ?? 0) + fresh }) });
        this.keep();
      } else if (latest.revision === this.revision) await this.push();
      else this.set({ status: "conflict" });
    } catch {
      this.set({ status: "offline" });
    }
  }

  change = (next: Brief) => {
    this.dirty = true;
    const paused = this.state.status === "conflict";
    this.set({ brief: next, ...(!paused && { status: "saving" as const }) });
    this.keep();
    if (paused) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(this.push, WAIT_MS);
  };
  update = (change: (b: Brief) => Brief) => {
    const { brief } = this.state;
    if (!brief) return;
    const next = change(brief);
    if (next !== brief) this.change(next);
  };

  /** Sends the latest change now. */
  push = async () => {
    clearTimeout(this.timer);
    const { brief } = this.state;
    if (!brief || !this.dirty || this.sending) return;
    this.sending = true;
    this.set({ status: "saving" });
    try {
      const response = await fetch(path(this.key), send("PUT", { brief, revision: this.revision }));
      if (response.status === 404) return this.forget();
      if (response.status === 409) return this.set({ status: "conflict" });
      if (!response.ok) throw new Error();
      this.revision = (await response.json()).revision;
      this.dirty = this.state.brief !== brief;
      this.keep();
      if (!this.dirty) this.set({ status: "saved" });
    } catch {
      this.set({ status: "offline" });
    } finally {
      this.sending = false;
    }
    if (this.dirty && this.state.status === "saving") await this.push();
  };

  retry = () => {
    this.set({ status: this.dirty ? "saving" : "loading" });
    return this.fetchLatest();
  };
  /** Conflict: drop this browser's change and show the other one. */
  takeTheirs = () => {
    this.dirty = false;
    return this.fetchLatest();
  };
  /** Conflict: save this browser's version over the other one. */
  keepMine = async () => {
    try {
      const response = await fetch(path(this.key), { cache: "no-store" });
      if (response.status === 404) return this.forget();
      if (!response.ok) throw new Error();
      this.revision = (await response.json()).revision;
      this.set({ status: "saving" });
      await this.push();
    } catch {
      // Stay in conflict, so the choice is offered again.
    }
  };
  /** Deletes the brief from the server and from this browser. */
  remove = async (): Promise<boolean> => {
    clearTimeout(this.timer);
    try {
      const response = await fetch(path(this.key), { method: "DELETE" });
      if (!response.ok) return false;
      writeCopy(this.key, null);
      this.dirty = false;
      return true;
    } catch {
      return false;
    }
  };
}
