import { briefIn, refuse, reply, withDatabase } from "@/lib/api";
import { deleteBrief, isKey, readBrief, writeBrief } from "@/lib/db";

type Context = { params: Promise<{ key: string }> };

const withKey = async (context: Context, work: (key: string) => Promise<Response>) => {
  const { key } = await context.params;
  return isKey(key) ? withDatabase(() => work(key)) : refuse(404, "missing");
};

export function GET(_: Request, context: Context) {
  return withKey(context, async (key) => {
    const stored = await readBrief(key);
    return stored ? reply(stored) : refuse(404, "missing");
  });
}

export function PUT(request: Request, context: Context) {
  return withKey(context, async (key) => {
    const sent = await briefIn(request);
    if (!sent || !Number.isInteger(sent.revision)) return refuse(400, "bad-request");
    const result = await writeBrief(key, sent.brief, sent.revision as number);
    if (result === "missing") return refuse(404, "missing");
    if (result === "conflict") return refuse(409, "conflict");
    return reply({ revision: result });
  });
}

export function DELETE(_: Request, context: Context) {
  return withKey(context, async (key) => {
    await deleteBrief(key);
    return new Response(null, { status: 204 });
  });
}
