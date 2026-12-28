"use client";
import { useEffect, useRef, useState } from "react";
import type { Brief, Kind, Point } from "@/engine/types";
import * as edit from "@/engine/brief";
import { GAP_LABEL, KIND_LABEL, isReady, missingKinds, openKinds } from "@/engine/gaps";
import { briefText, readiness } from "@/engine/format";
import { isOnlyVague, type Refusal } from "@/engine/receipts";
import { BriefDocument } from "./BriefDocument";
import { CopyButton } from "./CopyButton";
import { EditableText } from "./EditableText";
import { Messages } from "./Messages";
import { Questions } from "./Questions";

type OpenForm = { type: "answer"; kind: Kind; pointId?: string } | { type: "note"; kind: Kind } | null;

const REFUSAL: Record<Refusal, string> = {
  "no-receipt": "This has no client quote behind it, so it cannot be confirmed.",
  vague: "The client's words are too vague to confirm. Add their answer instead.",
  "beyond-quote": "This says more than the client did. Restore their words or add their answer.",
};

export function ReviewScreen({ brief, onChange }: { brief: Brief; onChange: (b: Brief | null) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const [form, setForm] = useState<OpenForm>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: Brief } | null>(null);
  const [confirmingNew, setConfirmingNew] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 9000);
    return () => clearTimeout(timer);
  }, [notice]);

  const by = (status: Point["status"]) => brief.points.filter((p) => p.status === status);
  const confirmed = by("confirmed");
  const unclear = by("unclear");
  const added = by("added");
  const missing = missingKinds(brief);
  const mustAnswer = openKinds(brief);
  const ready = isReady(brief);

  function change(next: Brief, message?: string, undoable = false) {
    onChange(next);
    setNotice(message ? { text: message, undo: undoable ? brief : undefined } : null);
  }

  function show(point: Point) {
    setActive(point.id);
    document.querySelector(`[data-mark~="${point.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function reword(point: Point, text: string) {
    const next = edit.editPoint(brief, point.id, text);
    const was = point.status;
    const is = next.points.find((p) => p.id === point.id)?.status;
    change(next, was !== "added" && is === "added" ? "That goes beyond the client's words, so it is now marked “Added by you”." : undefined);
  }

  function openAnswer(kind: Kind, pointId?: string) {
    setForm({ type: "answer", kind, pointId });
  }

  function saveAnswer(reply: string, quote: string): string | null {
    if (form?.type !== "answer") return null;
    const result = edit.recordAnswer(brief, { kind: form.kind, pointId: form.pointId, reply, quote });
    if (result.problem) return "Those words are not in the reply. Copy them exactly as the client wrote them.";
    change(result.brief, result.stillUnclear ? "Saved, but this is still unclear. The question has been updated." : "Confirmed with the client's words.");
    setForm(null);
    return null;
  }

  const answering = (kind: Kind, pointId?: string) =>
    form?.type === "answer" && form.kind === kind && form.pointId === pointId ? (
      <AnswerForm brief={brief} label={GAP_LABEL[kind] ?? KIND_LABEL[kind]} onSave={saveAnswer} onCancel={() => setForm(null)} />
    ) : null;

  const quote = (p: Point) =>
    p.receipts.map((r) => (
      <button key={`${r.messageId}:${r.start}`} type="button" className="quote" onClick={() => show(p)}>
        Client: “{r.quote}”
      </button>
    ));

  const remove = (p: Point) => (
    <button type="button" onClick={() => change(edit.removePoint(brief, p.id), "Point removed.", true)} aria-label={`Remove ${p.text}`}>
      Remove
    </button>
  );

  return (
    <>
      <header className="bar">
        <div className="bar-inner">
          <span className="brand">BriefReady</span>
          <span className={`state ${ready ? "is-ready" : ""}`} aria-live="polite">
            {readiness(brief)}
          </span>
          <nav aria-label="Sections">
            <a href="#review-title">Review</a>
            <a href="#ask-title">Questions</a>
            <a href="#brief-title">Brief</a>
          </nav>
          <div className="bar-actions">
            {confirmingNew ? (
              <>
                <span>Delete this brief?</span>
                <button type="button" onClick={() => onChange(null)}>
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmingNew(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmingNew(true)}>
                New request
              </button>
            )}
            <CopyButton text={briefText(brief)} label="Copy brief" className="on-dark" />
          </div>
        </div>
      </header>

      <main className="review">
        <Messages brief={brief} active={active} onPick={setActive} />

        <div className="work">
          <section aria-labelledby="review-title">
            <h1 id="review-title">Review</h1>

            {confirmed.length > 0 && (
              <Group status="confirmed" title="Confirmed" count={confirmed.length} hint="The client said it. Select a quote to see where.">
                {confirmed.map((p) => (
                  <Row key={p.id} kind={p.kind} active={active === p.id}>
                    <EditableText value={p.text} label={`${KIND_LABEL[p.kind]}, confirmed`} onSave={(t) => reword(p, t)} />
                    {quote(p)}
                    <div className="actions">
                      <button type="button" onClick={() => change(edit.markUnclear(brief, p.id))} aria-label={`Mark ${p.text} as unclear`}>
                        Mark unclear
                      </button>
                      {remove(p)}
                    </div>
                  </Row>
                ))}
              </Group>
            )}

            {unclear.length > 0 && (
              <Group status="unclear" title="Unclear" count={unclear.length} hint="The client mentioned it, but it could mean different things.">
                {unclear.map((p) => (
                  <Row key={p.id} kind={p.kind} active={active === p.id} must={mustAnswer.includes(p.kind)}>
                    {quote(p)}
                    {answering(p.kind, p.id) ?? (
                      <div className="actions">
                        <button type="button" className="strong" onClick={() => setForm({ type: "answer", kind: p.kind, pointId: p.id })}>
                          Add client&rsquo;s answer
                        </button>
                        {!p.receipts.every((r) => isOnlyVague(r.quote)) && (
                          <button
                            type="button"
                            onClick={() => {
                              const result = edit.confirmPoint(brief, p.id);
                              change(result.brief, result.refusal ? REFUSAL[result.refusal] : undefined);
                            }}
                          >
                            It&rsquo;s clear enough
                          </button>
                        )}
                        {remove(p)}
                      </div>
                    )}
                  </Row>
                ))}
              </Group>
            )}

            {missing.length > 0 && (
              <Group status="missing" title="Missing" count={missing.length} hint="The client never said. Ask before you start.">
                {missing.map((kind) => (
                  <Row key={kind} kind={kind} must>
                    <p className="gap">{GAP_LABEL[kind]}</p>
                    {answering(kind) ??
                      (form?.type === "note" && form.kind === kind ? (
                        <NoteForm
                          onSave={(t) => {
                            change(edit.addOwnPoint(brief, kind, t), "Added as your own detail. The question to the client stays open.");
                            setForm(null);
                          }}
                          onCancel={() => setForm(null)}
                        />
                      ) : (
                        <div className="actions">
                          <button type="button" className="strong" onClick={() => setForm({ type: "answer", kind })}>
                            Add client&rsquo;s answer
                          </button>
                          <button type="button" onClick={() => setForm({ type: "note", kind })}>
                            Add my own detail
                          </button>
                          <button type="button" onClick={() => change(edit.dismissKind(brief, kind), `${KIND_LABEL[kind]} marked as not needed.`, true)}>
                            Not needed
                          </button>
                        </div>
                      ))}
                  </Row>
                ))}
              </Group>
            )}

            {added.length > 0 && (
              <Group status="added" title="Added by you" count={added.length} hint="Your details. The brief never shows them as the client's words.">
                {added.map((p) => (
                  <Row key={p.id} kind={p.kind}>
                    <EditableText value={p.text} label={`${KIND_LABEL[p.kind]}, added by you`} onSave={(t) => reword(p, t)} />
                    <div className="actions">
                      {p.original && (
                        <button type="button" onClick={() => change(edit.restorePoint(brief, p.id))}>
                          Restore client&rsquo;s words
                        </button>
                      )}
                      {remove(p)}
                    </div>
                  </Row>
                ))}
              </Group>
            )}
          </section>

          <Questions brief={brief} onChange={(b) => change(b)} />
        </div>

        <BriefDocument brief={brief} onChange={(b) => change(b)} onReword={reword} onAnswer={openAnswer} />
      </main>

      <div className="notice" role="status">
        {notice && (
          <p>
            {notice.text}
            {notice.undo && (
              <button type="button" onClick={() => change(notice.undo!)}>
                Undo
              </button>
            )}
            <button type="button" onClick={() => setNotice(null)} aria-label="Close message">
              Close
            </button>
          </p>
        )}
      </div>
    </>
  );
}

function Group(props: { status: string; title: string; count: number; hint: string; children: React.ReactNode }) {
  return (
    <div className={`group ${props.status}`}>
      <h2>
        <span className="tag">{props.title}</span> <span className="count">{props.count}</span>
      </h2>
      <p className="quiet">{props.hint}</p>
      <ul>{props.children}</ul>
    </div>
  );
}

function Row({ kind, active, must, children }: { kind: Kind; active?: boolean; must?: boolean; children: React.ReactNode }) {
  return (
    <li className={active ? "row active" : "row"}>
      <div className="kind">
        {KIND_LABEL[kind]}
        {must && <small>Must answer</small>}
      </div>
      <div className="row-body">{children}</div>
    </li>
  );
}

function AnswerForm(props: {
  brief: Brief;
  label: string;
  onSave: (reply: string, quote: string) => string | null;
  onCancel: () => void;
}) {
  const last = props.brief.messages.filter((m) => m.from === "reply").at(-1);
  const [reply, setReply] = useState(last?.text ?? "");
  const [quote, setQuote] = useState("");
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  // The form can be opened from the brief, far below it.
  useEffect(() => {
    form.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <form
      ref={form}
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        setProblem(reply.trim() ? (props.onSave(reply, quote) ?? "") : "Paste the client's reply first.");
      }}
    >
      <label>
        Client&rsquo;s reply
        <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} autoFocus />
      </label>
      <label>
        Exact words that answer &ldquo;{props.label}&rdquo;
        <input value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="Leave empty to use the whole reply" />
      </label>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button className="primary">Save answer</button>
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NoteForm({ onSave, onCancel }: { onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSave(text);
      }}
    >
      <label>
        Your detail (marked &ldquo;Added by you&rdquo;)
        <input value={text} onChange={(e) => setText(e.target.value)} autoFocus required />
      </label>
      <div className="actions">
        <button className="primary">Add detail</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
