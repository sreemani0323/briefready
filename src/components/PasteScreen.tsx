"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { MAX_REQUEST_LENGTH } from "@/engine/brief";
import { readiness } from "@/engine/format";
import { EXAMPLES } from "@/lib/examples";
import { savedHere, watchSaved } from "@/lib/sync";
import { keepTyped, readTyped } from "@/lib/unsent";
import Link from "next/link";
import { Brand } from "./Brand";
import { Preview } from "./Preview";

export function PasteScreen({ ai, saving, onReview }: { ai: boolean; saving: boolean; onReview: (text: string, useAi: boolean) => void }) {
  // This screen is only drawn in the browser, so storage can be read at once.
  const [text, setTyped] = useState(() => readTyped("request", ""));
  const [useAi, setUseAi] = useState(ai);
  const [problem, setProblem] = useState("");
  const saved = useSyncExternalStore(watchSaved, savedHere, savedHere);
  const box = useRef<HTMLTextAreaElement>(null);

  function setText(next: string) {
    setTyped(next);
    keepTyped("request", next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) setProblem("Paste a message first.");
    else if (text.length > MAX_REQUEST_LENGTH)
      setProblem(`This message is too long. Keep it under ${MAX_REQUEST_LENGTH.toLocaleString("en")} characters.`);
    else {
      keepTyped("request", null);
      return onReview(text, useAi);
    }
    box.current?.focus();
  }

  return (
    <main className="paste">
      <Brand />
      <div className="paste-main">
      <h1>Paste your client&rsquo;s message</h1>
      <p className="lead">
        See what is confirmed, what is unclear and what is missing. Then copy a clear brief and the questions to send back.
      </p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="request">Chat or email from the client</label>
        <textarea
          id="request"
          ref={box}
          rows={8}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem("");
          }}
          aria-invalid={!!problem}
          aria-describedby={problem ? "request-problem" : "request-note"}
        />
        {problem && (
          <p id="request-problem" className="problem" role="alert">
            {problem}
          </p>
        )}
        {ai && (
          <div className="ai-choice">
            <label>
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} aria-describedby="ai-note" />
              Also check with AI
            </label>
            <p id="ai-note" className="quiet">
              This sends the message to Groq, an AI provider. Remove names, phone numbers and other personal details first, or untick
              this to use only the built-in rules.
            </p>
          </div>
        )}
        <button className="primary large">Review request</button>
      </form>
      <div className="examples">
        <span>Or try an example:</span>
        {EXAMPLES.map((e) => (
          <button
            key={e.name}
            type="button"
            onClick={() => {
              setText(e.text);
              setProblem("");
              box.current?.focus();
            }}
          >
            {e.name}
          </button>
        ))}
      </div>
      <p id="request-note" className="quiet">
        Your brief stays in this browser{saving && " unless you choose to save it"}.
      </p>
      </div>
      <Preview />
      {saved.length > 0 && (
        <section className="saved">
          <h2>Your saved briefs</h2>
          <ul>
            {saved.map(({ key, brief }) => (
              <li key={key}>
                <Link href={`/b/${key}`}>{brief.title}</Link>
                <span className="quiet">{readiness(brief)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
