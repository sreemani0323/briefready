import type { Brief } from "@/engine/types";
import { editQuestion, hideQuestion } from "@/engine/brief";
import { questionsText } from "@/engine/format";
import { MAX_QUESTIONS, questions } from "@/engine/questions";
import { CopyButton } from "./CopyButton";
import { EditableText } from "./EditableText";

export function Questions({ brief, onChange, share }: { brief: Brief; onChange: (b: Brief) => void; /** Ways to send the questions. */ share?: React.ReactNode }) {
  const all = questions(brief);
  const ask = all.slice(0, MAX_QUESTIONS);
  const later = all.length - ask.length;
  return (
    <section className="ask" aria-labelledby="ask-title">
      <div className="section-head">
        <h1 id="ask-title">Questions for the client</h1>
        {ask.length > 0 && <CopyButton text={questionsText(brief)} label="Copy questions" className="strong" />}
      </div>
      {ask.length === 0 ? (
        <p>Nothing left to ask.</p>
      ) : (
        <>
          <p className="quiet">Most important first. Edit any question before you send them.</p>
          <ol>
            {ask.map((q) => (
              <li key={q.id}>
                <EditableText value={q.text} label="Question" onSave={(t) => onChange(editQuestion(brief, q.id, t))} />
                <button type="button" onClick={() => onChange(hideQuestion(brief, q.id))} aria-label={`Remove question: ${q.text}`}>
                  Remove
                </button>
              </li>
            ))}
          </ol>
          {later > 0 && <p className="quiet">{later === 1 ? "1 less urgent question" : `${later} less urgent questions`} will appear once these are answered.</p>}
          {share}
        </>
      )}
    </section>
  );
}
