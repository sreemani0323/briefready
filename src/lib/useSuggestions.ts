"use client";
import { useEffect } from "react";
import type { Brief } from "@/engine/types";
import { addHints, failHints } from "@/engine/brief";
import { readHints } from "@/engine/suggest";

const running = new Set<string>();

/**
 * Fetches suggestions while a brief is waiting for them. The rules-only review is already
 * on screen, so nothing here can block or break it. The answer is saved in the brief,
 * so a refresh does not ask again.
 */
export function useSuggestions(brief: Brief, update: (change: (b: Brief) => Brief) => void) {
  const { id, ai } = brief;
  const text = brief.messages[0].text;
  useEffect(() => {
    if (ai !== "pending" || running.has(id)) return;
    running.add(id);
    const settle = (change: (b: Brief) => Brief) => update((b) => (b.id === id && b.ai === "pending" ? change(b) : b));
    fetch("/api/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(25_000),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("No suggestions");
        const hints = readHints({ points: (await r.json()).hints });
        settle((b) => addHints(b, hints));
      })
      .catch(() => settle(failHints))
      .finally(() => running.delete(id));
  }, [id, ai, text, update]);
}
