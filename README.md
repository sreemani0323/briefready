# BriefReady

Paste a client's vague project request and get a clear, editable brief. BriefReady separates what the client **confirmed** from what is **unclear** or **missing**, and writes the questions to send back.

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
5. **Copy** the brief and checklist. Open fields say "To be confirmed".

## Code map

| Path | Purpose |
|---|---|
| `src/engine/lexicon.ts` | Word lists: vague words, hedges, features, pages |
| `src/engine/text.ts` | Splits text into sentences and clauses, keeping positions |
| `src/engine/extract.ts` | Rules that turn a message into points |
| `src/engine/receipts.ts` | The receipt check |
| `src/engine/gaps.ts` | The fixed checklist that decides what is missing |
| `src/engine/questions.ts` | Questions and their order |
| `src/engine/brief.ts` | Every change a user can make |
| `src/engine/format.ts` | The brief, checklist and copied text |
| `src/components/` | The screens |
| `tests/` | Engine tests |

The engine has no dependency on React or the browser page, so it can be tested on its own.

## Run it

Needs Node.js 22 or newer.

```
npm install
npm run dev
```

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Privacy

The review runs in the browser. The brief is saved only in that browser, and "New request" deletes it.

## Known limits

- The rules read English and work best for website and app requests.
- They match words and patterns, so unusual phrasing can be missed. The user should check every point.
- Two statements that disagree are not compared yet.

## Disclosures

- **AI assistance:** Claude (Anthropic) was used to write code, tests and documentation in this repository. ChatGPT and Perplexity were used during planning.
- **Libraries:** Next.js, React, TypeScript, ESLint, Vitest.
- **Fonts:** Barlow and Barlow Semi Condensed, from Google Fonts.
- **Starter code:** the project was created with `create-next-app`.
