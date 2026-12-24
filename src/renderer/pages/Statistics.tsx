import { useState } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { LeagueReports, PeerTable } from "../components/LeagueReports";
import { Filters, search } from "../components/PlayerFilters";
import { StatSnapshot } from "../components/StatSnapshot";
import { useTablePages, WorkspaceDialog } from "../components/WorkspacePanels";
import { rates } from "../models/analytics.mjs";
import { categories, fmt, goalie, goalieNote, leagues, matches, skater } from "../models/format";
import type { League, Player, Props } from "../types";
import { TeamHubLink } from "./TeamHub";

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
            <TeamHubLink d={d} team={highlight.s.team} open={open} />
          </section>}
          </div>
        </>
      )}{" "}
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
