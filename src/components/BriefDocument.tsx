import type { Brief, Kind, Point } from "@/engine/types";
import { MAX_REQUEST_LENGTH, restoreKind, setNotes, setTitle } from "@/engine/brief";
import { briefText, checklist, sections, TBC } from "@/engine/format";
import { missingKinds } from "@/engine/gaps";
import { CopyButton } from "./CopyButton";
import { EditableText } from "./EditableText";

interface Props {
  brief: Brief;
  onChange: (b: Brief) => void;
  onReword: (p: Point, text: string) => void;
  onAnswer: (kind: Kind, pointId?: string) => void;
}

export function BriefDocument({ brief, onChange, onReword, onAnswer }: Props) {
  const missing = missingKinds(brief);
  const items = checklist(brief);
  const tbc = (kind: Kind, point?: Point) => (
    <p className="tbc" key={point?.id ?? "gap"}>
      <strong>{TBC}</strong>
      {point && <span>Client said “{point.receipts.at(-1)?.quote}”</span>}
      <button type="button" onClick={() => onAnswer(kind, point?.id)}>
        Add answer
      </button>
    </p>
  );
  return (
    <section className="document" aria-labelledby="brief-title">
      <div className="section-head">
        <h1 id="brief-title">Draft brief</h1>
        <div className="actions">
          <button type="button" className="strong" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <CopyButton text={briefText(brief)} label="Copy brief" className="primary" />
        </div>
      </div>
      <p className="quiet">Select any text to edit it.</p>
      <div className="sheet">
        <div className="sheet-main">
          <div className="sheet-title">
            <EditableText value={brief.title} label="Brief title" onSave={(t) => onChange(setTitle(brief, t))} />
          </div>
          <dl>
            {sections(brief).map((s) => (
              <div key={s.kind}>
                <dt>{s.label}</dt>
                <dd>
                  {s.points.map((p) =>
                    p.status === "unclear" ? (
                      tbc(s.kind, p)
                    ) : (
                      <div key={p.id} className="line">
                        <EditableText value={p.text} label={s.label} onSave={(t) => onReword(p, t)} />
                        {p.status === "added" && <span className="tag added">Added by you</span>}
                      </div>
                    ),
                  )}
                  {missing.includes(s.kind) && tbc(s.kind)}
                  {s.dismissed && s.points.length === 0 && (
                    <p className="tbc">
                      <span>Not needed for this project</span>
                      <button type="button" onClick={() => onChange(restoreKind(brief, s.kind))}>
                        Ask after all
                      </button>
                    </p>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <label className="notes">
            Your notes
            <textarea rows={3} placeholder=" " maxLength={MAX_REQUEST_LENGTH} value={brief.notes} onChange={(e) => onChange(setNotes(brief, e.target.value))} />
          </label>
        </div>
        <div className="checklist">
          <h2>Deliverables checklist</h2>
          {items.length ? (
            <ul>
              {items.map((i) => (
                <li key={i.id}>{i.text}</li>
              ))}
            </ul>
          ) : (
            <p className="quiet">Nothing is confirmed yet.</p>
          )}
          <p className="quiet">Lists confirmed items only.</p>
        </div>
      </div>
    </section>
  );
}
