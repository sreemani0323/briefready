import { createHash } from "node:crypto";
import { MAX_REQUEST_LENGTH } from "@/engine/brief";
import type { Hint } from "@/engine/suggest";
import { allowed } from "@/lib/limit";
import { askModel, modelReady } from "@/lib/model";

export const maxDuration = 30;

/** Recent answers, so the same message does not use up another free request. Kept in memory only. */
const recent = new Map<string, Hint[]>();
const HOUR = 60 * 60 * 1000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!modelReady()) return fail(503, "off");
  let text: unknown;
  try {
    text = (await request.json())?.text;
  } catch {
    return fail(400, "bad-request");
  }
  if (typeof text !== "string" || !text.trim() || text.length > MAX_REQUEST_LENGTH) return fail(400, "bad-request");

  const key = createHash("sha256").update(text).digest("hex");
  const known = recent.get(key);
  if (known) return Response.json({ hints: known });
  if (!allowed("suggest", request, 20, HOUR)) return fail(429, "busy");

  try {
    const hints = await askModel(text);
    recent.set(key, hints);
    if (recent.size > 200) recent.delete(recent.keys().next().value!);
    return Response.json({ hints });
  } catch (error) {
    // The message itself is never logged.
    console.error("Suggestions failed:", error instanceof Error ? error.message : "unknown error");
    return fail(502, "failed");
  }
}
