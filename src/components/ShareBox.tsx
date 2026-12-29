"use client";
import { useState } from "react";
import type { Brief } from "@/engine/types";
import { inviteText, whatsApp } from "@/engine/format";
import { CopyButton } from "./CopyButton";

/** Lets the client answer on their own page, so nobody has to copy replies by hand. */
export function ShareBox({ brief, link, note, onCreate }: { brief: Brief; link?: string; note?: string; onCreate: () => Promise<boolean> }) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  return (
    <div className="share">
      <h2>Let your client answer</h2>
      <p>They open a private link and type their answers, with no sign-in. They see the title and these questions, nothing else.</p>
      {link ? (
        <div className="actions">
          <a className="button" href={whatsApp(inviteText(brief, link))} target="_blank" rel="noreferrer">
            Send on WhatsApp
          </a>
          <CopyButton text={link} label="Copy client link" className="strong" />
          <a href={link} target="_blank" rel="noreferrer">
            See their page
          </a>
        </div>
      ) : (
        <>
          <div className="actions">
            <button
              type="button"
              className="primary"
              disabled={state === "working"}
              onClick={async () => {
                setState("working");
                // On success the link or a new page replaces this button.
                if (!(await onCreate())) setState("failed");
              }}
            >
              {state === "working" ? "Creating…" : "Create client link"}
            </button>
            {note && <span className="quiet">{note}</span>}
          </div>
          {state === "failed" && (
            <p className="problem" role="alert">
              The link could not be created. Check your connection and try again.
            </p>
          )}
        </>
      )}
    </div>
  );
}
