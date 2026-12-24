import { contractGroup, injuryText } from "./feedback.mjs";
import { LeagueReports, PeerTable } from "./LeagueReports";
import { rates } from "./analytics.mjs";
import { useClubView } from "./clubView";
import { RotatingPanel } from "./RotatingPanel";
import { useTablePages, WorkspaceDialog } from "./WorkspacePanels";
import { pool as prospectPool, years as draftYears } from "./scoutModel.mjs";
import { LineBoards } from "./LineBoards";
import { useWatchlist } from "./WatchControls";
import { ProfileEquipment } from "./ProfileEquipment";
import { NativeBatch, ScratchMove } from "./Native";
import { Avatar, PhotoControls, Crest } from "./Workspace";
import React, { useState, useEffect, useRef } from "react";
import type { League, Player } from "./main";

export type Stat = {
  year: number;
  league: number;
  team: number;
  game_type: number;
  goalie: boolean;
  values: Record<string, number | null>;
};
export type Bio = {
  birth: string | null;
  nationality: string | null;
  style: string | null;
  hand: string | null;
  height: string | null;
  weight: string | null;
  secondary: string | null;
  potential: string | null;
  overall: number | null;
  number: number | null;
  draft: string | null;
  attributes: Record<string, number>;
};
export const cash = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
export const signed = (p: Player) => p.statusCode === 0 && p.term > 0;
const pos = (p: Player) =>
  [p.position, p.bio.secondary].filter(Boolean).join("/");
const age = (p: Player, d: League) => {
  const now = d.overview.simulationDate,
    b = p.bio.birth;
  if (!now || !b || b > now) return null;
  return (
    +now.slice(0, 4) - Number(b.slice(0, 4)) - Number(now.slice(5) < b.slice(5))
  );
};
const lookup = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const matches = (s: string, q: string) => lookup(s).includes(lookup(q));
const breakdown = (p: Player) =>
  signed(p)
    ? (p.salary > 0 ? cash(p.salary) : "Salary unavailable") +
      " · " +
      p.term +
      " yr · " +
      (["One-way", "Two-way"][p.typeCode] ?? "Type unknown")
    : p.statusCode === 1
      ? "Unsigned"
      : "Contract unavailable";
const seasonName = (year: number) => year + "/" + String(year + 1).slice(-2);
const categories: Record<number, string> = {
  0: "Regular",
  9: "Preseason",
  4: "Playoffs",
};
const leagues: Record<number, string> = { 0: "NHL", 1: "AHL" };
const skater = {
  points_pg: "PTS/G",
  goals_pg: "G/G",
  gp: "GP",
  goals: "G",
  assists: "A",
  points: "PTS",
  plus_minus: "+/-",
  pim: "PIM",
  shots: "S",
  shot_pct: "S%",
  gwg: "GWG",
  ppg: "PPG",
  ppp: "PPP",
  hits: "HIT",
  blocks: "BLK",
  toi_avg: "TOI/G",
};
const goalieNote = "W includes regulation, overtime and shootout wins. OTL includes shootout losses. Relief appearances can end without a decision. Unverified win totals are blank.";
const goalie = {
  saves_pg: "SV/G",
  gp: "GP",
  wins: "W",
  losses: "L",
  otl: "OTL",
  shutouts: "SO",
  goals_against: "GA",
  shots_against: "SA",
  saves: "SV",
  save_pct: "SV%",
  gaa: "GAA",
  minutes: "MIN",
};
function fmt(key: string, v: number | null) {
  if (v == null) return "—";
  if (key === "toi_avg")
    return (
      Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0")
    );
  if (key.endsWith("_pg") || key === "save_pct") return v.toFixed(3);
  if (key === "gaa") return v.toFixed(2);
  if (key === "shot_pct" || key === "fo_pct") return (100 * v).toFixed(1) + "%";
  if (key.endsWith("_60")) return v.toFixed(2);
  return String(v);
}
export type Props = { d: League; open: (p: Player) => void };
import PlayerEditor from "./PlayerEditor";

