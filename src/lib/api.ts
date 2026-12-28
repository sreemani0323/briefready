import { readBriefFrom } from "@/engine/validate";
import type { Brief } from "@/engine/types";
import { databaseReady } from "./db";

/** Shared by the routes that save and load briefs. */

const MAX_BODY = 400_000;

export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const refuse = (status: number, error: string) => reply({ error }, status);

/** Turns a database failure into a clear answer. Client text is never logged. */
export async function withDatabase(work: () => Promise<Response>): Promise<Response> {
  if (!databaseReady()) return refuse(503, "off");
  try {
    return await work();
  } catch (error) {
    console.error("Database failed:", (error as { code?: string })?.code ?? (error instanceof Error ? error.name : "unknown error"));
    return refuse(503, "failed");
  }
}

export async function briefIn(request: Request): Promise<{ brief: Brief; revision: unknown } | null> {
  const body = await request.text();
  if (body.length > MAX_BODY) return null;
  try {
    const { brief, revision } = JSON.parse(body) ?? {};
    const checked = readBriefFrom(brief);
    return checked && { brief: checked, revision };
  } catch {
    return null;
  }
}
