import { useEffect, useState } from "react";
import type { Card } from "../types";
import { SlotCrest } from "./Artwork";

export function SlotList({
  open,
  busy,
  active,
}: {
  open: (slot: string) => void;
  busy: boolean;
  active?: string;
}) {
  const [cards, set] = useState<Card[]>([]),
    [msg, tell] = useState(""),
    [query, filter] = useState(""),
    [sort, order] = useState("Recent"),
    [loading, wait] = useState(false);
  async function refresh(key?: string) {
    wait(true);
    tell(key ? "Checking " + key + "…" : "Reading save folder…");
    try {
      const result = await window.ice.slots(key);
      set(result);
      if (!key && !active) {
        const newest = result
          .filter((c) => c.modified > 0 && c.state === "Unverified")
          .sort((a, b) => b.modified - a.modified)[0];
        if (
          newest &&
          !result.some(
            (c) =>
              c.modified > newest.modified && c.state.startsWith("Verified"),
          )
        ) {
          tell("Reading the latest franchise…");
          set(await window.ice.slots(newest.slot));
        }
      }
      tell("");
    } catch (e) {
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const rescan = () => void refresh();
    rescan();
    window.addEventListener("blue-locations", rescan);
    return () => window.removeEventListener("blue-locations", rescan);
  }, []);
  const latest = cards
    .filter(
      (c) =>
        c.modified > 0 &&
        c.state !== "Incomplete or unsupported" &&
        c.state !== "Check slot metadata",
    )
    .sort((a, b) => b.modified - a.modified)[0];
  const rows = cards
    .filter((c) =>
      (c.slot + " " + (c.team ?? ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Recent"
        ? b.modified - a.modified
        : sort === "Team"
          ? (a.team ?? "~").localeCompare(b.team ?? "~")
          : a.slot.localeCompare(b.slot, undefined, { numeric: true }),
    );
  return (
    <section className="guide">
      <h2>Franchise saves</h2>
      {latest && !active && (
        <button
          className="primary resumeSlot"
          disabled={busy || loading}
          onClick={() => open(latest.slot)}
        >
          Open latest · {latest.team || latest.slot}{" "}
          {Number(latest.slot.slice(5)) >= 12 ? "(autosave)" : ""}
        </button>
      )}
      <div className="tools">
        <input
          aria-label="Filter franchises"
          placeholder="Team or slot"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          aria-label="Sort franchises"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Recent", "Team", "Slot"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button disabled={loading || busy} onClick={() => refresh()}>
          Refresh
        </button>
        <button
          onClick={() =>
            window.ice.slots("reveal").catch((e) => tell(String(e)))
          }
        >
          Show folder
        </button>
      </div>
      <p role="status">
        {msg ||
          (!cards.length
            ? "Choose a save folder in Settings."
            : "Inspect a save to show team details. Opening a save leaves the original untouched.")}
      </p>
      {rows.length === 0 && cards.length > 0 && !loading && (
        <p>No saves match your filter.</p>
      )}
      <div className="slotRows">
        {rows.map((c) => {
          const unsupported = c.state === "Incomplete or unsupported";
          const n = Number(c.slot.slice(5));
          return (
            <div
              className="saveRow"
              key={c.slot}
              aria-current={active === c.slot ? "true" : undefined}
            >
              <div className="slotIdentity">
                {c.art != null && <SlotCrest art={c.art} />}
                <div>
                  <strong>{c.team || c.slot}</strong>
                  <span>
                    {c.team && c.slot + " · "}
                    {c.year ? c.year + " · " : ""}
                    {n < 12 ? "Manual" : n <= 14 ? "Autosave" : "Unknown"}
                    {active === c.slot ? " · Current" : ""}
                  </span>
                </div>
              </div>
              <div>
                <strong>{c.date || c.state}</strong>
                <span>
                  {c.record
                    ? [
                        "Regular season " + c.record,
                        c.points != null ? c.points + " pts" : "",
                        c.games != null ? c.games + " GP" : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : c.date
                      ? c.state
                      : ""}
                </span>
              </div>
              <time>
                {c.modified
                  ? new Date(c.modified).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "—"}
              </time>
              <div className="slotActions">
                <button
                  disabled={busy || loading}
                  onClick={() => refresh(c.slot)}
                >
                  Inspect
                </button>
                <button
                  aria-label={"Open " + c.slot}
                  disabled={busy || loading || unsupported}
                  onClick={() => open(c.slot)}
                >
                  Open
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
