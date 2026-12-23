import { contractGroup, injuryText } from "./feedback.mjs";
import { LeagueReports, PeerTable } from "./LeagueReports";
import { rates } from "./analytics.mjs";
import { Scouting } from "./Scouting";
import { TradeDesk } from "./TradeDesk";
import { LineBoards } from "./LineBoards";
import { ClubDepth } from "./ClubDepth";
import { useWatchlist } from "./WatchControls";
import { ProfileEquipment } from "./ProfileEquipment";
import { NativeBatch, LinePlan, ScratchMove } from "./Native";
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
  if (key === "shot_pct") return (100 * v).toFixed(1) + "%";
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
  const dialog = useRef<HTMLDialogElement>(null);
  function dismiss() {
    const editor = dialog.current?.querySelector(".editbox");
    if (editor?.getAttribute("aria-busy") === "true") return;
    if (
      editor?.getAttribute("data-dirty") === "true" &&
      !window.confirm("Discard pending player edits?")
    )
      return;
    dialog.current?.close();
  }
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const b = p.bio;
  const watch = useWatchlist(d);
  const tracked = watch.players.includes(p);
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClose={close}
      className="profile"
    >
      <div className="flex justify-between items-center gap-4">
        <small className="profileClub">
          <Crest d={d} team={p.team} />
          {d.teams[p.team]}　/　{pos(p)}
        </small>
        <button onClick={dismiss}>Close ×</button>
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
      <PlayerEditor d={d} p={p} />
      <nav className="profileNav" aria-label="Player sections">
        {["Overview", "Player attributes", "Statistics", "Abilities and gear", "Portrait"].map(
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
            ["Hometown", [p.city, b.nationality].filter(Boolean).join(" · ")],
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
    </dialog>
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
export function Statistics({ d, open }: Props) {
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
  const g = group === "Goalies",
    cols = Object.entries(g ? goalie : skater);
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
  return (
    <main className="work">
      <small>{d.slot} / LEAGUE</small>
      <h1>Statistics</h1>
      <LeagueReports d={d} open={open} />
      <div className="tools">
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
          <PeerTable
            key={[year, league, mode, group].join("/")}
            d={d} open={open} cols={cols} visible={visible}
            all={all.filter(({ s }) => (s.values.gp ?? 0) >= min)}
          />
          <section className="sheet">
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
                {visible.map(({ p, s }, i) => (
                  <tr key={i}>
                    <td>
                      <button onClick={() => open(p)}>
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
export function Roster({ d, open }: Props) {
  const { plan, update } = usePlan(d);
  const [tab, choose] = useState("NHL"),
    [q, setQ] = useState(""),
    [position, filter] = useState("All positions"),
    [sort, order] = useState("Overall");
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
  const scratch = nhl.filter((p) => plan[p.playerId] === "Scratch").length;
  const total = payroll(d, plan);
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
    <main className="work">
      <small>
        {d.slot} / {d.teams[id]}
      </small>
      <h1>Roster planner</h1>
      <Scouting key={d.version} d={d} open={open} />
      <ClubDepth d={d} open={open} />
      <LineBoards key={d.version} d={d} />
      <TradeDesk key={d.version} d={d} open={open} />
      {cards({
        "NHL roster": nhl.length,
        "AHL roster": farm === null ? "—" : ahl.length,
        "Planned scratches": scratch,
        "Est. team hit": total === null ? "—" : cash(total),
      })}
      <p className="notice">
        Local plan for this snapshot. Scratches stay on payroll. Waivers and
        game eligibility are unchecked. Review call-ups and send-downs in Plan.
        Choose a replacement for each planned scratch in Plan. The game may
        rebuild lines.
      </p>
      {tab === "Plan" &&
        org
          .filter(
            (p) =>
              p.team === id &&
              p.position !== "G" &&
              plan[p.playerId] === "Scratch",
          )
          .map((p) => <ScratchMove key={p.playerId} d={d} p={p} />)}
      {tab === "Plan" && moves.length > 0 && (
        <NativeBatch
          key={JSON.stringify(moves)}
          d={d}
          batch={moves}
          mode="roster"
        />
      )}
      <div className="tools">
        {Object.entries(targets).map(([key, players]) => (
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
      {(tab === "NHL" || tab === "AHL") && (
        <LinePlan
          version={d.version}
          ahl={tab === "AHL"}
          key={d.version + tab}
          storage={"lines:" + d.version + ":" + tab}
          players={targets[tab].filter((p) => plan[p.playerId] !== "Scratch")}
        />
      )}
      <div className="tools">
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
      <section className="sheet">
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
                "Local assignment",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.offset} className={plan[p.playerId] ? "selected" : ""}>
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
                      <option value="">As saved</option>
                      {p.team === id ? (
                        <>
                          <option value="AHL">Assign to AHL</option>
                          <option value="Scratch">Scratch</option>
                        </>
                      ) : (
                        <option value="NHL">Call up</option>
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
    </main>
  );
}

export function Contracts({ d, open }: Props) {
  const { plan } = usePlan(d);
  const [mode, set] = useState("As saved"),
    [group, filter] = useState("All records"),
    [q, setQ] = useState("");
  if (d.controlledTeam === null)
    return <main>Controlled team unavailable.</main>;
  const changes = mode === "Local plan" ? plan : {};
  const team = d.controlledTeam;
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
  return (
    <main className="work">
      <small>
        {d.slot} / {d.teams[d.controlledTeam]}
      </small>
      <h1>Salary cap & contracts</h1>
      {cards({
        "Salary cap": capEnabled === false ? "Disabled" : cap ? cash(cap) : "—",
        "Est. team hit": hit === null ? "—" : cash(hit),
        "Est. cap space":
          cap && capEnabled && hit !== null ? cash(cap - hit) : "—",
        "Expiring contracts": players.filter((p) => p.term === 1).length,
      })}
      <p className="notice">
        Exact cap space unavailable. Estimates exclude retention, buyouts and
        daily accrual. Assigned one-way contracts count above{" "}
        {minimum ? cash(minimum + 375000) : "the relief threshold"}.
      </p>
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
      <p>
        Only signed organization contracts count toward totals. Affiliate only means the player is on the farm team without matching NHL ownership. Two-way pay does not establish waiver eligibility. Annual salary commitments assume flat pay through the stored term.
        Future extensions and new deals are excluded. Only the hit column
        applies roster relief.
      </p>
      <section className="sheet">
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
            {rows.map((p) => {
              const counted = category(p) === "Signed";
              const h = counted ? charge(p, d, changes) : null;
              return (
                <tr key={p.offset}>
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
              <th>Visible salaries</th>
              <th />
              <th />
              {years.map((i) => (
                <th key={i}>{total(i)}</th>
              ))}
            </tr>
          </tfoot>
        </table>
      </section>
      <p>
        Gold marks the final year of the current term. Free agency class is
        unverified.
      </p>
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
      if (split === "Last 5") played = played.slice(-5);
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
  return (
    <>
      <div className="tools">
        <Filters
          label="Team split"
          values={["All games", "Home", "Away", "Last 5"]}
          value={split}
          set={set}
        />
        <p>
          NHL regular season · calculated from final scores. Select a team to
          see its skaters.
        </p>
      </div>
      <section className="sheet">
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
            {rows.map(({ team, values }) => (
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
    </>
  );
}
