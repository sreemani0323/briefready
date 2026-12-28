import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedBrief } from "@/components/SavedBrief";

export const metadata: Metadata = { title: "Saved brief | BriefReady", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<main className="loading">Loading…</main>}>
      <SavedBrief />
    </Suspense>
  );
}