export function Profile({
  d,
  p,
  close,
  saved,
}: {
  saved?: string;
  d: League;
  p: Player;
  close: () => void;
}) {
  const [panel, selectPanel] = useState("Overview");
  const profilePage = useRef<HTMLElement>(null);
  function dismiss() {
    const editor = profilePage.current?.querySelector(".editbox");
    if (editor?.getAttribute("aria-busy") === "true") return;
    if (
      editor?.getAttribute("data-dirty") === "true" &&
      !window.confirm("Discard pending player edits?")
    )
      return;
    close();
  }
  const b = p.bio;
  const watch = useWatchlist(d);
  const tracked = watch.players.includes(p);
  return (
    <main ref={profilePage} className="work profile profile-page">
      <div className="flex justify-between items-center gap-4">
        <small className="profileClub">
          <Crest d={d} team={p.team} />
          {d.teams[p.team]}　/　{pos(p)}
        </small>
        <button onClick={dismiss}>← Back</button>
      </div>
      <div className="flex items-center gap-5">
        <Avatar p={p} large />
        <strong className="ovr">
          {b.overall ?? "—"}
          <small>OVR</small>
        </strong>
        <div>
          <h1>{p.name}</h1>
          {[
            b.number ? "#" + b.number : null,
            b.style,
            b.potential && "Stored " + b.potential + " potential",
            b.hand && (p.position === "G" ? "Catches " : "Shoots ") + b.hand,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      {watch.controls}
      <button
        className="watchPlayer"
        disabled={!watch.active}
        aria-pressed={tracked}
        onClick={() => watch.toggle(p)}
      >
        {tracked ? "Remove from watchlist" : "Add to watchlist"}
      </button>
      {saved && <p role="status">{saved}</p>}
      {(age(p, d) ?? 0) >= 27 && (
        <p className="notice">
          Check the player card for Exact potential. NHL 27 can use current overall
          for that label even when the stored potential changes.
        </p>
      )}
      {sessionStorage.getItem("blue-edit-mode") === "on" && <PlayerEditor d={d} p={p} />}
      <nav className="profileNav" aria-label="Player sections">
        {["Overview", "Statistics", "Contract", "Player attributes", "Abilities and gear", "Portrait"].map(
          (tab) => (
            <button
              key={tab}
              aria-pressed={panel === tab}
              onClick={() => selectPanel(tab)}
            >
              {tab}
            </button>
          ),
        )}
      </nav>
      {panel === "Abilities and gear" && (
        <ProfileEquipment p={p} version={d.version} />
      )}
      <section hidden={panel !== "Portrait"}>
        <PhotoControls p={p} version={d.version} />
        <small>
          {p.portraitEnabled && p.portraitId > 0
            ? "Portrait ID " + p.portraitId
            : "No enabled portrait ID"}
        </small>
      </section>
      <section hidden={panel !== "Overview"}>
        <div className="facts">
          {[
            [
              "Born",
              [b.birth, age(p, d) != null ? "Age " + age(p, d) : null]
                .filter(Boolean)
                .join(" · "),
            ],
            ["Size", [b.height, b.weight].filter(Boolean).join(" · ")],
            ["Draft", b.draft],
            ["Contract", breakdown(p)],
            ["Rights holder", p.owner >= 0 ? d.teams[p.owner] : null],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {v || "Unavailable"}
            </div>
          ))}
        </div>
        <p>Changing potential does not recalculate overall. Load the edited manual slot in NHL 27 and check Player Info. Potential accuracy is a separate setting.</p>
        {p.injury && (
          <p className="notice">
            {injuryText(p.injury)}
          </p>
        )}
      </section>
      <section hidden={panel !== "Contract"}>
        <h2>Contract</h2>
        <div className="facts">
          <div><small>Annual salary</small>{signed(p) && p.salary > 0 ? cash(p.salary) : "Unavailable"}</div>
          <div><small>Remaining term</small>{signed(p) ? p.term + " yr" : "Unavailable"}</div>
          <div><small>Type</small>{signed(p) ? (["One-way", "Two-way"][p.typeCode] ?? "Unavailable") : "Unavailable"}</div>
          <div><small>Rights holder</small>{d.teams[p.owner] ?? "Unavailable"}</div>
        </div>
      </section>
      <section hidden={panel !== "Statistics"}>
        <h2>Season statistics</h2>
        {p.stats.some((s) => s.goalie) && <p>{goalieNote}</p>}
        {!p.stats.length && (
          <p>
            {d.statsError
              ? "Stats unavailable"
              : "No season lines for this player."}
          </p>
        )}
        {[false, true].map((g) => {
          const lines = p.stats.filter((l) => l.goalie === g);
          const columns = Object.entries(g ? goalie : skater);
          return lines.length ? (
            <div className="sheet" key={String(g)}>
              <table>
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>Club</th>
                    {columns.map(([k, v]) => (
                      <th key={k}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i}>
                      <td>
                        {seasonName(l.year)} ·{" "}
                        {leagues[l.league] ?? "League " + l.league}{" "}
                        {categories[l.game_type] ?? l.game_type}
                      </td>
                      <td>{d.teams[l.team] ?? "—"}</td>
                      {columns.map(([k]) => (
                        <td key={k}>{fmt(k, l.values[k])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null;
        })}
      </section>
      <section hidden={panel !== "Player attributes"}>
        <h2>Attributes</h2>
        <div className="ratings">
          {Object.entries(b.attributes)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <div key={k}>
                <strong>{v}</strong>
                {k}
                <meter min="0" max="99" value={v} />
              </div>
            ))}
        </div>
      </section>
    </main>
  );
}

function Filters({
  label,
  values,
  value,
  set,
}: {
  label: string;
  values: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
function search(q: string, set: (q: string) => void) {
  return (
    <input
      type="search"
      aria-label="Player search"
      placeholder="Find a player"
      value={q}
      onChange={(e) => set(e.target.value)}
    />
  );
}
export function StatSnapshot({ player, values }: { player: Player; values?: Stat["values"] }) {
  const goalie = player.position === "G";
  const fields = goalie
    ? [["gp", "GP"], ["wins", "W"], ["save_pct", "SV%"], ["gaa", "GAA"]]
    : [["gp", "GP"], ["goals", "G"], ["assists", "A"], ["points", "PTS"]];
  return <div className="stat-snapshot">{fields.map(([key, label]) => (
    <div key={key}><small>{label}</small><strong>{fmt(key, values?.[key] ?? null)}</strong></div>
  ))}</div>;
}

export function Statistics({ d, open }: Props) {
  const [picked, selectPlayer] = useState<Player>();
  const [position, setPosition] = useState("All");
  const [hand, setHand] = useState("All");
  const [columns, setColumns] = useState<Record<string, string[]>>(() => {
    try { return JSON.parse(localStorage.getItem("blue-stat-columns") || "{}") ?? {}; }
    catch { return {}; }
  });
  const [group, setGroup] = useState("Skaters"),
    [league, setLeague] = useState("NHL"),
    [mode, setMode] = useState("Regular"),
    [club, setClub] = useState(""),
    [q, setQ] = useState(""),
    [min, setMin] = useState(1);
  const [sort, order] = useState({ key: "points", dir: -1 });
  const years = [
    ...new Set(d.players.flatMap((p) => p.stats.map((s) => s.year))),
  ].sort((a, b) => b - a);
  const [year, setYear] = useState(String(years[0]));
  const g = group === "Goalies";
  const available = Object.entries(g ? goalie : {
    ...skater, fo_won: "FOW", fo_taken: "FO", fo_pct: "FO%",
    giveaways: "GVA", takeaways: "TKA", net_takeaways: "Net TKA",
    points_60: "PTS/60", goals_60: "G/60", shots_60: "S/60",
    hits_60: "HIT/60", blocks_60: "BLK/60",
  });
  const keys = columns[group] ?? Object.keys(g ? goalie : skater).filter((key) => key !== "gwg")
    .concat(!g && position === "C" ? ["fo_won", "fo_taken", "fo_pct"] : []);
  const cols = keys.flatMap((key) => available.filter(([id]) => id === key));
  function saveColumns(next: string[]) {
    const updated = { ...columns, [group]: next };
    setColumns(updated);
    localStorage.setItem("blue-stat-columns", JSON.stringify(updated));
  }
  const all = d.players.flatMap((p) =>
    p.stats
      .filter(
        (s) =>
          s.year === Number(year) &&
          leagues[s.league] === league &&
          categories[s.game_type] === mode &&
          s.goalie === g,
      )
      .map((s) => ({ p, s: rates(s) })),
  );
  const teams = [...new Set(all.map((r) => r.s.team))].sort((a, b) =>
    (d.teams[a] || "").localeCompare(d.teams[b] || ""),
  );
  const visible = all
    .filter(
      ({ s, p }) =>
        (!club || String(s.team) === club) &&
        (hand === "All" || p.bio.hand === hand) &&
        (g || position === "All" || p.position === position ||
          (position === "FWD" && ["LW", "C", "RW"].includes(p.position)) ||
          (position === "D" && ["LD", "RD", "D"].includes(p.position))) &&
        (s.values.gp ?? 0) >= min &&
        matches(p.name, q),
    )
    .sort((a, b) => {
      const x = a.s.values[sort.key],
        y = b.s.values[sort.key];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (
        (x - y) * sort.dir ||
        (b.s.values.goals ?? 0) - (a.s.values.goals ?? 0) ||
        a.p.name.localeCompare(b.p.name)
      );
    });
  const statsPage = useTablePages(visible, JSON.stringify([group, league, mode, year, club, position, hand, q, min, sort, keys]));
  const highlight = statsPage.rows.find(({ p }) => p === picked) ?? statsPage.rows[0];
  return (
    <main className="work viewport-workspace">
      <small>{d.slot} / LEAGUE</small>
      <h1>Statistics</h1>
      {group !== "Teams" && <div className="tools">
        <Filters label="Position" values={["All", "LW", "C", "RW", "FWD", "LD", "RD", "D", "G"]} value={g ? "G" : position} set={(value) => {
          setPosition(value === "G" ? "All" : value);
          setGroup(value === "G" ? "Goalies" : "Skaters");
          order({ key: value === "G" ? "wins" : "points", dir: -1 });
        }} />
        <Filters label="Shoots / catches" values={["All", ...new Set(d.players.flatMap((p) => p.bio.hand ? [p.bio.hand] : []))]} value={hand} set={setHand} />
        <WorkspaceDialog label="Customize columns"><div className="stats-columns">
          <p>Per-60 rates use ice time across all situations.</p>
          {[...cols, ...available.filter(([key]) => !keys.includes(key))].map(([key, label]) => {
            const index = keys.indexOf(key);
            return <div key={key}>
              <label><input type="checkbox" checked={index >= 0} onChange={() => saveColumns(index >= 0 ? keys.filter((id) => id !== key) : [...keys, key])} /> {label}</label>
              <button disabled={index <= 0} aria-label={`Move ${label} earlier`} onClick={() => {
                const next = [...keys];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                saveColumns(next);
              }}>↑</button>
            </div>;
          })}
        </div></WorkspaceDialog>
      </div>}
      <div className="tools">
        <WorkspaceDialog label="League reports"><LeagueReports d={d} open={open} /></WorkspaceDialog>
        <Filters
          label="Player group"
          values={["Skaters", "Goalies", "Teams"]}
          value={group}
          set={(v) => {
            setGroup(v);
            order({ key: v === "Goalies" ? "wins" : "points", dir: -1 });
          }}
        />
      </div>
      {group === "Teams" ? (
        <TeamStats
          d={d}
          select={(t) => {
            setLeague("NHL");
            setMode("Regular");
            setGroup("Skaters");
            setClub(String(t));
            setQ("");
            setMin(1);
            setYear(String(d.overview.year ?? years[0]));
            order({ key: "points", dir: -1 });
          }}
        />
      ) : (
        <>
          <div className="tools">
            <Filters
              label="League"
              values={["NHL", "AHL"]}
              value={league}
              set={(v) => {
                setLeague(v);
                setClub("");
              }}
            />
            <Filters
              label="Year"
              values={years.map(String)}
              value={year}
              set={(v) => {
                setYear(v);
                setClub("");
              }}
            />
            <Filters
              label="Game type"
              values={Object.values(categories)}
              value={mode}
              set={(v) => {
                setMode(v);
                setClub("");
              }}
            />
            <select
              aria-label="Statistics team"
              value={club}
              onChange={(e) => setClub(e.target.value)}
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t} value={t}>
                  {d.teams[t] ?? t}
                </option>
              ))}
            </select>
            {search(q, setQ)}
            <label>
              Min GP{" "}
              <input
                type="number"
                min="0"
                max="999"
                value={min}
                onChange={(e) => setMin(Math.max(0, +e.target.value))}
              />
            </label>
          </div>
          <p>
            {visible.length} team stat lines · Rates calculated from stored totals. {g && goalieNote}
          </p>
          <WorkspaceDialog label="Compare players"><PeerTable
            key={[year, league, mode, group].join("/")}
            d={d} open={open} cols={cols} visible={visible}
            all={all.filter(({ s }) => (s.values.gp ?? 0) >= min)}
          /></WorkspaceDialog>
          <div className="league-workspace-grid">
          <div className="league-table">
          <section className="sheet viewport-sheet" ref={statsPage.sheet}>
            <table>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Team</th>
                  {cols.map(([k, v]) => (
                    <th key={k}>
                      <button
                        onClick={() =>
                          order({
                            key: k,
                            dir: sort.key === k ? -sort.dir : -1,
                          })
                        }
                      >
                        {v}
                        {sort.key === k ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {statsPage.rows.map(({ p, s }, i) => (
                  <tr key={i} className={"player-hit-row " + (highlight?.p === p ? "selected" : "")} onClick={() => selectPlayer(p)}>
                    <td>
                      <button onClick={() => selectPlayer(p)}>
                        <Avatar p={p} />
                        {p.name}
                      </button>
                    </td>
                    <td>{d.teams[s.team]}</td>
                    {cols.map(([k]) => (
                      <td key={k}>{fmt(k, s.values[k])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <p>
                {d.statsError
                  ? "Unable to decode statistics."
                  : "No matching stat lines."}
              </p>
            )}
          </section>
          {statsPage.pager}
          </div>
          {highlight && <section className="league-player-card">
            <div className="league-player-art"><Avatar p={highlight.p} large /><Crest d={d} team={highlight.s.team} /></div>
            <h2>{highlight.p.name}</h2><p>{d.teams[highlight.s.team]} · {highlight.p.position}</p>
            <StatSnapshot player={highlight.p} values={highlight.s.values} />
            <button className="primary" onClick={() => open(highlight.p)}>Full profile</button>
          </section>}
          </div>
        </>
      )}{" "}
    </main>
  );
}

type Assignment = "NHL" | "AHL" | "Scratch";
export type Plan = Record<number, Assignment>;
export function usePlan(d: League) {
  const key = "roster-v1-" + d.version;
  const [plan, set] = useState<Plan>(() =>
    JSON.parse(localStorage.getItem(key) || "{}"),
  );
  function update(next: Plan) {
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  return { plan, update };
}
const assigned = (p: Player, d: League, plan: Plan) =>
  plan[p.playerId] === "AHL"
    ? d.overview.affiliate
    : plan[p.playerId]
      ? d.controlledTeam
      : p.team;
const own = (d: League) =>
  d.players.filter((p) => p.owner === d.controlledTeam && signed(p));
function charge(p: Player, d: League, plan: Plan) {
  if (!(p.salary > 0)) return null;
  if (assigned(p, d, plan) === d.controlledTeam) return p.salary;
  if (p.typeCode === 1) return 0;
  if (p.typeCode !== 0 || !d.overview.minimum) return null;
  return Math.max(0, p.salary - d.overview.minimum - 375000);
}
export function payroll(d: League, plan: Plan = {}) {
  const charges = own(d).map((p) => charge(p, d, plan));
  return !charges.length || charges.includes(null)
    ? null
    : charges.reduce<number>((s, v) => s + (v ?? 0), 0);
}
function cards(values: Record<string, string | number>) {
  return (
    <section className="summary">
      {Object.entries(values).map(([label, v]) => (
        <div key={label}>
          <p>{label}</p>
          <h2>{v}</h2>
        </div>
      ))}
    </section>
  );
}
export function Roster({ d, open, contracts }: Props & { contracts: () => void }) {
  const { plan, update } = usePlan(d);
  const level = useClubView((state) => state.level);
  const [page, setPage] = useState(0);
  const rosterSheet = useRef<HTMLElement>(null);
  const [pageSize, setPageSize] = useState(10);
  const [showcaseSize, setShowcaseSize] = useState(3);
  const [tab, choose] = useState<string>(level),
    [q, setQ] = useState(""),
    [position, filter] = useState("All positions"),
    [sort, order] = useState("Overall");
  useEffect(() => {
    choose(level);
    setQ("");
    filter("All positions");
  }, [level]);
  useEffect(() => setPage(0), [tab, q, position, sort]);
  useEffect(() => {
    const sheet = rosterSheet.current;
    if (!sheet) return;
    const resize = () => {
      const header = sheet.querySelector("thead")?.getBoundingClientRect().height ?? 40;
      const row = sheet.querySelector("tbody tr")?.getBoundingClientRect().height ?? 50;
      const available = window.innerHeight - sheet.getBoundingClientRect().top - header - 52;
      const nextSize = Math.max(1, Math.floor(available / Math.ceil(row)));
      setPageSize((oldSize) => {
        if (oldSize === nextSize) return oldSize;
        return nextSize;
      });
      setShowcaseSize(window.innerHeight >= 1280 ? 5 : window.innerHeight >= 990 ? 3 : 2);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [tab, q, position, sort, level]);
  const id = d.controlledTeam,
    farm = d.overview.affiliate;
  if (id === null) return <main>Controlled team unavailable.</main>;
  const org = d.players.filter(
    (p) => p.owner === id || p.team === id || p.team === farm,
  );
  const nhl = org.filter((p) => assigned(p, d, plan) === id),
    ahl = org.filter((p) => assigned(p, d, plan) === farm);
  const targets: Record<string, Player[]> = {
    NHL: nhl,
    AHL: ahl,
    Unsigned: org.filter((p) => p.owner === id && p.statusCode === 1),
    "Other rights": org.filter(
      (p) =>
        p.owner === id &&
        p.statusCode !== 1 &&
        p.team !== id &&
        p.team !== farm,
    ),
    Injured: org.filter((p) => p.injury),
    Plan: org.filter((p) => plan[p.playerId]),
  };
  const visible = targets[tab]
    .filter(
      (p) =>
        matches(p.name, q) &&
        (position === "All positions" || position === p.position),
    )
    .sort((a, b) => {
      if (sort === "Salary") return b.salary - a.salary;
      if (sort === "Name") return a.name.localeCompare(b.name);
      if (sort === "Age") return (age(a, d) ?? 999) - (age(b, d) ?? 999);
      return (
        (sort === "Depth" ? a.position.localeCompare(b.position) : 0) ||
        (b.bio.overall ?? 0) - (a.bio.overall ?? 0)
      );
    });
  const lastPage = Math.max(0, Math.ceil(visible.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const draftYear = draftYears(d.players).find((year) => year >= (d.overview.year ?? 0));
  const prospects = draftYear ? prospectPool(d.players, draftYear).filter((p) => p.bio.overall != null).slice(0, showcaseSize) : [];
  const moves = org
    .filter(
      (p) =>
        farm !== null &&
        (plan[p.playerId] === "NHL" || plan[p.playerId] === "AHL") &&
        assigned(p, d, plan) !== p.team,
    )
    .map((p) => ({
      offset: p.offset,
      playerId: p.playerId,
      values: { roster_team: assigned(p, d, plan)! },
    }));
  return (
    <main className="work roster-screen">
      <small>
        {d.slot} / {d.teams[id]}
      </small>
      <div className="roster-title">
        <h1>Roster planner</h1>
        <span>{level}</span>
      </div>
      <div className="roster-layout">
      <aside className="roster-tools">
        <LineBoards key={d.version} d={d} />
        <RotatingPanel key={level} label="Contracts" tabs={["Highest salaries", "Expiring deals"]}>
          {(index) => {
            const records = (level === "NHL" ? nhl : ahl).filter((p) => p.owner === id && signed(p) && (index === 0 || p.term === 1))
              .sort((a, b) => b.salary - a.salary || a.name.localeCompare(b.name)).slice(0, showcaseSize);
            return records.length ? records.map((p) => <button className="contract-preview-row" key={p.offset} onClick={() => open(p)}>
              <Avatar p={p} /><strong>{p.name}</strong><span>{p.salary > 0 ? cash(p.salary) : "Unknown"} · {p.term} yr</span>
            </button>) : <p>No matching signed players.</p>;
          }}
        </RotatingPanel>
        <section className="scouting-preview">
          <div className="rotation-heading"><h2>Scouting</h2>{draftYear && <small>{draftYear} class</small>}</div>
          {prospects.length ? prospects.map((p) => (
            <button className="contract-preview-row" key={p.offset} onClick={() => {
              if (window.confirm("Open this prospect’s profile and reveal stored ratings and potential?")) open(p);
            }}><Avatar p={p} /><strong>{p.name}</strong><span>{p.position}</span></button>
          )) : <p>No rated prospects available.</p>}
        </section>
      </aside>
      <div className="roster-main">
      {tab === "Plan" && <p className="notice">
        Local plan for this snapshot. Scratches stay on payroll. Waivers and
        game eligibility are unchecked. Review call-ups and send-downs in Plan.
        Choose a replacement for each planned scratch in Plan. The game may
        rebuild lines.
      </p>}
      {tab === "Plan" && sessionStorage.getItem("blue-edit-mode") === "on" &&
        org
          .filter(
            (p) =>
              p.team === id &&
              p.position !== "G" &&
              plan[p.playerId] === "Scratch",
          )
          .map((p) => <ScratchMove key={p.playerId} d={d} p={p} />)}
      {tab === "Plan" && moves.length > 0 && sessionStorage.getItem("blue-edit-mode") === "on" && (
        <NativeBatch
          key={JSON.stringify(moves)}
          d={d}
          batch={moves}
          mode="roster"
        />
      )}
      <div className="tools">
        <button aria-pressed={tab === level} onClick={() => choose(level)}>Active roster</button>
        {Object.entries(targets).filter(([key]) => key !== "NHL" && key !== "AHL").map(([key, players]) => (
          <button
            className={tab === key ? "primary" : ""}
            key={key}
            onClick={() => {
              choose(key);
              setQ("");
              filter("All positions");
            }}
          >
            {key} {players.length}
          </button>
        ))}
        <button disabled={!Object.keys(plan).length} onClick={() => update({})}>
          Reset plan
        </button>
      </div>
      <div className="tools">
        <button onClick={contracts}>Contracts</button>
        {search(q, setQ)}
        <Filters
          label="Position"
          values={["All positions", "C", "LW", "RW", "LD", "RD", "G"]}
          value={position}
          set={filter}
        />
        <Filters
          label="Sort roster"
          value={sort}
          values={["Overall", "Depth", "Age", "Name", "Salary"]}
          set={order}
        />
      </div>
      <section className="sheet" ref={rosterSheet}>
        <table>
          <thead>
            <tr>
              {[
                "Player",
                "Pos",
                "OVR",
                "Age",
                "Potential",
                "Save team",
                "Salary",
                "Years",
                "Assignment",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((p) => (
              <tr key={p.offset} className={"player-hit-row " + (plan[p.playerId] ? "selected" : "")}
                onClick={(event) => {
                  if (!(event.target as HTMLElement).closest("button, select, input, label, a")) open(p);
                }}>
                <td>
                  <button onClick={() => open(p)}>
                    <Avatar p={p} />
                    {p.name}
                    {p.injury ? " ✚" : ""}
                  </button>
                </td>
                <td>{pos(p)}</td>
                <td>
                  <b>{p.bio.overall ?? "—"}</b>
                </td>
                <td>{age(p, d) ?? "—"}</td>
                <td>{p.bio.potential ?? "—"}</td>
                <td>{d.teams[p.team]}</td>
                <td>{p.owner === id && signed(p) ? (p.salary > 0 ? cash(p.salary) : "Unknown") : contractGroup(p, id, farm) ?? "Unverified"}</td>
                <td>{p.owner === id && signed(p) ? p.term : "—"}</td>
                <td>
                  {signed(p) &&
                  p.owner === id &&
                  farm !== null &&
                  (p.team === id || p.team === farm) ? (
                    <select
                      aria-label={"Assignment for " + p.name}
                      value={plan[p.playerId] || ""}
                      onChange={(e) => {
                        const next = { ...plan };
                        if (!e.target.value) delete next[p.playerId];
                        else next[p.playerId] = e.target.value as Assignment;
                        update(next);
                      }}
                    >
                      <option value="">{p.team === id ? "NHL" : "AHL"}</option>
                      {p.team === id ? (
                        <>
                          <option value="AHL">AHL</option>
                          <option value="Scratch">Scratched</option>
                        </>
                      ) : (
                        <option value="NHL">NHL</option>
                      )}
                    </select>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p>No matching players.</p>}
      </section>
      <div className="roster-pages" aria-label="Roster pages">
        <button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span role="status">Page {currentPage + 1} of {lastPage + 1} · {visible.length} players</span>
        <button disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>
      </div>
      </div>
    </main>
  );
}

export function Contracts({ d, open }: Props) {
  const { plan } = usePlan(d);
  const [mode, set] = useState("As saved"),
    [group, filter] = useState("All records"),
    [q, setQ] = useState("");
  const changes = mode === "Local plan" ? plan : {};
  const team = d.controlledTeam ?? -1;
  const category = (p: Player) => contractGroup(p, team, d.overview.affiliate);
  const records = d.players.filter((p) => category(p)).sort((a, b) => b.salary - a.salary);
  const players = records.filter((p) => category(p) === "Signed");
  const { cap, year, minimum, capEnabled } = d.overview;
  const hit = payroll(d, changes);
  const years = Array.from(
    { length: Math.min(8, Math.max(5, ...players.map((p) => p.term))) },
    (_, i) => i,
  );
  const rows = records.filter((p) => {
    if (!matches(p.name, q)) return false;
    if (group === "All records" || group === category(p)) return true;
    if (category(p) !== "Signed") return false;
    if (group === "Expiring") return p.term === 1;
    if (group === "NHL") return assigned(p, d, changes) === team;
    if (group === "Outside NHL") return assigned(p, d, changes) !== team;
    return group === "All contracts";
  });
  const total = (i: number) => {
    const due = rows.filter((p) => category(p) === "Signed" && p.term > i);
    return due.some((p) => !(p.salary > 0)) ? "Unknown" : cash(due.reduce((n, p) => n + p.salary, 0));
  };
  const capPage = useTablePages(rows, JSON.stringify([mode, group, q]));
  if (d.controlledTeam === null) return <main>Controlled team unavailable.</main>;
  return (
    <main className="work viewport-workspace">
      <small>
        {d.slot} / {d.teams[d.controlledTeam]}
      </small>
      <h1>Contracts</h1>
      {cards({
        "Salary cap": capEnabled === false ? "Disabled" : cap ? cash(cap) : "—",
        "Est. team hit": hit === null ? "—" : cash(hit),
        "Est. cap space":
          cap && capEnabled && hit !== null ? cash(cap - hit) : "—",
        "Expiring contracts": players.filter((p) => p.term === 1).length,
      })}
      <WorkspaceDialog label="How cap estimates work"><p className="notice">
        Exact cap space unavailable. Estimates exclude retention, buyouts and
        daily accrual. Assigned one-way contracts count above{" "}
        {minimum ? cash(minimum + 375000) : "the relief threshold"}.
      </p>
      <p>
        Only signed organization contracts count toward totals. Affiliate-only players lack matching NHL ownership. Two-way pay does not establish waiver eligibility. Projections assume flat salary through the stored term. Only the hit column applies roster relief. Gold marks the final year of the current term. Free agency class is unverified.
      </p></WorkspaceDialog>
      <div className="tools">
        <Filters
          label="Cap scenario"
          values={["As saved", "Local plan"]}
          value={mode}
          set={set}
        />
        <Filters
          label="Contracts"
          values={["All records", "All contracts", "NHL", "Outside NHL", "Expiring", "Unsigned rights", "Affiliate only", "Unverified contract"]}
          value={group}
          set={filter}
        />
        {search(q, setQ)}
        <span>{rows.length} records</span>
      </div>
      <section className="sheet viewport-sheet" ref={capPage.sheet}>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Type</th>
              <th>Est. hit</th>
              {years.map((i) => (
                <th key={i}>
                  {year ? seasonName(year + i) : "Year " + (i + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {capPage.rows.map((p) => {
              const counted = category(p) === "Signed";
              const h = counted ? charge(p, d, changes) : null;
              return (
                <tr key={p.offset} className="player-hit-row" onClick={(event) => {
                  if (!(event.target as HTMLElement).closest("button, a")) open(p);
                }}>
                  <td>
                    <button onClick={() => open(p)}>
                      <Avatar p={p} />
                      {p.name}
                    </button>
                  </td>
                  <td>{counted ? (["One-way", "Two-way"][p.typeCode] ?? "—") : category(p)}</td>
                  <td>{h === null ? "—" : cash(h)}</td>
                  {years.map((i) => (
                    <td key={i} className={counted && i + 1 === p.term ? "expiry" : ""}>
                      {counted && i < p.term ? (p.salary > 0 ? cash(p.salary) : "Unknown") : "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th>Filtered salaries</th>
              <th />
              <th />
              {years.map((i) => (
                <th key={i}>{total(i)}</th>
              ))}
            </tr>
          </tfoot>
        </table>
      </section>
      {capPage.pager}
    </main>
  );
}
function TeamStats({ d, select }: { d: League; select: (id: number) => void }) {
  const [split, set] = useState("All games");
  const [sort, order] = useState({ key: "PTS", dir: -1 });
  const { records, games } = d.overview.season;
  const columns = [
    "GP",
    "W",
    "L",
    "OTL",
    "PTS",
    "P%",
    "GF",
    "GA",
    "DIFF",
    "GF/G",
    "GA/G",
  ];
  const rows = records
    .map(({ team }) => {
      let played = games.filter(
        (g) => !g.preseason && g.result && g.teams.includes(team),
      );
      if (split === "Last 5" || split === "Last 10")
        played = played.sort((a, b) => a.day.localeCompare(b.day)).slice(split === "Last 5" ? -5 : -10);
      if (split === "Home" || split === "Away")
        played = played.filter(
          (g) => g.teams[split === "Home" ? 0 : 1] === team,
        );
      let wins = 0,
        losses = 0,
        otl = 0,
        gf = 0,
        ga = 0;
      for (const g of played) {
        const r = g.result!;
        const [a, b] =
          g.teams[0] === team ? [r.home, r.away] : [r.away, r.home];
        if (a > b) wins++;
        else if (r.finish === "REG") losses++;
        else otl++;
        gf += a - Number(r.finish === "SO" && a > b);
        ga += b - Number(r.finish === "SO" && a < b);
      }
      const gp = played.length,
        pts = 2 * wins + otl;
      const values: Record<string, number | null> = {
        GP: gp,
        W: wins,
        L: losses,
        OTL: otl,
        PTS: pts,
        "P%": gp ? (pts * 50) / gp : null,
        GF: gf,
        GA: ga,
        DIFF: gf - ga,
        "GF/G": gp ? gf / gp : null,
        "GA/G": gp ? ga / gp : null,
      };
      return { team, values };
    })
    .sort((a, b) => {
      const x = a.values[sort.key],
        y = b.values[sort.key];
      return x == null || y == null
        ? Number(x == null) - Number(y == null)
        : (x - y) * sort.dir;
    });
  const teamPage = useTablePages(rows, JSON.stringify([split, sort]));
  return (
    <>
      <div className="tools">
        <Filters
          label="Team split"
          values={["All games", "Home", "Away", "Last 5", "Last 10"]}
          value={split}
          set={set}
        />
        <p>
          NHL regular season · calculated from final scores. Select a team to
          see its skaters.
        </p>
      </div>
      <section className="sheet viewport-sheet" ref={teamPage.sheet}>
        <table>
          <thead>
            <tr>
              <th>Team</th>
              {columns.map((k) => (
                <th key={k}>
                  <button
                    onClick={() =>
                      order({ key: k, dir: sort.key === k ? -sort.dir : -1 })
                    }
                  >
                    {k}
                    {k === sort.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teamPage.rows.map(({ team, values }) => (
              <tr
                key={team}
                className={team === d.controlledTeam ? "selected" : ""}
              >
                <td>
                  <button onClick={() => select(team)}>{d.teams[team]}</button>
                </td>
                {columns.map((k) => (
                  <td key={k}>
                    {values[k] === null
                      ? "—"
                      : k === "P%"
                        ? values[k].toFixed(1) + "%"
                        : k.endsWith("/G")
                          ? values[k].toFixed(2)
                          : values[k]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>Verified team results unavailable.</p>}
      </section>
      {teamPage.pager}
    </>
  );
}
