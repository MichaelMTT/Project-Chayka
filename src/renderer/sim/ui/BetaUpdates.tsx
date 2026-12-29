import { useEffect, useState } from "react";

type Status = {
  transfer?: { bytes: number; total: number; speed: number; seconds: number | null };
  installed: string;
  login: string;
  busy: boolean;
  message: string;
  tag: string | null;
};
declare global {
  interface Window {
    chaykaBeta?: { action(name: string): Promise<Status | null> };
  }
}
export function BetaUpdates() {
  const [status, set] = useState<Status | null>(null);
  const [error, report] = useState(false);
  const api = window.chaykaBeta;
  useEffect(() => {
    if (!api) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const next = await api!.action("status");
        if (!active) return;
        set(next);
        if (next?.busy) timer = window.setTimeout(poll, 700);
      } catch {
        if (active) report(true);
      }
    }
    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, status?.busy]);
  if (!api || !status) return null;
  const { transfer, busy, login, installed, tag, message } = status;
  async function run(name: string) {
    report(false);
    set((s) => s && { ...s, busy: true });
    try {
      set(await api!.action(name));
    } catch {
      report(true);
      set((s) => s && { ...s, busy: false });
    }
  }
  return (
    <section aria-label="Beta updates">
      <div className="fx-actions">
        <strong>Chayka {installed}</strong>
        {login ? (
          <>
            <span>@{login}</span>
            {tag && (
              <button className="primary" disabled={busy} onClick={() => run("update")}>
                Review {tag}
              </button>
            )}
            <button disabled={busy} onClick={() => run("check")}>
              Check for updates
            </button>
            <button disabled={busy} onClick={() => run("verify")}>
              Verify files
            </button>
            <button disabled={busy} onClick={() => run("disconnect")}>
              Disconnect
            </button>
          </>
        ) : (
          <button disabled={busy} onClick={() => run("connect")}>
            Connect GitHub for updates
          </button>
        )}
        <button disabled={busy} onClick={() => run("manual")}>
          Releases
        </button>
      </div>
      {transfer && transfer.total > 0 && (
        <div>
          <progress
            style={{ width: "100%" }}
            aria-label="Update download"
            value={transfer.bytes}
            max={transfer.total}
          />
          <small>
            {Math.floor((100 * transfer.bytes) / transfer.total)}% ·{" "}
            {(transfer.bytes / 1e6).toFixed(2)} / {(transfer.total / 1e6).toFixed(2)} MB ·{" "}
            {transfer.seconds === 0
              ? "Verifying files…"
              : transfer.seconds === null
                ? "Estimating time…"
                : `${transfer.speed < 1000000 ? Math.ceil(transfer.speed / 1000) + " KB" : (transfer.speed / 1e6).toFixed(1) + " MB"}/s · About ${transfer.seconds >= 60 ? Math.ceil(transfer.seconds / 60) + " min" : transfer.seconds + " s"} left`}
          </small>
        </div>
      )}
      <p role="status">
        {error
          ? "Update service unavailable. Try restarting Chayka."
          : message ||
            (busy
              ? "Waiting for GitHub…"
              : "Optional · Sign in through your browser to check for new betas at startup.")}
      </p>
    </section>
  );
}
