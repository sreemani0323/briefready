"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BriefSync, type SyncState } from "@/lib/sync";
import { clearDraft } from "@/lib/store";
import { CopyButton } from "./CopyButton";
import { ReviewScreen } from "./ReviewScreen";

const LOADING: SyncState = { brief: null, status: "loading" };

export function SavedBrief() {
  const { key } = useParams<{ key: string }>();
  return <Opened key={key} briefKey={key} />;
}

function Opened({ briefKey }: { briefKey: string }) {
  const router = useRouter();
  const [sync] = useState(() => new BriefSync(briefKey));
  const { brief, status } = useSyncExternalStore(sync.subscribe, sync.getState, () => LOADING);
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

  // A brief that was just saved is no longer an unsaved draft.
  const id = brief?.id;
  useEffect(() => {
    if (id) clearDraft(id);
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
      saving={
        <>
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
            {status === "conflict" ? "Which version should stay?" : status !== "offline" && "Anyone with the link can read and change this brief."}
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
                <CopyButton text={`${window.location.origin}/b/${briefKey}`} label="Copy link" className="strong" />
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
