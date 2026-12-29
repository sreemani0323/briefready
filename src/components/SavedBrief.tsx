"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BriefSync, type SyncState } from "@/lib/sync";
import { scrollToVisible } from "@/lib/scroll";
import { clearDraft } from "@/lib/store";
import { CopyButton } from "./CopyButton";
import { ReviewScreen } from "./ReviewScreen";
import { ShareBox } from "./ShareBox";

const CHECK_MS = 15_000;
const LOADING: SyncState = { brief: null, status: "loading" };

export function SavedBrief() {
  const { key } = useParams<{ key: string }>();
  return <Opened key={key} briefKey={key} />;
}

function Opened({ briefKey }: { briefKey: string }) {
  const router = useRouter();
  const [sync] = useState(() => new BriefSync(briefKey));
  const { brief, status, clientKey, answered } = useSyncExternalStore(sync.subscribe, sync.getState, () => LOADING);
  const [deleting, setDeleting] = useState<"no" | "asking" | "failed">("no");

  useEffect(() => {
    sync.open();
    const online = () => sync.retry();
    const leaving = () => void sync.push();
    window.addEventListener("online", online);
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("pagehide", leaving);
      leaving();
    };
  }, [sync]);

  // Client answers can arrive while the brief is open.
  useEffect(() => {
    if (!clientKey) return;
    const look = () => {
      if (document.visibilityState === "visible") sync.check();
    };
    const timer = setInterval(look, CHECK_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [sync, clientKey]);

  // A brief that was just saved is no longer an unsaved draft.
  const id = brief?.id;
  useEffect(() => {
    if (!id) return;
    clearDraft(id);
    // Coming from "Create client link", which continues in the questions.
    if (window.location.hash === "#ask-title") scrollToVisible("#ask-title");
  }, [id]);

  if (!brief) {
    if (status === "loading") return <main className="loading">Loading…</main>;
    return (
      <main className="loading">
        <h1>{status === "missing" ? "This brief is not here" : "The brief could not be loaded"}</h1>
        <p>{status === "missing" ? "It was deleted, or the link is not complete." : "Check your connection and try again."}</p>
        <p className="actions">
          {status !== "missing" && (
            <button type="button" className="primary" onClick={sync.retry}>
              Try again
            </button>
          )}
          <Link href="/">Start a new request</Link>
        </p>
      </main>
    );
  }

  return (
    <ReviewScreen
      brief={brief}
      onChange={sync.change}
      onUpdate={sync.update}
      onNew={() => router.push("/")}
      share={<ShareBox brief={brief} link={clientKey && `${window.location.origin}/a/${clientKey}`} onCreate={sync.createLink} />}
      saving={
        <>
          {answered && (
            <p className="arrived" role="status">
              <strong>
                {answered === 1 ? "Your client answered 1 question." : `Your client answered ${answered} questions.`}
              </strong>{" "}
              The brief is updated with their words.{" "}
              <button type="button" onClick={sync.seen}>
                Close
              </button>
            </p>
          )}
          <p role="status">
            {status === "conflict" ? (
              <strong>Someone changed this brief in another window.</strong>
            ) : status === "offline" ? (
              <strong>Your last changes are only in this browser.</strong>
            ) : status === "saved" ? (
              "Saved."
            ) : (
              "Saving…"
            )}{" "}
            {status === "conflict" ? "Which version should stay?" : status !== "offline" && "Anyone with the team link can read and change this brief. Clients get their own link, under Questions."}
          </p>
          <div className="actions">
            {status === "conflict" ? (
              <>
                <button type="button" className="strong" onClick={sync.takeTheirs}>
                  Use the other version
                </button>
                <button type="button" onClick={sync.keepMine}>
                  Keep mine
                </button>
              </>
            ) : (
              <>
                {status === "offline" && (
                  <button type="button" className="strong" onClick={sync.retry}>
                    Try again
                  </button>
                )}
                <CopyButton text={`${window.location.origin}/b/${briefKey}`} label="Copy team link" className="strong" />
                {deleting === "no" ? (
                  <button type="button" onClick={() => setDeleting("asking")}>
                    Delete brief
                  </button>
                ) : (
                  <>
                    <span>{deleting === "failed" ? "It could not be deleted." : "Delete it for everyone? This cannot be undone."}</span>
                    <button
                      type="button"
                      className="strong"
                      onClick={async () => {
                        if (await sync.remove()) router.push("/");
                        else setDeleting("failed");
                      }}
                    >
                      {deleting === "failed" ? "Try again" : "Delete"}
                    </button>
                    <button type="button" onClick={() => setDeleting("no")}>
                      Keep it
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </>
      }
    />
  );
}
