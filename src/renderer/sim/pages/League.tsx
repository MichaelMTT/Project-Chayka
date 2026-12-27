import { useMemo, useState } from "react";
import { clubName, clubOf, longDate, seasonLabel } from "../franchise/core.mts";
import { affiliateTable } from "../franchise/affiliate.mts";
import { conferenceOf, recordText, standings, type Row } from "../franchise/records.mts";
import { roundName } from "../franchise/season.mts";
import { finishText, otherColumns } from "../franchise/eras.mts";
import type { League, Player, SeasonLine } from "../franchise/types.mts";
import { clubCol, ClubCell, goalieCols, nameCol, skaterCols } from "../ui/bits";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { openClub, openPlayer, useFranchise, useTab } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { Players as ClubPlayers } from "./ClubPlayers";
import { World } from "./World";
import { Cup } from "./Cup";

const tabs = [
  "Standings",
  "Playoffs",
  "Statistics",
  "Affiliates",
  "Prospects",
  "World juniors",
  "Clubs",
  "History",
] as const;
export function LeaguePage({ l }: { l: League }) {
  const [tab, setTab] = useTab("League", tabs);
  return (
    <main className="work fx-page">
      <h1>{l.config.name}</h1>
      <Tabs label="League" list={tabs} value={tab} onChange={setTab} />
      {tab === "Standings" && <Standings l={l} />}
      {tab === "Playoffs" && <Bracket l={l} />}
      {tab === "Statistics" && <Leaders l={l} />}
      {tab === "Affiliates" && <Affiliates l={l} />}
      {tab === "Prospects" && <World l={l} />}
      {tab === "World juniors" && <Cup l={l} />}
      {tab === "Clubs" && <ClubPlayers l={l} />}
      {tab === "History" && <History l={l} />}
    </main>
  );
}
const cols = (l: League): Col<Row & { rank: number }>[] => [
  { key: "rank", label: "#", value: (r) => -r.rank, show: (r) => r.rank },
  {
    key: "club",
    label: "Club",
    text: true,
    value: (r) => clubName(clubOf(l, r.clubId)),
    show: (r) => (
      <span className="fx-club">
        <Crest club={clubOf(l, r.clubId)} size={22} />
        <button className="fx-name" onClick={() => openClub(r.clubId)}>
          {clubName(clubOf(l, r.clubId))}
        </button>
      </span>
    ),
  },
  { key: "gp", label: "GP", value: (r) => r.gp },
  { key: "w", label: "W", value: (r) => r.w },
  { key: "l", label: "L", value: (r) => r.l },
  ...otherColumns(l.config).map(({ key, label }) => ({
    key,
    label,
    value: (r: Row) => r[key] ?? 0,
  })),
  { key: "pts", label: "PTS", value: (r) => r.pts, show: (r) => <b>{r.pts}</b> },
  {
    key: "pct",
    label: "P%",
    title: "Share of possible points",
    value: (r) => (r.gp ? r.pts / r.gp / 2 : 0),
    show: (r) => (r.gp ? (r.pts / r.gp / 2).toFixed(3).replace(/^0/, "") : "—"),
  },
  { key: "rw", label: "RW", title: "Regulation wins", value: (r) => r.rw },
  { key: "gf", label: "GF", value: (r) => r.gf },
  { key: "ga", label: "GA", value: (r) => r.ga },
  {
    key: "diff",
    label: "Diff",
    value: (r) => r.gf - r.ga,
    show: (r) => (r.gf > r.ga ? "+" : "") + (r.gf - r.ga),
  },
  { key: "home", label: "Home", value: (r) => r.home[0], show: (r) => r.home.join("-") },
  { key: "away", label: "Away", value: (r) => r.away[0], show: (r) => r.away.join("-") },
  {
    key: "l10",
    label: "Last 10",
    value: (r) => r.form.slice(-10).filter((x) => x === "W").length,
    show: (r) =>
      ["W", "L", ...otherColumns(l.config).map((c) => (c.key === "t" ? "T" : "OT"))]
        .map((k) => r.form.slice(-10).filter((x) => x === k).length)
        .join("-"),
  },
];
function Standings({ l }: { l: League }) {
  const [by, setBy] = useState<"Conference" | "Division" | "League">("Conference");
  const all = useMemo(() => standings(l), [l]);
  const names =
    by === "League"
      ? [""]
      : [...new Set(l.clubs.map((c) => (by === "Division" ? c.division : c.conference)))];
  return (
    <>
      <div className="fx-actions">
        <Pick
          label="Group by"
          value={by}
          list={["Conference", "Division", "League"] as const}
          onChange={setBy}
        />
        <span className="fx-muted">
          The top {l.config.playoffClubs / 2} in each conference reach the playoffs.
        </span>
      </div>
      {names.map((name) => (
        <section key={name}>
          {name && <h2>{name}</h2>}
          <Table
            label={name || "League"}
            rows={all
              .filter(
                (r) =>
                  !name ||
                  [clubOf(l, r.clubId).division, clubOf(l, r.clubId).conference].includes(name),
              )
              .map((r, i) => ({ ...r, rank: i + 1 }))}
            id={(r) => r.clubId}
            selected={(r) => r.clubId === l.user}
            cols={cols(l)}
          />
        </section>
      ))}
    </>
  );
}
function Bracket({ l }: { l: League }) {
  const rounds = [...new Set(l.series.map((s) => s.round))];
  const cut = l.config.playoffClubs / 2;
  if (!rounds.length)
    return (
      <>
        <p className="fx-muted">If the season ended today</p>
        <div className="fx-columns">
          {[...new Set(l.clubs.map((c) => c.conference))].map((name) => {
            const seeds = conferenceOf(l, name).slice(0, cut);
            return (
              <section key={name}>
                <h2>{name}</h2>
                {seeds.slice(0, cut / 2).map((r, i) => (
                  <div key={r.clubId} className="fx-series">
                    {[r, seeds[cut - 1 - i]].map((x) => (
                      <div key={x.clubId}>
                        <ClubCell l={l} id={x.clubId} />
                        <span className="fx-muted">
                          {recordText(x)}, {x.pts} points
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </>
    );
  const total = Math.log2(l.config.playoffClubs);
  return (
    <div className="fx-bracket">
      {Array.from({ length: total }, (_, k) => k + 1).map((n) => {
        const list = l.series.filter((s) => s.round === n);
        return (
          <section key={n}>
            <h2>{roundName(l, n)}</h2>
            <div>
              {Array.from({ length: l.config.playoffClubs / 2 ** n }, (_, k) => {
                const s = list[k];
                return (
                  <div
                    key={k}
                    className="fx-series"
                    data-mine={s?.clubs.includes(l.user) || undefined}
                  >
                    {[0, 1].map((i) => {
                      const id = s?.clubs[i];
                      return id ? (
                        <div key={i} data-lost={(s.winner && s.winner !== id) || undefined}>
                          <ClubCell l={l} id={id} />
                          <b>{s.wins[i]}</b>
                        </div>
                      ) : (
                        <div key={i} className="fx-muted">
                          To be decided
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
function Leaders({ l }: { l: League }) {
  const seasons = [l.season, ...l.history.map((h) => h.year).filter((y) => y !== l.season)];
  const [year, setYear] = useState(String(l.season));
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const [part, setPart] = useState<"Regular season" | "Playoffs">("Regular season");
  const [club, setClub] = useState("");
  type R = { p: Player; s: SeasonLine };
  const rows = useMemo(() => {
    const playoffs = part === "Playoffs";
    const list: R[] = Object.values(l.players).flatMap((p) => {
      const now = (playoffs ? l.playoffStats : l.stats)[p.id];
      const s =
        +year === l.season && now
          ? now
          : p.career.find((x) => x.season === +year && x.playoffs === playoffs);
      return s ? [{ p, s }] : [];
    });
    return list.filter(
      (r) => (r.p.position === "G") === (kind === "Goalies") && (!club || r.s.clubId === club),
    );
  }, [l, year, kind, part, club]);
  return (
    <>
      <div className="fx-actions">
        <Tabs
          label="Player type"
          list={["Skaters", "Goalies"] as const}
          value={kind}
          onChange={setKind}
        />
        <Pick
          label="Season"
          value={year}
          list={seasons.map(String)}
          names={Object.fromEntries(seasons.map((y) => [y, seasonLabel(y)]))}
          onChange={setYear}
        />
        <Pick
          label="Games"
          value={part}
          list={["Regular season", "Playoffs"] as const}
          onChange={setPart}
        />
        <Pick
          label="Club"
          value={club}
          list={["", ...l.clubs.map((c) => c.id)]}
          names={{
            "": "All clubs",
            ...Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)])),
          }}
          onChange={setClub}
        />
      </div>
      {+year !== l.season && (
        <p className="fx-muted">
          Players who have retired since are not listed. The game keeps their career totals, not
          each season.
        </p>
      )}
      <Table<R>
        key={kind}
        label="Statistics"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: kind === "Goalies" ? "gp" : "pts", dir: -1 }}
        selected={(r) => r.p.clubId === l.user && !club}
        empty="No games in this selection."
        cols={[
          nameCol(l),
          clubCol(l),
          { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
          ...(kind === "Goalies" ? goalieCols<R>() : skaterCols<R>()),
        ]}
      />
    </>
  );
}
function Affiliates({ l }: { l: League }) {
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const [all, setAll] = useState(false);
  type R = { p: Player; s: SeasonLine };
  const { schedule } = l.affiliate;
  if (!schedule.length)
    return <Empty>Affiliates start playing in the next season of this career.</Empty>;
  const rows: R[] = Object.entries(l.affiliate.stats)
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter(
      (r) =>
        r.p && (r.p.position === "G") === (kind === "Goalies") && (all || r.s.clubId === l.user),
    );
  const mine = schedule.filter((g) => [g.home, g.away].includes(l.user));
  const at = mine.findIndex((g) => !g.score),
    from = Math.max(0, (at < 0 ? mine.length : at) - 5);
  return (
    <>
      <p className="fx-muted">
        Affiliates play {mine.length} games on the same engine. Clubs fill empty spots with players
        on tryouts, who are not listed here. Nobody gets hurt in these games.
      </p>
      <div className="fx-actions">
        <Tabs
          label="Player type"
          list={["Skaters", "Goalies"] as const}
          value={kind}
          onChange={setKind}
        />
        <label className="fx-check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Every
          club
        </label>
      </div>
      <Table<R>
        label="Affiliate statistics"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: kind === "Goalies" ? "gp" : "pts", dir: -1 }}
        empty="No affiliate games yet."
        cols={[
          nameCol(l),
          clubCol(l),
          { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
          ...(kind === "Goalies" ? goalieCols<R>() : skaterCols<R>()),
        ]}
      />
      <section>
        <h2>Your affiliate's games</h2>
        <ul className="fx-list">
          {mine.slice(from, from + 10).map((g) => (
            <li key={g.id}>
              <span>{longDate(g.date)}</span>
              <span>
                {clubOf(l, g.away).short} at {clubOf(l, g.home).short}
                {g.score &&
                  `, ${g.score[1]}-${g.score[0]}${g.finish === "REG" ? "" : ` (${finishText(g.finish!)})`}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Affiliate standings</h2>
        <Table
          label="Affiliate standings"
          rows={affiliateTable(l).map((r, i) => ({ ...r, rank: i + 1 }))}
          id={(r) => r.clubId}
          selected={(r) => r.clubId === l.user}
          cols={cols(l)}
        />
      </section>
    </>
  );
}
function History({ l }: { l: League }) {
  if (!l.history.length)
    return <Empty>Champions and awards appear here after the first season.</Empty>;
  return (
    <div className="fx-history">
      {l.history.map((h) => (
        <section key={h.year}>
          <h2>{seasonLabel(h.year)}</h2>
          <div className="fx-champion">
            <Crest club={clubOf(l, h.champion)} size={64} />
            <div>
              <strong>{clubName(clubOf(l, h.champion))}</strong>
              <span>Champions. Beat {clubName(clubOf(l, h.runnerUp))}</span>
              <span className="fx-muted">
                Best record: {clubName(clubOf(l, h.best.clubId))}, {h.best.pts} points
              </span>
            </div>
          </div>
          <table className="fx-table">
            <tbody>
              {h.awards.map((a) => (
                <tr key={a.name}>
                  <td>{a.name}</td>
                  <td data-text>
                    {l.players[a.playerId] ? (
                      <button className="fx-name" onClick={() => openPlayer(a.playerId)}>
                        {l.players[a.playerId].name}
                      </button>
                    ) : (
                      "Retired player"
                    )}
                  </td>
                  <td>{a.value}</td>
                </tr>
              ))}
              {h.standings
                .filter((r) => r.clubId === l.user)
                .map((r) => (
                  <tr key="own">
                    <td>Your club</td>
                    <td data-text>
                      {recordText(r)}, {r.pts} points
                    </td>
                    <td>#{h.standings.indexOf(r) + 1}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
