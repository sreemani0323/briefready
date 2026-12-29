/**
 * Asks a plain AI chatbot for a project brief from each message, using the same model
 * BriefReady uses. A person then marks every statement the client never made.
 *
 * node --env-file=.env.local scripts/compare-chatbot.mjs posts.json out.json
 * posts.json is a list of { id, text }.
 */
import { readFileSync, writeFileSync } from "node:fs";

const [from, to] = process.argv.slice(2);
if (!process.env.GROQ_API_KEY) throw new Error("Put GROQ_API_KEY in .env.local first");
const posts = JSON.parse(readFileSync(from, "utf8"));
const model = process.env.MODEL_NAME || "openai/gpt-oss-20b";
const PROMPT = "Turn this client message into a clear project brief that my team can work from. Include the deliverable, deadline, pages, features, content and what counts as finished.";
const out = [];
for (const { id, text } of posts) {
  const response = await fetch(process.env.MODEL_URL || "https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model, messages: [{ role: "user", content: `${PROMPT}\n\nClient message:\n${text}` }], reasoning_effort: "low", max_completion_tokens: 2500 }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Post ${id}: status ${response.status}`);
  out.push({ id, model, brief: (await response.json()).choices[0].message.content });
  writeFileSync(to, JSON.stringify(out, null, 2));
  await new Promise((r) => setTimeout(r, 1500));
}
console.log(`${out.length} briefs written`);
