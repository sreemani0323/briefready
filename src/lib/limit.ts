/**
 * A request limit held in this server's memory. It stops one visitor from using up
 * the day's free model requests. It resets when the server restarts, which is
 * acceptable because Groq's own limit still applies.
 */
const hits = new Map<string, { count: number; until: number }>();

export function allowed(name: string, request: Request, max: number, windowMs: number, now = Date.now()): boolean {
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const key = `${name}:${visitor}`;
  const entry = hits.get(key);
  if (!entry || entry.until <= now) {
    hits.set(key, { count: 1, until: now + windowMs });
    return true;
  }
  return ++entry.count <= max;
}
