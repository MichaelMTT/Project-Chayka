import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  ColumnDef,
} from "@tanstack/react-table";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./style.css";
import "./franchise.css";
import "./workspace-theme.css";
import "./blue-line-design.css";
import { Online, syncOnline } from "./Online";
import { Studio } from "./Studio";
import { TeamHubLink } from "./TeamHub";
import { CardSkills } from "./PlayerCard";
import { closeWorkspacePage, useTablePages } from "./WorkspacePanels";
import {
  Avatar,
  Crest,
  Shell,
  Results,
  Settings,
  SlotList,
} from "./Workspace";

import Overview from "./Overview";
import {
  Roster,
  Statistics,
  Contracts,
  Profile,
  StatSnapshot,
  matches,
  signed,
  type Bio,
  type Stat,
} from "./Hockey";
export type Player = {
  prospectYear: number | null;
  portraitId: number;
  portraitEnabled: boolean;
  bio: Bio;
  owner: number;
  playerId: number;
  injury: {
    kind: number;
    severity: number;
    start: string | null;
    back: string | null;
    days: number;
  } | null;
  offset: number;
  name: string;
  city: string;
  team: number;
  position: string;
  salary: number;
  term: number;
  statusCode: number;
  typeCode: number;
  stats: Stat[];
};
export type League = {
  isTestCopy?: boolean;
  version: string;
  activity:
    | {
        name: string;
        kind: string;
        source: number;
        destination: number;
        day: string;
      }[]
    | null;
  moves: { name: string; before: string; after: string; observed: string }[];
  baseline: string | null;
  observedChanges?: {
    playerId: number;
    name: string;
    oldTeam: number;
    newTeam: number;
    field: string;
    before: string;
    after: string;
  }[] | null;
  progression?: {
    compared: number;
    unmatched: number;
    deltas: { playerId: number; field: string; before: number; after: number }[];
  } | null;
  overview: {
    minimum: number | null;
    year: number | null;
    season: {
      records: {
        team: number;
        wins: number;
        losses: number;
        otl: number;
        points: number;
        gf: number;
        ga: number;
        rw: number;
        row: number;
      }[];
      games: {
        result: { home: number; away: number; finish: string } | null;
        day: string;
        teams: [number, number];
        preseason: boolean;
      }[];
      openingTeams: number[];
      regularStart: string | null;
    };
    simulationDate: string | null;
    affiliate: number | null;
    payroll: number | null;
    cap: number | null;
    floor: number | null;
    capEnabled: boolean | null;
  };
  slot: string;
  controlledTeam: number | null;
  artwork: Record<string, number>;
  teams: Record<string, string>;
  players: Player[];
  checksums: number;
  statsError: string | null;
};
declare global {
  interface Window {
    ice: {
      lineupReview: (version: string, raw: string) => Promise<{
        name: string;
        career: string;
        issues: Record<"NHL" | "AHL", string[]>;
      }>;
      edit: (action: string, payload: unknown) => Promise<unknown>;
      updates: (key: string) => Promise<{
        current: string;
        available?: string;
        info: string;
        notes?: string;
        ready?: boolean;
        percent: number;
      }>;
      slots: (key?: string) => Promise<import("./Workspace").Card[]>;
      slot: (action: string, version: string, job?: string) => Promise<any>;
      locations: (
        key?: string,
      ) => Promise<{ saves: string; game: string; faceoff: string }>;
      gallery: (id?: string) => Promise<unknown>;
      crest: (id: number) => Promise<string | null>;
      trial: (action: string, request?: unknown) => Promise<string>;
      photos: (
        action: string,
        offset?: number,
        upload?: { playerId: number; version: string; png: string },
      ) => Promise<string | null>;
      status: () => Promise<string>;
      history(): Promise<import("./Progress").Checkpoint[]>;
      open(refresh: boolean | string): Promise<League | undefined>;
      save(): Promise<string | undefined>;
    };
  }
}
const useStore = create<{
  league?: League;
  previous?: League;
  busy: boolean;
  message: string;
}>(() => ({ busy: false, message: "" }));
const money = (x: number) => "$" + x.toLocaleString("en-US");
async function run(action: "open" | "refresh" | "export", checkpoint?: string) {
  useStore.setState({ busy: true, message: "" });
  try {
    if (action === "export")
      useStore.setState({ message: (await window.ice.save()) || "" });
    else {
      const league = await window.ice.open(checkpoint ?? action === "refresh");
      if (league)
        useStore.setState((s) => ({
          league,
          previous:
            action === "refresh"
              ? league.version === s.league?.version
                ? s.previous
                : s.league
              : undefined,
        }));
    }
  } catch (e) {
    useStore.setState({ message: String(e) });
  } finally {
    useStore.setState({ busy: false });
  }
}
type View = { team?: number; player?: Player };
function Browser({
  data: d,
  view,
  open,
}: {
  data: League;
  view: View;
  open: (p: Player) => void;
}) {
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState(String(view.team ?? ""));
  const [position, setPosition] = useState("");
  const [hand, setHand] = useState("");
  const [picked, pick] = useState<Player | undefined>(view.player);
  const players = React.useMemo(
    () =>
      d.players.filter(
        (p) => (!team || String(p.team) === team) && (!position || p.position === position) &&
          (!hand || p.bio.hand === hand) && matches(p.name, query),
      ),
    [query, team, position, hand, d],
  );
  const columns = React.useMemo<ColumnDef<Player>[]>(
    () => [
      { accessorKey: "name", header: "Player" },
      { id: "club", accessorFn: (p) => d.teams[p.team], header: "Team" },
      { accessorKey: "position", header: "Pos" },
      { id: "overall", accessorFn: (p) => p.bio.overall, header: "OVR" },
      { accessorKey: "salary", header: "Annual salary" },
      { accessorKey: "term", header: "Years" },
    ],
    [d],
  );
  const t = useReactTable({
    data: players,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const leaguePage = useTablePages(t.getRowModel().rows, JSON.stringify([query, team, position, hand, t.getState().sorting]));
  const p =
    picked && leaguePage.rows.some((row) => row.original === picked)
      ? picked
      : leaguePage.rows[0]?.original;
  const seasonLine = p?.stats.find((line) => line.year === d.overview.year && line.team === p.team && line.game_type === 0)
    ?? p?.stats.find((line) => line.year === d.overview.year && line.team === p.team && line.game_type === 9);
  return (
    <main className="work viewport-workspace league-workspace">
      <small>
        {d.slot}　 /　 {d.checksums} DATA CHECKSUMS PASSED
      </small>
      <h1>League database</h1>
      <div className="tools">
        <input
          type="search"
          placeholder="Search players"
          aria-label="Search players"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Team"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
        >
          <option value="">All teams</option>
          {Object.entries(d.teams)
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        <select aria-label="Position" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="">All positions</option>
          {["LW", "C", "RW", "LD", "RD", "G"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Handedness" value={hand} onChange={(e) => setHand(e.target.value)}>
          <option value="">Any handedness</option><option>Left</option><option>Right</option>
        </select>
        <span>{players.length.toLocaleString()} players</span>
        {p && <button className="league-compact-profile" onClick={() => open(p)}>Full profile</button>}
      </div>
      <div className="league-workspace-grid">
        <div className="league-table">
        <section className="sheet viewport-sheet" ref={leaguePage.sheet}>
          <table>
            <thead>
              <tr>
                {t.getFlatHeaders().map((h) => (
                  <th key={h.id}>
                    <button onClick={h.column.getToggleSortingHandler()}>
                      {String(h.column.columnDef.header)}{" "}
                      {h.column.getIsSorted() === "asc"
                        ? "↑"
                        : h.column.getIsSorted()
                          ? "↓"
                          : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leaguePage.rows.map(({ original: r }) => (
                <tr
                  key={r.offset}
                  className={p === r ? "selected" : ""}
                  onClick={() => pick(r)}
                >
                  <td>
                    <button>
                      <Avatar p={r} />
                      {r.name}
                    </button>
                  </td>
                  <td>{d.teams[r.team]}</td>
                  <td>{r.position}</td>
                  <td>{r.bio.overall ?? "—"}</td>
                  <td>{signed(r) ? money(r.salary) : "—"}</td>
                  <td>{signed(r) ? r.term : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {leaguePage.pager}
        </div>
        {p && (
          <section className="league-player-card">
            <div className="league-player-hero">
              <div className="league-player-art"><Avatar p={p} large /></div>
              <div className="league-player-identity">
                {d.teams[p.team] && <Crest d={d} team={p.team} />}
                <small>{p.position} · {d.teams[p.team]}</small>
                <h2>{p.name}</h2>
                {p.bio.hand && <p>{p.position === "G" ? "Catches" : "Shoots"} {p.bio.hand.toLowerCase()}</p>}
              </div>
            </div>
            <div className="league-preview-season">
            <small>{seasonLine?.game_type === 9 ? "PRESEASON" : "REGULAR SEASON"}</small>
            <StatSnapshot player={p} values={seasonLine?.values} />
            </div>
            <div className="league-preview-details">
            <div className="league-skill-summary">
              <div><small>Overall</small><strong>{p.bio.overall ?? "—"}</strong></div>
              <div><small>Potential</small><strong>{p.bio.potential ?? "—"}</strong></div>
              <div><small>Annual salary</small><strong>{signed(p) ? money(p.salary) : "—"}</strong>
                <span>{signed(p) ? p.term + " years remaining" : p.statusCode === 1 ? "Unsigned" : "Contract unavailable"}</span>
              </div>
            </div>
            <div className="player-card league-compact-skills"><CardSkills p={p} compact /></div>
            </div>
            <button className="primary" onClick={() => open(p)}>
              Full profile
            </button>
            <TeamHubLink d={d} team={p.team} open={open} />
          </section>
        )}
      </div>
    </main>
  );
}
function App() {
  const { league, previous, busy, message } = useStore();
  const [status, setStatus] = useState("checking");
  React.useEffect(() => {
    if (!league) return;
    let alive = true;
    const poll = async () => {
      const next = await window.ice.status().catch(() => "unavailable");
      if (alive) setStatus(next);
    };
    poll();
    const timer = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [league]);
  const [view, show] = useState<View | null>(null);
  const [page, setPage] = useState("Overview");
  const [profile, open] = useState<Player>();
  const written = React.useRef<League | null>(null);
  React.useEffect(() => {
    const receive = (event: Event) => {
      const { league: next, backup } = (
        event as CustomEvent<{ league: League; backup: string }>
      ).detail;
      written.current = next;
      useStore.setState((s) => ({
        league: next,
        previous: s.league,
        message:
          "Saved and verified " +
          next.slot +
          " · Backup " +
          backup +
          " · Load this slot in NHL 27.",
      }));
      open((old) =>
        old
          ? next.players.find(
              (p) => p.playerId === old.playerId && p.offset === old.offset,
            )
          : undefined,
      );
    };
    window.addEventListener("blue-overwritten", receive);
    return () => window.removeEventListener("blue-overwritten", receive);
  }, []);
  const [newVersion, setNewVersion] = useState<string>();
  React.useEffect(() => {
    if (!league) return;
    let active = true;
    const poll = () =>
      window.ice
        .updates("status")
        .then((r) => {
          if (active) setNewVersion(r.available);
        })
        .catch(() => {});
    poll();
    const timer = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [league]);
  const navigate = (page: string, view: View | null = null) => {
    closeWorkspacePage();
    show(view);
    setPage(page);
    open(undefined);
  };
  React.useEffect(() => {
    if (league) syncOnline(league);
    if (league && written.current === league) {
      written.current = null;
      return;
    }
    if (page !== "Results" && page !== "Online") navigate("Overview");
    else open(undefined);
  }, [league]);
  return (
    <>
      {league ? (
        <Shell
          d={league}
          page={page}
          busy={busy}
          status={status}
          run={run}
          open={open}
          navigate={(tab) => navigate(tab, tab === "League" ? {} : null)}
        />
      ) : (
        <header className="flex justify-between items-center">
          <button
            onClick={() => navigate(page === "Online" ? "Overview" : "Online")}
          >
            {page === "Online" ? "Back" : "Join online league"}
          </button>
          <div className="brand">
            <i />
            Blue Line
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => run("open")}
          >
            Open franchise
          </button>
        </header>
      )}
      {league && newVersion && page !== "Settings" && (
        <div className="tools p-3 bg-slate-800" role="status">
          Blue Line {newVersion} is available
          <button disabled={busy} onClick={() => navigate("Settings")}>
            Review update
          </button>
        </div>
      )}
      {(message || busy) && (
        <div role="status" className="p-4 bg-slate-800">
          {message || "Verifying save and loading franchise…"}
        </div>
      )}
      {league && profile && (
        <Profile
          saved={
            message.startsWith("Saved and verified ") ? message : undefined
          }
          key={"profile-" + league.version + "-" + profile.offset}
          p={profile}
          d={league}
          close={() => open(undefined)}
        />
      )}
      <div id="workspace-page" hidden={!!profile} />
      <div className="workspace-source" hidden={!!profile}>
      {page === "Online" ? (
        <Online d={league} />
      ) : league ? (
        page === "Studio" ? (
          <Studio key={league.version} d={league} open={open} playerBrowser={<Browser data={league} open={open} view={{}} />} />
        ) : page === "Settings" ? (
          <Settings d={league} franchiseSlots={
            <SlotList
              open={(slot) => run("open", slot)}
              busy={busy}
              active={league.slot}
            />
          } />
        ) : page === "Results" ? (
          <Results
            openPlayer={open}
            key={league.version}
            d={league}
            previous={previous}
            status={status}
            busy={busy}
            reload={() => run("refresh")}
          />
        ) : page === "Roster" ? (
          <Roster key={league.version} d={league} open={open} contracts={() => navigate("Contracts")} />
        ) : page === "Statistics" ? (
          <Statistics key={league.version} d={league} open={open} />
        ) : page === "Contracts" ? (
          <Contracts key={league.version} d={league} open={open} />
        ) : view ? (
          <Browser
            data={league}
            open={open}
            view={view}
            key={league.version + String(view.team)}
          />
        ) : (
          <Overview
            data={league}
            browse={(team, player) =>
              player ? open(player) : navigate("League", { team })
            }
          />
        )
      ) : (
        <main className="work landing">
          <small>NHL 27　 /　 FRANCHISE COMPANION</small>
          <h1>Choose your franchise</h1>
          <SlotList open={(slot) => run("open", slot)} busy={busy} />
          <details className="guide">
            <summary>Missing a save? Choose a franchise folder</summary>
            <p>
              Open a single save here or change the detected folders in
              Settings. Opening a save does not modify it.
            </p>
            <button disabled={busy} onClick={() => run("open")}>
              Choose folder
            </button>
          </details>
          <Settings />
        </main>
      )}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (new URLSearchParams(location.search).get("home") === "yes")
  void run("refresh");
