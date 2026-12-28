import { briefIn, refuse, reply, withDatabase } from "@/lib/api";
import { createBrief } from "@/lib/db";
import { allowed } from "@/lib/limit";

export function POST(request: Request) {
  return withDatabase(async () => {
    if (!allowed("create", request, 60, 60 * 60 * 1000)) return refuse(429, "busy");
    const sent = await briefIn(request);
    if (!sent) return refuse(400, "bad-request");
    return reply(await createBrief(sent.brief), 201);
  });
}
