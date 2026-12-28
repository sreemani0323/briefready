"use client";
import { useRef, useState } from "react";
import { MAX_REQUEST_LENGTH } from "@/engine/brief";
import { EXAMPLES } from "@/lib/examples";

export function PasteScreen({ onReview }: { onReview: (text: string) => void }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) setProblem("Paste a message first.");
    else if (text.length > MAX_REQUEST_LENGTH)
      setProblem(`This message is too long. Keep it under ${MAX_REQUEST_LENGTH.toLocaleString("en")} characters.`);
    else return onReview(text);
    box.current?.focus();
  }

  return (
    <main className="paste">
      <p className="brand">BriefReady</p>
      <h1>Paste your client&rsquo;s message</h1>
      <p className="lead">
        See what is confirmed, what is unclear and what is missing. Then copy a clear brief and the questions to send back.
      </p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="request">Chat or email from the client</label>
        <textarea
          id="request"
          ref={box}
          rows={9}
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
        The review runs in your browser, and your brief is saved only on this device.
      </p>
    </main>
  );
}
