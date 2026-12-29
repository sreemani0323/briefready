# BriefReady compared with a plain AI chatbot

Checked on 29 December 2026 on the 9 public job posts from the final set in [the accuracy check](accuracy.md).
The chatbot was `openai/gpt-oss-20b`, the same model BriefReady uses for its suggestions.

- **Simple prompt:** asks for a project brief covering six topics.
- **Careful prompt:** also says to use only what the client said, and to write "Not stated" or "Unclear" otherwise.

The exact prompts are in [`scripts/compare-chatbot.mjs`](../scripts/compare-chatbot.mjs).

## Result

| | Chatbot, simple prompt | Chatbot, careful prompt | BriefReady, rules only | BriefReady with AI, every suggestion accepted |
|---|---|---|---|---|
| Open topics filled in as if settled (lower is better) | 19 of 19 | 9 of 19 | **0 of 19** | 2 of 19 |
| Topics the client did settle that were found (higher is better) | **16 of 16** | **16 of 16** | 9 of 16 | 11 of 16 |

**What BriefReady does better:** it did not invent text. Its 2 filled topics quote the client's real words, but those words
do not fully settle the topic. Every confirmed point links to its quote, so a person can check it in seconds.

**What the chatbot does better:** it understands more. BriefReady missed some things the client did say, and the rules alone
marked "logo" as the job in one post that asked for product images.

## What the chatbot made up

Simple prompt, none of it in the client's message:

- A deadline or schedule for all 9 posts. One was "October 15, 2026", which had already passed.
- A budget of "$2,200" and "$200/month" for an automation.
- "Upfront 50 %" payment terms for a video editing job.
- "90 %+ code coverage" as a condition for finishing.

The careful prompt invented no deadlines. It mostly filled in what counts as finished, for example
"unit tests covering the new feature" and "All actions are logged".

## How it was counted

An open topic is one labelled unclear or missing: 9 deadlines, 8 "what counts as finished" and 2 "who supplies the content".
It counts as filled in when the brief gives an answer instead of saying it is not stated. The rule is strict: about three of the careful
prompt's 9 mostly repeat the client's own words.

## Limits

- Nine posts is a small sample, and one run each. Another run or a larger model may do better or worse.
- An AI assistant (Claude) wrote the labels and did the counting. A team member still needs to check them.
- The simple prompt asked for every topic by name, which invites a chatbot to fill gaps. That is why the careful prompt is here too.
- This compares written briefs. It does not measure how useful people find them.
