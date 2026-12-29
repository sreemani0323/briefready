# BriefReady

Paste a client's vague project request and get a clear, editable brief. BriefReady separates what the client **confirmed** from what is **unclear** or **missing**, and writes the questions to send back.

**Try it: https://briefready-iota-two.vercel.app** (no sign-in needed)

Built by Team Power Nova for the HackTheFuture Hackathon.

## The rule: "No receipt, no confirm"

A point can only be Confirmed when it is linked to the client's exact words, called a receipt. This is checked by code in [`src/engine/receipts.ts`](src/engine/receipts.ts), and it applies to every point, whoever created it.

- An edit that adds a number, a new detail or a changed meaning becomes "Added by you", and the question to the client stays open.
- Vague words such as "ASAP" can never be marked Confirmed.
- A client answer must be quoted from their reply. A vague or hedged answer stays Unclear.

## How it works

1. **Paste** a chat or email.
2. **Review** the points beside the original message, with each quote highlighted.
3. **Ask**: copy up to five questions, most important first.
4. **Answer**: add the client's reply and pick the words that settle a point.
5. **Copy** the brief and checklist, or print them or save them as a PDF. Open fields say "To be confirmed".
6. **Save**, if you want to, and get a private link. Later changes save by themselves.

## What the AI does, and does not do

The built-in rules review the message first. If the user leaves "Also check with AI" ticked, a small open model (gpt-oss-20b, hosted by Groq) then looks for points the rules missed.

- The model may only point at words in the message and say what they are about.
- Code drops any quote that is not in the message, and works out the status itself.
- Suggestions stay outside the brief until the user accepts them.
- If the model is off, slow or wrong, the rules-only review is already complete.

## The client's link

"Create client link" makes a page where the client answers the open questions without signing in.

- Each answer passes the same receipt check as the first message. "Soon" stays unclear, and the same link asks again.
- "Yes" confirms only what the client had already said. "Not sure" and "you decide" confirm nothing.
- Answers are stored on their own first, then added to the brief, so an edit at the same moment cannot lose them.

## Code map

| Path | Purpose |
|---|---|
| `src/engine/lexicon.ts` | Word lists: vague words, hedges, features, pages |
| `src/engine/text.ts` | Splits text into sentences and clauses, keeping positions |
| `src/engine/extract.ts` | Rules that turn a message into points |
| `src/engine/receipts.ts` | The receipt check |
| `src/engine/suggest.ts` | Checks what the AI model suggests |
| `src/engine/validate.ts` | Checks a brief again on the server before it is saved |
| `src/engine/gaps.ts` | The fixed checklist that decides what is missing |
| `src/engine/questions.ts` | Questions and their order |
| `src/engine/answers.ts` | Reads the answers a client sends from their own link |
| `src/engine/brief.ts` | Every change a user can make |
| `src/engine/format.ts` | The brief, checklist and copied text |
| `src/lib/model.ts` | The only code that calls the AI model |
| `src/lib/db.ts` | The only code that talks to the database |
| `src/lib/sync.ts` | Autosave, offline changes and edit conflicts |
| `src/app/api/` | The server routes |
| `src/components/` | The screens |
| `tests/` | Engine, AI and saving tests |
| `e2e/` | Browser tests of the whole workflow |

The engine has no dependency on React or the browser page, so it can be tested on its own.

## Run it

Needs Node.js 22 or newer.

```
npm install
npm run dev
```

AI suggestions and saving are optional and need keys. Copy `.env.example` to `.env.local` and fill it in. The database tables are created on first use.

To try saving without a database account, run `node e2e/server.mjs`. It uses a temporary database.

Checks: `npm test`, `npm run test:browser` (needs Microsoft Edge), `npm run typecheck`, `npm run lint`, `npm run build`.

## Privacy

- A brief stays in the browser unless the user chooses to save it.
- Text goes to Groq only when "Also check with AI" is ticked. The screen says so before anything is sent.
- A saved brief has a link that cannot be guessed. **Anyone with the link can read and change the brief**, because there are no accounts.
- The client's link is a different one. It shows the title and the open questions, and it can only add answers.
- "Delete brief" removes the brief, the client's link and their answers from the database.
- Client text is never written to our logs.

## Known limits

- On 9 public job posts the code had never seen, the rules alone got 74% of the checks right. See [the accuracy check](docs/accuracy.md).
- A plain chatbot understands more of a message, but it also fills in what the client never said. See [the comparison](docs/chatbot-comparison.md).
- The rules read English and work best for website and app requests.
- They match words and patterns, so unusual phrasing can be missed. The user should check every point.
- The AI check reads the first message, not later replies.
- Request limits are counted in each server's memory, so they are approximate.
- Two statements that disagree are not compared yet.

## Disclosures

- **AI assistance:** Claude (Anthropic) was used to write code, tests and documentation in this repository. ChatGPT and Perplexity were used during planning.
- **Libraries:** Next.js, React, TypeScript, node-postgres, @vercel/functions, ESLint, Vitest, Playwright and PGlite (tests only).
- **Services:** Vercel, Neon and Groq, on their free plans.
- **Fonts:** Barlow and Barlow Semi Condensed, from Google Fonts.
- **Starter code:** the project was created with `create-next-app`.
