import { useState } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { Backdrop, LeaguePicker } from "../components/ClubWall";
import { FitName } from "../components/FitName";
import { decimal, PlayerSpotlight } from "../components/PlayerSpotlight";
import { useSort, type Column } from "../components/SortHeading";
import { TeamSpotlight } from "../components/TeamSpotlight";
import { LeagueReports, PeerTable } from "../components/LeagueReports";
import { Filters, search } from "../components/PlayerFilters";
import { useTablePages, WorkspaceDialog } from "../components/WorkspacePanels";
import { rates } from "../models/analytics.mjs";
import { abbreviation } from "../models/matchStyle";
import { categories, fmt, goalie, goalieNote, leagues, matches, skater } from "../models/format";
import { clubRates, showRate, type RateKey } from "../models/boxScore.mts";
import { useSpotlight } from "../state/spotlight";
import type { League, Player, Props, Stat } from "../types";

export function Statistics({ d, open }: Props) {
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
    .sort((a, b) => (b.s.values.goals ?? 0) - (a.s.values.goals ?? 0) || a.p.name.localeCompare(b.p.name));
  const headingsFor: Column<Row>[] = [
    { key: "name", label: "Player", value: ({ p }) => p.name },
    { key: "team", text: true, label: "Club", value: ({ s }) => d.teams[s.team] },
    ...available.map(([key, label]) => ({ key, label, value: ({ s }: Row) => s.values[key] })),
  ];
  const { rows: sorted, sort, set: order, headings } = useSort(visible, headingsFor, { key: "points", dir: -1 });
  const shown = headings.filter((_, i) => i < 2 || keys.includes(headingsFor[i].key))
    .sort((a, b) => ["name", "team", ...keys].indexOf(String(a.key)) - ["name", "team", ...keys].indexOf(String(b.key)));
  const statsPage = useTablePages(sorted, JSON.stringify([group, league, mode, year, club, position, hand, q, min, sort, keys]));
  const { current, row } = useSpotlight(statsPage.rows, ({ p }) => open(p));
  const pickGroup = (v: string) => { setGroup(v); order({ key: v === "Goalies" ? "wins" : "points", dir: -1 }); };
  const groupFilter = <div className="segmented" role="group" aria-label="Player group">
    {["Skaters", "Goalies", "Teams"].map((v) => <button key={v} aria-pressed={group === v} onClick={() => pickGroup(v)}>{v}</button>)}
  </div>;
  const teamId = club ? Number(club) : null;
  return (
    <main className="work viewport-workspace statistics-page">
      <div className="page-head">
        <div><h1>{group === "Teams" ? "Team statistics" : teamId !== null ? d.teams[teamId] : "Statistics"}</h1></div>
        {group !== "Teams" && <>
          <WorkspaceDialog label="Compare players"><PeerTable
            key={[year, league, mode, group].join("/")}
            d={d} open={open} cols={cols} visible={visible}
            all={all.filter(({ s }) => (s.values.gp ?? 0) >= min)}
          /></WorkspaceDialog>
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
        </>}
        <WorkspaceDialog label="League reports"><LeagueReports d={d} open={open} /></WorkspaceDialog>
        {groupFilter}
      </div>
      {group === "Teams" ? (
        <TeamStats
          d={d}
          open={open}
          select={(t) => {
            setLeague("NHL");
            setMode("Regular");
            pickGroup("Skaters");
            setClub(String(t));
            setQ("");
            setMin(1);
            setYear(String(d.overview.year ?? years[0]));
          }}
        />
      ) : (
        <>
          <div className="tools">
            <LeaguePicker value={league} values={Object.values(leagues)} set={(v) => { setLeague(v); setClub(""); }} />
            <select aria-label="Statistics team" value={club} onChange={(e) => setClub(e.target.value)}>
              <option value="">All clubs</option>
              {teams.map((t) => <option key={t} value={t}>{d.teams[t] ?? t}</option>)}
            </select>
            {!g && <Filters label="Position" names={{ All: "All positions", FWD: "Forwards", D: "Defence" }} values={["All", "FWD", "LW", "C", "RW", "D", "LD", "RD"]} value={position} set={setPosition} />}
            <Filters label="Shoots or catches" names={{ All: "Any hand" }} values={["All", "Left", "Right"]} value={hand} set={setHand} />
            {years.length > 1 && <Filters label="Year" values={years.map(String)} value={year} set={(v) => { setYear(v); setClub(""); }} />}
            <Filters label="Game type" names={{ Regular: "Regular season" }} values={Object.values(categories)} value={mode} set={(v) => { setMode(v); setClub(""); }} />
            {search(q, setQ)}
            <label>Min GP <input type="number" min="0" max="999" value={min} onChange={(e) => setMin(Math.max(0, +e.target.value))} /></label>
            <span title={g ? goalieNote : "Players who changed clubs have a line for each one."}>{visible.length} {g ? "goalies" : "skaters"}</span>
          </div>
          <Leaders rows={visible} goalies={g} sort={sort?.key} order={(key, dir) => order({ key, dir })} />
          <div className="table-stage" data-club={teamId !== null}>
            <div className="stage-table">
              <Backdrop d={d} team={teamId} />
              <section className="sheet viewport-sheet" ref={statsPage.sheet}>
                <table>
                  <thead><tr>{shown}</tr></thead>
                  <tbody>
                    {statsPage.rows.map((item) => (
                      <tr key={item.p.offset + "/" + item.s.team} {...row(item)}>
                        <td><button><Avatar p={item.p} />{item.p.name}</button></td>
                        <td><span className="club-cell" title={d.teams[item.s.team]}><Crest d={d} team={item.s.team} />{abbreviation(d, item.s.team)}</span></td>
                        {cols.map(([k]) => <td key={k} data-sorted={sort?.key === k || undefined}>{fmt(k, item.s.values[k])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!visible.length && <p>{d.statsError ? "Unable to decode statistics." : "No stat lines match. Clear a filter or lower the minimum games."}</p>}
              </section>
              {statsPage.pager}
            </div>
            {current && <PlayerSpotlight d={d} p={current.p} line={current.s} open={open} />}
          </div>
        </>
      )}
    </main>
  );
}

type Row = { p: Player; s: Stat };
const boards: Record<"skaters" | "goalies", [key: string, label: string, dir: 1 | -1][]> = {
  skaters: [["points", "Points", -1], ["goals", "Goals", -1], ["assists", "Assists", -1], ["plus_minus", "Plus-minus", -1], ["shots", "Shots", -1], ["hits", "Hits", -1]],
  goalies: [["wins", "Wins", -1], ["save_pct", "Save %", -1], ["gaa", "Goals against", 1], ["shutouts", "Shutouts", -1], ["saves", "Saves", -1]],
};
/** Who leads each category in the current selection. Selecting one sorts the table by it. */
function Leaders({ rows, goalies, sort, order }: { rows: Row[]; goalies: boolean; sort?: string; order: (key: string, dir: 1 | -1) => void }) {
  if (!rows.length) return null;
  const most = Math.max(...rows.map((r) => r.s.values.gp ?? 0));
  return <div className="leader-rail" role="group" aria-label="Category leaders">{boards[goalies ? "goalies" : "skaters"].map(([key, label, dir]) => {
    const rate = key === "save_pct" || key === "gaa";
    const best = rows.filter((r) => r.s.values[key] != null && (!rate || (r.s.values.gp ?? 0) >= most / 3))
      .reduce<Row | undefined>((top, r) => (!top || (r.s.values[key]! - top.s.values[key]!) * dir < 0 ? r : top), undefined);
    return best && <button key={key} aria-pressed={sort === key} onClick={() => order(key, dir)}>
      <Avatar p={best.p} /><span><small>{label}</small><FitName name={best.p.name} /></span><b>{decimal(key, best.s.values[key])}</b>
    </button>;
  })}</div>;
}

function TeamStats({ d, open, select }: { d: League; open: (p: Player) => void; select: (id: number) => void }) {
  const [split, set] = useState("All games");
  const { records, games } = d.overview.season;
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
        pts = 2 * wins + otl,
        rates = clubRates(played, team);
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
        ...Object.fromEntries(Object.entries(rateColumns).map(([k, key]) => [k, rates[key]])),
      };
      return { team, values };
    });
  const columns: Column<(typeof rows)[number]>[] = [
    { key: "Team", label: "Team", value: (r) => d.teams[r.team] },
    ...["GP", "W", "L", "OTL", "PTS", "P%", "GF", "GA", "DIFF", ...Object.keys(rateColumns)].map((key) => ({
      key, label: key, title: titles[key], value: (r: (typeof rows)[number]) => r.values[key],
    })),
  ];
  const { rows: sorted, sort, headings } = useSort(rows, columns, { key: "PTS", dir: -1 });
  const teamPage = useTablePages(sorted, JSON.stringify([split, sort]));
  const { current, row } = useSpotlight(teamPage.rows, ({ team }) => select(team));
  return (
    <>
      <div className="tools">
        <div className="segmented" role="group" aria-label="Team split">
          {["All games", "Home", "Away", "Last 5", "Last 10"].map((v) => <button key={v} aria-pressed={split === v} onClick={() => set(v)}>{v}</button>)}
        </div>
        <span>NHL regular season. Select a club to see its skaters.</span>
      </div>
      <div className="table-stage">
        <div className="stage-table">
          <section className="sheet viewport-sheet" ref={teamPage.sheet}>
            <table>
              <thead><tr>{headings}</tr></thead>
              <tbody>
                {teamPage.rows.map((item) => (
                  <tr key={item.team} {...row(item)} data-own={item.team === d.controlledTeam || undefined}>
                    <td><button className="club-cell"><Crest d={d} team={item.team} />{d.teams[item.team]}</button></td>
                    {columns.slice(1).map(({ key: k }) => {
                      const v = item.values[k];
                      return <td key={k} data-sorted={sort?.key === k || undefined}>{v === null ? "—" : k === "P%" ? v.toFixed(1) + "%" : rateColumns[k] ? showRate(rateColumns[k], v) : v}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p>Verified team results unavailable.</p>}
          </section>
          {teamPage.pager}
        </div>
        {current && <TeamSpotlight d={d} team={current.team} open={open}>
          <button className="primary" onClick={() => select(current.team)}>Show skaters</button>
        </TeamSpotlight>}
      </div>
    </>
  );
}
const rateColumns: Record<string, RateKey> = { "GF/G": "gf", "GA/G": "ga", "PP%": "pp", "PK%": "pk", "S/G": "shots", "SA/G": "against", "FO%": "faceoffs" };
const titles: Record<string, string> = { "P%": "Share of possible points won", "S/G": "Shots per game", "SA/G": "Shots allowed per game", "FO%": "Faceoffs won" };
