import type { Brief, Message } from "@/engine/types";

/** The client's messages, unchanged, with every quoted phrase highlighted. */
export function Messages({ brief, active, onPick }: { brief: Brief; active: string | null; onPick: (id: string) => void }) {
  return (
    <aside aria-label="Client messages">
      <div className="messages">
      {brief.messages.map((m) => (
        <article key={m.id}>
          <h2>{m.from === "request" ? "Original request" : "Client reply"}</h2>
          {m.question && <p className="quiet">{m.question}</p>}
          <p className="message">{highlight(m, brief, active, onPick)}</p>
        </article>
      ))}
      </div>
    </aside>
  );
}

function highlight(message: Message, brief: Brief, active: string | null, onPick: (id: string) => void) {
  const marks = [
    ...brief.points.flatMap((p) => p.receipts.map((r) => ({ ...r, id: p.id, status: p.status as string }))),
    ...(brief.suggestions ?? []).map((s) => ({ ...s.receipt, id: s.id, status: "suggested" })),
  ].filter((m) => m.messageId === message.id);
  const cuts = [...new Set([0, message.text.length, ...marks.flatMap((m) => [m.start, m.end])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const text = message.text.slice(start, end);
    const here = marks.filter((m) => m.start <= start && m.end >= end);
    if (!here.length) return <span key={start}>{text}</span>;
    const top = here.find((m) => m.id === active) ?? here[0];
    return (
      <mark key={start} data-mark={here.map((m) => m.id).join(" ")} className={`${top.status}${top.id === active ? " active" : ""}`} onClick={() => onPick(top.id)}>
        {text}
      </mark>
    );
  });
}
