"use client";
import { saveBrief, useBrief } from "@/lib/store";
import { reviewRequest } from "@/engine/brief";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen } from "./ReviewScreen";

export function Workspace() {
  const brief = useBrief();
  if (brief === undefined) return <main className="loading">Loading…</main>;
  if (brief === null)
    return (
      <PasteScreen
        onReview={(text) => {
          saveBrief(reviewRequest(text));
          window.scrollTo(0, 0);
        }}
      />
    );
  return <ReviewScreen key={brief.id} brief={brief} onChange={saveBrief} />;
}
