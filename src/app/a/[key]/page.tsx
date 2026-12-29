import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientPage } from "@/components/ClientPage";

export const metadata: Metadata = { title: "Questions about your project", description: "A few questions before work starts.", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<main className="loading">Loading…</main>}>
      <ClientPage />
    </Suspense>
  );
}
