"use client";
import { useSyncExternalStore } from "react";
import type { Brief } from "@/engine/types";

/** Keeps the open brief in this browser, so a refresh never loses work. */
const KEY = "briefready:open";
let current: Brief | null | undefined;
const listeners = new Set<() => void>();

function read(): Brief | null {
  if (current !== undefined) return current;
  current = null;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && Array.isArray(saved.points) && Array.isArray(saved.messages) && saved.messages.length) current = saved;
  } catch {
    // Storage can be blocked or damaged. Starting empty is safe.
  }
  return current ?? null;
}

export function saveBrief(brief: Brief | null) {
  current = brief;
  try {
    if (brief) localStorage.setItem(KEY, JSON.stringify(brief));
    else localStorage.removeItem(KEY);
  } catch {
    // The brief still works for this visit when it cannot be stored.
  }
  listeners.forEach((l) => l());
}

/** Closes the draft once it has been saved under its own link. */
export function clearDraft(id: string) {
  if (read()?.id === id) saveBrief(null);
}

/** Changes the brief as it is now, for work that finishes later. */
export function updateBrief(change: (b: Brief) => Brief) {
  const brief = read();
  if (brief) saveBrief(change(brief));
}

/** Another tab changed the open brief. Follow it, so an old tab cannot write over newer work. */
function follow(e: StorageEvent) {
  if (e.key !== KEY && e.key !== null) return;
  current = undefined;
  listeners.forEach((l) => l());
}

/** undefined while the page is loading, null when no brief is open. */
export function useBrief(): Brief | null | undefined {
  return useSyncExternalStore(
    (l) => {
      if (!listeners.size) window.addEventListener("storage", follow);
      listeners.add(l);
      return () => {
        listeners.delete(l);
        if (!listeners.size) window.removeEventListener("storage", follow);
      };
    },
    read,
    () => undefined,
  );
}
