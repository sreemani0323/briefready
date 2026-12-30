"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { keepTyped, readTyped } from "@/lib/unsent";
import { Brand } from "./Brand";

interface Ask {
  title: string;
  questions: { id: string; text: string }[];
}
type State = "loading" | "open" | "sending" | "missing" | "failed";

/** The client's side of a brief: the open questions and nothing else. */
export function ClientPage() {
  const { key } = useParams<{ key: string }>();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [state, setState] = useState<State>("loading");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState("");
  const url = `/api/ask/${key}`;

  const load = useCallback(async () => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.status === 404) return setState("missing");
      if (!response.ok) throw new Error();
      setAsk(await response.json());
      setAnswers(readTyped<Record<string, string>>(key, {}));
      setState("open");
    } catch {
      setState("failed");
    }
  }, [url, key]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state changes only after the request
    void load();
  }, [load]);

  function write(id: string, text: string) {
    const next = { ...answers, [id]: text };
    setAnswers(next);
    keepTyped(key, next);
  }

  async function send() {
    const written = ask!.questions.filter((q) => answers[q.id]?.trim());
    if (!written.length) return setProblem("Write at least one answer first.");
    setProblem("");
    setState("sending");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: written.map((q) => ({ id: q.id, question: q.text, text: answers[q.id] })) }),
      });
      if (response.status === 404) return setState("missing");
      if (response.status === 409) {
        setProblem("The questions changed while you were writing. Please check your answers and send again.");
        return await load();
      }
      if (!response.ok) throw new Error();
      setAsk(await response.json());
      setAnswers({});
      keepTyped(key, null);
      setSent(true);
      setState("open");
      window.scrollTo(0, 0);
    } catch {
      setProblem("Your answers were not sent. Check your connection and try again.");
      setState("open");
    }
  }

  if (state === "loading") return <main className="loading">Loading…</main>;
  if (state === "missing" || !ask)
    return (
      <main className="loading">
        <h1>{state === "missing" ? "These questions are not here" : "The questions could not be loaded"}</h1>
        <p>{state === "missing" ? "The link is not complete, or the project was deleted. Ask the person who sent it." : "Check your connection and try again."}</p>
        {state !== "missing" && (
          <p className="actions">
            <button type="button" className="primary" onClick={load}>
              Try again
            </button>
          </p>
        )}
      </main>
    );

  const more = ask.questions.length > 0;
  return (
    <main className="client">
      <Brand />
      <h1>{ask.title === "Untitled brief" ? "Questions about your project" : ask.title}</h1>
      {sent && (
        <p className="thanks" role="status">
          <strong>Thank you, your answers were sent.</strong> {more ? "These questions are still open, if you have a minute." : "Nothing else is needed. You can close this page."}
        </p>
      )}
      {!sent && <p>{more ? "A few questions before work starts. Answer the ones you can, in your own words." : "There are no open questions right now."}</p>}
      {more && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {ask.questions.map((q) => (
            <label key={q.id}>
              {q.text}
              <textarea rows={2} maxLength={2000} value={answers[q.id] ?? ""} onChange={(e) => write(q.id, e.target.value)} />
            </label>
          ))}
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <button className="primary large" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : "Send answers"}
          </button>
          <p className="quiet">Your answers go to the person who sent you this link.</p>
        </form>
      )}
    </main>
  );
}
