import { useEffect, useState } from "react";
import { Crest } from "../components/Artwork";
import { useTablePages, WorkspaceDialog } from "../components/WorkspacePanels";
import { outcome } from "../models/feedback.mjs";
import type { Checkpoint, League, Player } from "../types";
import { GameSummary } from "./GameSummary";

type Game = League["overview"]["season"]["games"][number];

export function Results({
  openPlayer,
  d,
  previous,
  status,
  reload,
  busy,
}: {
  openPlayer: (p: Player) => void;
  d: League;
  previous?: League;
  status: string;
  reload: () => void;
  busy: boolean;
}) {
  const id = d.controlledTeam;
  const [all, set] = useState(false);
  const [backups, setBackups] = useState<string[]>([]);
  const [saveMessage, tellSave] = useState("");
  const [saving, setSaving] = useState(false);
  const [eligibility, eligible] = useState({ active: false, canApply: false });
  useEffect(() => {
    let active = true;
    const check = () =>
      window.ice
        .slot("availability", d.version)
        .then((r) => {
          if (active) eligible(r);
        })
        .catch(() => {
          if (active) eligible({ active: false, canApply: false });
        });
    check();
    window.addEventListener("blue-export", check);
    return () => {
      active = false;
      window.removeEventListener("blue-export", check);
    };
  }, [d.version, d.slot]);
  async function commitSlot(action: string, job?: string) {
    setSaving(true);
    tellSave(
      action === "list"
        ? "Checking backups…"
        : "Checking save and backup. Keep Blue Line open.",
    );
    try {
      const result = await window.ice.slot(action, d.version, job);
      if (!result) {
        tellSave("Canceled.");
        return;
      }
      if (action === "list") {
        setBackups(result);
        tellSave(
          result.length
            ? "Choose a backup to restore."
            : "No verified backups yet.",
        );
        return;
      }
      tellSave(
        "Verified " +
          d.slot +
          ". Backup " +
          result.backup +
          ". Restart the game and use Franchise → Load.",
      );
      setBackups([]);
      reload();
    } catch (e) {
      tellSave(String(e));
    } finally {
      setSaving(false);
    }
  }
  const [rows, history] = useState<Checkpoint[]>([]);
  const current = rows.find((r) => r.id === d.version);
  useEffect(() => {
    let active = true;
    window.ice.history().then((entries) => { if (active) history(entries); }).catch(() => {});
    return () => { active = false; };
  }, [d.version]);
  const games = d.overview.season.games;
  const same =
    previous &&
    (current
      ? current.parent === previous.version
      : previous.slot === d.slot) &&
    previous.controlledTeam === id &&
    previous.overview.year === d.overview.year &&
    String(previous.overview.simulationDate) <=
      String(d.overview.simulationDate);
  const key = (g: Game) => [g.day, ...g.teams].join("/");
  const pending = new Set(
    same
      ? previous.overview.season.games.filter((g) => !g.result).map(key)
      : [],
  );
  const played = games
    .filter((g) => g.result && (all || (id !== null && g.teams.includes(id))))
    .reverse();
  const fresh = played.filter((g) => pending.has(key(g)));
  const [selectedGame, selectGame] = useState<Game>();
  const resultPage = useTablePages(played, String(all));
  const latest = played[0];
  if (selectedGame?.result) {
    return <main className="work viewport-workspace">
      <div className="expanded-heading"><button onClick={() => selectGame(undefined)}>← Back to results</button><h1>Game summary</h1></div>
      <GameSummary d={d} game={selectedGame} open={openPlayer} />
    </main>;
  }
  const syncBanner = (
    <>
      <small>Save synchronization</small>
      <h1>Franchise results</h1>
      <section className="guide syncPanel" data-status={status}>
        <div className="flex justify-between items-center">
          <h2>
            {status === "synced"
              ? "Save matches this snapshot"
              : status === "changed"
                ? "A new save is available"
                : status === "unavailable"
                  ? "Save pair unavailable"
                  : "Checking save"}
          </h2>
          <button
            className="primary"
            disabled={busy || saving}
            onClick={reload}
          >
            Reload results
          </button>
        </div>
        <p>
          {d.isTestCopy
            ? "Archived progress is read-only. Open your active save to import newer results."
            : "Reload after saving in NHL 27 to compare results."}
        </p>
      </section>
      <div className="tools">
        <h2 className="mr-auto">
          {same ? fresh.length + " new results" : "Completed games"}
        </h2>
        <button onClick={() => set(!all)}>
          {all ? "My team" : "All NHL teams"}
        </button>
      </div>
    </>
  );
  const resultTable = (
      <section className="sheet scores viewport-sheet" ref={resultPage.sheet} aria-label="Game results">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Away</th>
              <th>Score</th>
              <th>Home</th>
              <th>Finish</th>
              <th>Stage</th>
            </tr>
          </thead>
          <tbody>
            {resultPage.rows.map((g) => (
              <tr
                key={key(g)}
                data-outcome={outcome(g, id)}
              >
                <td>
                  {g.day} {pending.has(key(g)) && <b>New</b>}
                </td>
                <td className={id === g.teams[1] ? "myClub" : ""}>
                  <Crest d={d} team={g.teams[1]} />{" "}
                  {d.teams[g.teams[1]]}
                </td>
                <td>
                  <button aria-label={`Box score · ${d.teams[g.teams[1]]} at ${d.teams[g.teams[0]]} · ${g.day}`} onClick={() => selectGame(g)}>
                    {({ win: "W ", loss: "L ", tie: "T ", pending: "" })[outcome(g, id)]}
                    {g.result!.away} – {g.result!.home}
                  </button>
                </td>
                <td className={id === g.teams[0] ? "myClub" : ""}>
                  <Crest d={d} team={g.teams[0]} />{" "}
                  {d.teams[g.teams[0]]}
                </td>
                <td>{g.result!.finish}</td>
                <td>{g.preseason ? "Preseason" : "Regular season"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!played.length && <p>No verified results in this selection.</p>}
      </section>
  );
  return (
    <main className="work viewport-workspace results-workspace">
      {syncBanner}
      <div className="tools secondaryTools">
      {eligibility.active && (
        <WorkspaceDialog label="Active save and backups"><section className="guide">
          <h2>Active save · {d.slot}</h2>
          <p>
            Close the game first. Applying the latest verified player export
            replaces only this slot and keeps a dated backup. Local plans and
            trial checkpoints are separate.
          </p>
          <div className="tools">
            <button
              disabled={
                busy ||
                saving ||
                status !== "synced" ||
                !eligibility.canApply
              }
              onClick={() => commitSlot("apply")}
            >
              Apply latest export
            </button>
            <button
              disabled={busy || saving}
              onClick={() => commitSlot("list")}
            >
              View backups
            </button>
            {backups.map((id) => (
              <button
                key={id}
                disabled={busy || saving}
                onClick={() => commitSlot("restore", id)}
              >
                Restore {id} UTC
              </button>
            ))}
          </div>
          <p role="status">
            {saveMessage ||
              (!eligibility.canApply &&
                "Export a reviewed player edit from this slot to enable Apply.")}
          </p>
        </section></WorkspaceDialog>
      )}
      </div>
      <div className="league-workspace-grid data-split">
        <div className="league-table">{resultTable}{resultPage.pager}</div>
        {latest?.result && <aside className="data-preview result-spotlight">
          <small>{latest.day} · Latest in view</small>
          <h2>Final score</h2>
          <div className="result-preview-teams">
            {[1, 0].map((side) => <div key={side}>
              <Crest d={d} team={latest.teams[side]} />
              <strong>{side ? latest.result!.away : latest.result!.home}</strong>
              <span>{d.teams[latest.teams[side]]}</span>
            </div>)}
          </div>
          <p>{latest.result.finish === "REG" ? "Regulation" : latest.result.finish === "OT" ? "Overtime" : "Shootout"}</p>
          <button className="primary" onClick={() => selectGame(latest)}>Game summary</button>
        </aside>}
      </div>
    </main>
  );
}
