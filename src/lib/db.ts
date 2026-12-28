import { attachDatabasePool } from "@vercel/functions";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import type { Brief } from "@/engine/types";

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

export async function readBrief(key: string): Promise<Stored | null> {
  const { rows } = await (await database()).query("select data, revision from briefs where key = $1", [key]);
  return rows[0] ? { brief: rows[0].data, revision: rows[0].revision } : null;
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
