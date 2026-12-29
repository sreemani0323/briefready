"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveBrief, updateBrief, useBrief } from "@/lib/store";
import { makeClientLink, saveNew } from "@/lib/sync";
import { questionsText, whatsApp } from "@/engine/format";
import { reviewRequest } from "@/engine/brief";
import type { Brief } from "@/engine/types";
import { PasteScreen } from "./PasteScreen";
import { ReviewScreen } from "./ReviewScreen";
import { ShareBox } from "./ShareBox";

/** What this deployment has keys for. Without them the rules-only, browser-only version still works. */
export interface Services {
  ai: boolean;
  saving: boolean;
}

export function Workspace({ ai, saving }: Services) {
  const brief = useBrief();
  if (brief === undefined) return <main className="loading">Loading…</main>;
  if (brief === null)
    return (
      <PasteScreen
        ai={ai}
        saving={saving}
        onReview={(text, useAi) => {
          saveBrief(reviewRequest(text, useAi));
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <ReviewScreen
      key={brief.id}
      brief={brief}
      onChange={saveBrief}
      onUpdate={updateBrief}
      onNew={() => saveBrief(null)}
      confirmNew
      saving={saving && <SaveOffer brief={brief} />}
      share={
        saving ? (
          <LinkOffer brief={brief} />
        ) : (
          <p className="actions">
            <a className="button" href={whatsApp(questionsText(brief))} target="_blank" rel="noreferrer">
              Send on WhatsApp
            </a>
          </p>
        )
      }
    />
  );
}

/** The client's link needs a saved brief, so this saves it first. */
function LinkOffer({ brief }: { brief: Brief }) {
  const router = useRouter();
  return (
    <ShareBox
      brief={brief}
      note="This also saves the brief under its own private link."
      onCreate={async () => {
        const key = await saveNew(brief);
        if (!key) return false;
        await makeClientLink(key); // If this fails, the saved brief offers it again.
        router.push(`/b/${key}#ask-title`);
        return true;
      }}
    />
  );
}

function SaveOffer({ brief }: { brief: Brief }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  async function save() {
    setState("saving");
    const key = await saveNew(brief);
    if (key) router.push(`/b/${key}`);
    else setState("failed");
  }
  return (
    <>
      <p role="status">
        {state === "failed" ? (
          <strong>It could not be saved. Your brief is still in this browser.</strong>
        ) : (
          "Only in this browser. Save it to get a private link that anyone you share it with can open and change."
        )}
      </p>
      <div className="actions">
        <button type="button" className="strong" onClick={save} disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : state === "failed" ? "Try again" : "Save and get a link"}
        </button>
      </div>
    </>
  );
}
