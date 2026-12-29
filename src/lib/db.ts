import { attachDatabasePool } from "@vercel/functions";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { addClientAnswer, type ClientAnswer } from "@/engine/answers";
import type { Brief } from "@/engine/types";
import { MAX_MESSAGES } from "@/engine/validate";

/**
 * Saved briefs, in PostgreSQL (Neon in production).
 *
 * A brief is always read and written whole, so it is stored whole. One write is
 * all-or-nothing, and a point can never be saved without its receipt.
 */
export const databaseReady = () => !!process.env.DATABASE_URL;

let ready: Promise<Pool> | undefined;

function database(): Promise<Pool> {
  ready ??= connect().catch((error) => {
    ready = undefined; // Try again on the next request.
    throw error;
  });
  return ready;
}

async function connect(): Promise<Pool> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 });
  pool.on("error", () => {}); // An idle connection dropped. The pool opens a new one when needed.
  attachDatabasePool(pool);
  try {
    const found = await pool.query("select to_regclass('briefs') as name");
    if (!found.rows[0].name) {
      await pool.query(
        `create table if not exists briefs (
           key text primary key,
           revision integer not null default 1,
           data json not null,
           created_at timestamptz not null default now(),
           updated_at timestamptz not null default now()
         )`,
      );
    }
    // Client links came later, so a database made before them gets the tables now.
    const links = await pool.query("select to_regclass('client_answers') as name");
    if (!links.rows[0].name) {
      await pool.query(
        `create table if not exists client_links (
           brief_key text primary key references briefs(key) on delete cascade,
           key text not null unique
         )`,
      );
      await pool.query(
        `create table if not exists client_answers (
           seq bigserial primary key,
           brief_key text not null references briefs(key) on delete cascade,
           data json not null,
           created_at timestamptz not null default now()
         )`,
      );
      await pool.query("create index if not exists client_answers_brief on client_answers (brief_key)");
    }
    return pool;
  } catch (error) {
    await pool.end().catch(() => {});
    throw error;
  }
}

export interface Stored {
  brief: Brief;
  revision: number;
}

/** 144 random bits, so a link cannot be guessed. */
const newKey = () => randomBytes(18).toString("base64url");
export const isKey = (key: string) => /^[\w-]{24}$/.test(key);

export async function createBrief(brief: Brief): Promise<{ key: string; revision: number }> {
  const key = newKey();
  await (await database()).query("insert into briefs (key, data) values ($1, $2)", [key, JSON.stringify(brief)]);
  return { key, revision: 1 };
}

/** Reads a brief and first adds any client answers it does not have yet. */
export async function readBrief(key: string): Promise<(Stored & { clientKey: string | null }) | null> {
  const db = await database();
  for (let attempt = 0; ; attempt++) {
    const { rows } = await db.query(
      `select b.data, b.revision, l.key as client_key,
         (select json_agg(a.data order by a.seq) from client_answers a where a.brief_key = b.key) as answers
       from briefs b left join client_links l on l.brief_key = b.key where b.key = $1`,
      [key],
    );
    if (!rows[0]) return null;
    const { data, revision, client_key: clientKey, answers } = rows[0] as { data: Brief; revision: number; client_key: string | null; answers: ClientAnswer[] | null };
    const known = new Set(data.messages.map((m) => m.id));
    const fresh = (answers ?? []).filter((a) => !known.has(a.id)).slice(0, Math.max(0, MAX_MESSAGES - known.size));
    if (!fresh.length) return { brief: data, revision, clientKey };
    const brief = fresh.reduce(addClientAnswer, data);
    const saved = await writeBrief(key, brief, revision);
    if (typeof saved === "number") return { brief, revision: saved, clientKey };
    // Someone else saved in between. The answers are safe in their own table, so read again.
    if (attempt === 4) throw new Error("The brief kept changing");
  }
}

/** The client's own link. A brief has one, and it always asks what is still open. */
export async function clientLink(key: string): Promise<string | null> {
  const db = await database();
  await db.query("insert into client_links (brief_key, key) select key, $2 from briefs where key = $1 on conflict (brief_key) do nothing", [key, newKey()]);
  const { rows } = await db.query("select key from client_links where brief_key = $1", [key]);
  return rows[0]?.key ?? null;
}

export async function briefKeyFor(clientKey: string): Promise<string | null> {
  const { rows } = await (await database()).query("select brief_key from client_links where key = $1", [clientKey]);
  return rows[0]?.brief_key ?? null;
}

/** Stores answers by themselves first, so an edit made at the same moment cannot lose them. */
export async function addAnswers(key: string, answers: ClientAnswer[]): Promise<void> {
  const values = answers.map((_, i) => `($1, $${i + 2})`).join(", ");
  await (await database()).query(`insert into client_answers (brief_key, data) values ${values}`, [key, ...answers.map((a) => JSON.stringify(a))]);
}

/** Saves only over the revision the user was looking at, so two people cannot silently overwrite each other. */
export async function writeBrief(key: string, brief: Brief, revision: number): Promise<number | "conflict" | "missing"> {
  const db = await database();
  const { rows } = await db.query(
    "update briefs set data = $2, revision = revision + 1, updated_at = now() where key = $1 and revision = $3 returning revision",
    [key, JSON.stringify(brief), revision],
  );
  if (rows[0]) return rows[0].revision;
  const { rowCount } = await db.query("select 1 from briefs where key = $1", [key]);
  return rowCount ? "conflict" : "missing";
}

export async function deleteBrief(key: string): Promise<void> {
  await (await database()).query("delete from briefs where key = $1", [key]);
}
