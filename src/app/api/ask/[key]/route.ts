import type { ClientAnswer } from "@/engine/answers";
import { MAX_QUESTIONS, questions } from "@/engine/questions";
import type { Brief } from "@/engine/types";
import { MAX_MESSAGES } from "@/engine/validate";
import { refuse, reply, withDatabase } from "@/lib/api";
import { addAnswers, briefKeyFor, isKey, readBrief } from "@/lib/db";
import { allowed } from "@/lib/limit";

/**
 * What the client can reach with their link: the title and the open questions.
 * Points, notes and the brief's own key never leave the server through here.
 */
type Context = { params: Promise<{ key: string }> };
const HOUR = 60 * 60 * 1000;
const MAX_ANSWER = 2000;

const visible = (brief: Brief) => ({
  title: brief.title,
  questions: questions(brief)
    .slice(0, MAX_QUESTIONS)
    .map(({ id, text }) => ({ id, text })),
});

async function withBrief(context: Context, work: (key: string, brief: Brief) => Promise<Response>) {
  const { key } = await context.params;
  if (!isKey(key)) return refuse(404, "missing");
  return withDatabase(async () => {
    const briefKey = await briefKeyFor(key);
    const stored = briefKey && (await readBrief(briefKey));
    return stored ? work(briefKey, stored.brief) : refuse(404, "missing");
  });
}

export function GET(_: Request, context: Context) {
  return withBrief(context, async (_key, brief) => reply(visible(brief)));
}

function readAnswers(body: string): { id: string; question: string; text: string }[] | null {
  try {
    const { answers } = JSON.parse(body);
    if (!Array.isArray(answers) || !answers.length || answers.length > MAX_QUESTIONS) return null;
    const read = answers.map((a) => ({ id: a.id, question: a.question, text: typeof a.text === "string" ? a.text.replaceAll("\u0000", "").trim() : "" }));
    const ids = new Set(read.map((a) => a.id));
    return ids.size === read.length && read.every((a) => typeof a.id === "string" && typeof a.question === "string" && a.text && a.text.length <= MAX_ANSWER) ? read : null;
  } catch {
    return null;
  }
}

export function POST(request: Request, context: Context) {
  return withBrief(context, async (briefKey, brief) => {
    if (!allowed("answer", request, 30, HOUR)) return refuse(429, "busy");
    const body = await request.text();
    const sent = body.length <= 40_000 ? readAnswers(body) : null;
    if (!sent) return refuse(400, "bad-request");
    if (brief.messages.length + sent.length > MAX_MESSAGES) return refuse(429, "full");
    const open = questions(brief);
    const answers: ClientAnswer[] = [];
    for (const { id, question, text } of sent) {
      // An answer is only kept with the exact question the client was reading.
      const asked = open.find((q) => q.id === id && q.text === question);
      if (!asked) return refuse(409, "changed");
      answers.push({ id: crypto.randomUUID(), kind: asked.kind, pointId: asked.pointId, question, standard: !(id in brief.questionEdits), reply: text });
    }
    await addAnswers(briefKey, answers);
    const next = await readBrief(briefKey);
    return next ? reply(visible(next.brief)) : refuse(404, "missing");
  });
}
