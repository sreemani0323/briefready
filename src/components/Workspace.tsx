"use client";
import { saveBrief, updateBrief, useBrief } from "@/lib/store";
import { reviewRequest } from "@/engine/brief";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen } from "./ReviewScreen";

export function Workspace({ ai }: { ai: boolean }) {
  const brief = useBrief();
  if (brief === undefined) return <main className="loading">Loading…</main>;
  if (brief === null)
    return (
      <PasteScreen
        ai={ai}
        onReview={(text, useAi) => {
          saveBrief(reviewRequest(text, useAi));
          window.scrollTo(0, 0);
        }}
      />
    );
  return <ReviewScreen key={brief.id} brief={brief} onChange={saveBrief} onUpdate={updateBrief} />;
}
