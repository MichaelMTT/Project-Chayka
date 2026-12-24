import { useEffect, useState } from "react";
import { Crest } from "../components/Artwork";
import { useTablePages, WorkspaceDialog } from "../components/WorkspacePanels";
import { GamePeople, LineScore } from "../components/BoxScore";
import { Backdrop } from "../components/ClubWall";
import { Filters } from "../components/PlayerFilters";
import { useSort, type Column } from "../components/SortHeading";
import { boxOf, clubRates, RATES, showRate } from "../models/boxScore.mts";
import { outcome } from "../models/feedback.mjs";
import { clubResult, seasonThrough } from "../models/gameContext.mjs";
import { abbreviation, matchStyle, shortDay } from "../models/matchStyle";
import { nameParts } from "../models/nhlClubs.mjs";
import { useSpotlight } from "../state/spotlight";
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
  const [all, set] = useState(id === null);
  const [club, setClub] = useState<number | null>(null);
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
  const [stage, setStage] = useState(() => games.some((g) => g.result && !g.preseason) ? "Regular season" : "Preseason");
  const scope = all ? club : id;
  const played = games
    .filter((g) => g.result && (scope === null || g.teams.includes(scope)) && (stage === "Every stage" || g.preseason === (stage === "Preseason")))
    .reverse();
  const fresh = games.filter((g) => g.result && pending.has(key(g)) && (scope === null || g.teams.includes(scope)));
  const [selectedGame, selectGame] = useState<Game>();
  const side = (g: Game, team: number) => { const b = boxOf(g); return b && (g.teams[0] === team ? b.home : b.away); };
  // A club's own view reads as its log. The league view reads as a scoreboard.
  const columns: Column<Game>[] = scope !== null ? [
    { key: "day", label: "Date", value: (g) => g.day },
    { key: "opponent", text: true, label: "Opponent", value: (g) => d.teams[other(g, scope)] },
    { key: "result", label: "Result", title: "Sorts by goal difference", value: (g) => { const r = clubResult(g, scope); return r && r.scored - r.allowed; } },
    { key: "shots", label: "Shots", value: (g) => side(g, scope)?.shots },
    { key: "against", label: "Against", value: (g) => side(g, other(g, scope))?.shots },
    { key: "pp", label: "PP", title: "Power play goals and chances", value: (g) => side(g, scope)?.ppGoals },
    { key: "pk", label: "PP against", value: (g) => side(g, other(g, scope))?.ppGoals },
    { key: "fo", label: "FO%", value: (g) => share(side(g, scope)?.faceoffs, side(g, other(g, scope))?.faceoffs) },
    { key: "pim", label: "PIM", value: (g) => side(g, scope)?.pim },
  ] : [
    { key: "day", label: "Date", value: (g) => g.day },
    { key: "away", text: true, label: "Away", value: (g) => d.teams[g.teams[1]] },
    { key: "score", label: "Score", title: "Sorts by total goals", value: (g) => g.result!.home + g.result!.away },
    { key: "home", text: true, label: "Home", value: (g) => d.teams[g.teams[0]] },
    { key: "shots", label: "Shots", title: "Sorts by total shots", value: (g) => { const b = boxOf(g); return b && b.home.shots + b.away.shots; } },
    { key: "pp", label: "PP goals", value: (g) => { const b = boxOf(g); return b && b.home.ppGoals + b.away.ppGoals; } },
    { key: "finish", label: "Finish", value: (g) => g.result!.finish },
  ];
  const { rows: sorted, sort, headings } = useSort(played, columns, { key: "day", dir: -1 });
  const resultPage = useTablePages(sorted, JSON.stringify([all, club, stage, sort]));
  const { current: lit, row } = useSpotlight(resultPage.rows, selectGame);
  const latest = played[0];
  if (selectedGame?.result) {
    return <main className="work viewport-workspace">
      <div className="expanded-heading"><button onClick={() => selectGame(undefined)}>← Back to results</button><h1>Game summary</h1></div>
      <GameSummary d={d} game={selectedGame} open={openPlayer} />
    </main>;
  }
  const summary = scope !== null && latest ? { rates: clubRates(played, scope), season: seasonThrough(played, latest, scope) } : null;
  const clubs = d.overview.season.records.map((r) => r.team).sort((a, b) => d.teams[a].localeCompare(d.teams[b]));
  const ppText = (s: ReturnType<typeof side>) => (s ? `${s.ppGoals}/${s.ppChances}` : "—");
  const resultTable = (
      <section className="sheet viewport-sheet" ref={resultPage.sheet} aria-label="Game results">
        <table>
          <thead><tr>{headings}</tr></thead>
          <tbody>
            {resultPage.rows.map((g) => {
              const label = `Box score, ${d.teams[g.teams[1]]} at ${d.teams[g.teams[0]]}, ${shortDay(g.day)}`;
              const date = <td><button aria-label={label}>{shortDay(g.day)}{g.preseason && <small>Preseason</small>}{pending.has(key(g)) && <b className="new-mark">New</b>}</button></td>;
              if (scope !== null) {
                const r = clubResult(g, scope), us = side(g, scope), them = side(g, other(g, scope));
                return <tr key={key(g)} {...row(g)}>{date}
                  <td><span className="club-cell"><Crest d={d} team={other(g, scope)} />{g.teams[0] === scope ? "vs" : "at"} {d.teams[other(g, scope)]}</span></td>
                  <td><span className="result-mark" data-outcome={r?.outcome}><b>{r?.outcome === "W" ? "W" : "L"}</b>{r?.scored}–{r?.allowed}{g.result!.finish === "REG" ? "" : " " + g.result!.finish}</span></td>
                  <td>{us?.shots ?? "—"}</td><td>{them?.shots ?? "—"}</td><td>{ppText(us)}</td><td>{ppText(them)}</td>
                  <td>{us && them ? (share(us.faceoffs, them.faceoffs)! * 100).toFixed(0) + "%" : "—"}</td><td>{us?.pim ?? "—"}</td></tr>;
              }
              const b = boxOf(g), { away, home, finish } = g.result!;
              return <tr key={key(g)} {...row(g)} data-own={id !== null && g.teams.includes(id) || undefined}>{date}
                <td><span className="club-cell" data-lost={away < home}><Crest d={d} team={g.teams[1]} />{d.teams[g.teams[1]]}</span></td>
                <td><b className="score-cell">{away}–{home}</b></td>
                <td><span className="club-cell" data-lost={home < away}><Crest d={d} team={g.teams[0]} />{d.teams[g.teams[0]]}</span></td>
                <td>{b ? `${b.away.shots}–${b.home.shots}` : "—"}</td><td>{b ? `${b.away.ppGoals}–${b.home.ppGoals}` : "—"}</td>
                <td>{({ REG: "Regulation", OT: "Overtime", SO: "Shootout" } as Record<string, string>)[finish]}</td></tr>;
            })}
          </tbody>
        </table>
        {!played.length && <p>No finished games here yet. Play or simulate a game, save, then reload.</p>}
      </section>
  );
  return (
    <main className="work viewport-workspace results-page">
      <div className="page-head">
        <div><h1>Results</h1>{summary && <p><b>{summary.season.wins}–{summary.season.losses}–{summary.season.otl}</b>{2 * summary.season.wins + summary.season.otl} points{fresh.length > 0 && <span><b>{fresh.length}</b> new since the last reload</span>}</p>}</div>
        <div className="segmented" role="group" aria-label="Which games">
          {id !== null && <button aria-pressed={!all} onClick={() => set(false)}>{nameParts(d.teams[id]).nickname}</button>}
          <button aria-pressed={all} onClick={() => set(true)}>All NHL</button>
        </div>
      </div>
      <div className="tools">
        {all && <select aria-label="Club" value={club ?? ""} onChange={(e) => setClub(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Every club</option>{clubs.map((t) => <option key={t} value={t}>{d.teams[t]}</option>)}</select>}
        <Filters label="Stage" values={["Every stage", "Regular season", "Preseason"]} value={stage} set={setStage} />
        <span>{played.length} games</span>
      </div>
      {summary && <dl className="rate-strip">{RATES.map((r) => <div key={r.key}><dd>{showRate(r.key, summary.rates[r.key])}</dd><dt>{r.label}</dt></div>)}</dl>}
      {eligibility.active && (<div className="tools secondaryTools">
        <WorkspaceDialog label="Active save and backups"><section className="guide">
          <h2>{d.slot}</h2>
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
      </div>)}
      <div className="table-stage" data-club={scope !== null}>
        <div className="stage-table"><Backdrop d={d} team={scope} />{resultTable}{resultPage.pager}</div>
        {lit?.result && <aside className="spotlight game-spotlight" aria-label="Game card" style={matchStyle(d, lit)}>
          <div className="mini-score">
            {[1, 0].map((s) => <div key={s} data-lost={s ? lit.result!.away < lit.result!.home : lit.result!.home < lit.result!.away}>
              <Crest d={d} team={lit.teams[s]} /><span>{abbreviation(d, lit.teams[s])}</span><strong>{s ? lit.result!.away : lit.result!.home}</strong></div>)}
          </div>
          <p className="spot-place">{shortDay(lit.day)}, {lit.preseason ? "preseason" : "regular season"}<b>{({ REG: "Final", OT: "Overtime", SO: "Shootout" } as Record<string, string>)[lit.result.finish]}</b></p>
          <LineScore d={d} game={lit} />
          <GamePeople d={d} game={lit} open={openPlayer} />
          <div className="spot-actions"><button className="primary" onClick={() => selectGame(lit)}>Full box score</button></div>
        </aside>}
      </div>
    </main>
  );
}
const other = (g: Game, team: number) => g.teams[g.teams[0] === team ? 1 : 0];
const share = (a: number | undefined, b: number | undefined) => (a == null || b == null || !(a + b) ? null : a / (a + b));
