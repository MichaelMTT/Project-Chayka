import { atPosition, listedPositions } from "../franchise/positions.mts";
import { PositionPick, usePosition } from "../ui/PositionTable";
import { useMemo, useState } from "react";
import { clubName, clubOf, longDate, seasonLabel } from "../franchise/core.mts";
import { affiliateTable } from "../franchise/affiliate.mts";
import { conferenceOf, recordText, standings, type Row } from "../franchise/records.mts";
import { roundName } from "../franchise/season.mts";
import { finishText, otherColumns } from "../franchise/eras.mts";
import type { League, Player, SeasonLine } from "../franchise/types.mts";
import { clubCol, ClubCell, goalieCols, nameCol, skaterCols } from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { openClub, openSeries, seriesKey, useFranchise, useTab } from "../ui/store";
import { tabsOf } from "../ui/pages.mts";
import { Table, type Col } from "../ui/Table";
import { Players as ClubPlayers } from "./ClubPlayers";
import { World } from "./World";
import { Cup } from "./Cup";
import { Awards } from "./Awards";
import { History } from "./History";
import { SeriesPage } from "./SeriesPage";

const tabs = tabsOf.League;
export function LeaguePage({ l }: { l: League }) {
  const [tab, setTab] = useTab("League", tabs);
  return (
    <main className="work fx-page">
      <Top
        title={l.config.name}
        tabs={<Tabs label="League" list={tabs} value={tab} onChange={setTab} />}
      />
      {tab === "Standings" && <Standings l={l} />}
      {tab === "Playoffs" && <Playoffs l={l} />}
      {tab === "Awards" && <Awards l={l} />}
      {tab === "Other leagues" && <OtherLeagues l={l} />}
      {tab === "Clubs" && <ClubPlayers l={l} />}
      {tab === "History" && <History l={l} />}
    </main>
  );
}
/** Everything played outside the user's own league */
function OtherLeagues({ l }: { l: League }) {
  const [tab, setTab] = useTab("Other leagues", tabsOf["Other leagues"]);
  return (
    <div className="fx-fill">
      <Tabs label="Other leagues" list={tabsOf["Other leagues"]} value={tab} onChange={setTab} />
      {tab === "Prospect leagues" && <World l={l} />}
      {tab === "World juniors" && <Cup l={l} />}
      {tab === "Affiliate league" && <Affiliates l={l} />}
    </div>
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
        <Crest club={clubOf(l, r.clubId)} size={32} />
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
  // Two or four tables beside each other show what decides a place. The whole league shows the rest.
  const less = by === "League" ? [] : ["gf", "ga", "home", "away", "pct", "rw"];
  const across = Math.min(2, names.length);
  return (
    <div className="fx-fill">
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
      <Grid
        cols={`repeat(${across},minmax(0,1fr))`}
        rows={`repeat(${Math.ceil(names.length / across)},minmax(0,1fr))`}
      >
        {names.map((name) => (
          <Panel key={name} title={name || undefined} label={name || "League"}>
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
              cut={by === "Conference" ? (r) => r.rank === l.config.playoffClubs / 2 : undefined}
              cols={cols(l).filter((c) => !less.includes(c.key))}
            />
          </Panel>
        ))}
      </Grid>
    </div>
  );
}
function Playoffs({ l }: { l: League }) {
  const id = useFranchise((s) => s.tab[seriesKey]);
  const s = l.series.find((x) => x.id === id);
  return s ? <SeriesPage key={s.id} l={l} s={s} /> : <Bracket l={l} />;
}
function Bracket({ l }: { l: League }) {
  const rounds = [...new Set(l.series.map((s) => s.round))];
  const cut = l.config.playoffClubs / 2;
  if (!rounds.length)
    return (
      <div className="fx-fill">
        <p className="fx-muted">If the season ended today</p>
        <Grid cols="repeat(auto-fit,minmax(20rem,1fr))">
          {[...new Set(l.clubs.map((c) => c.conference))].map((name) => {
            const all = conferenceOf(l, name),
              seeds = all.slice(0, cut);
            return (
              <Panel key={name} title={name}>
                <div className="fx-fill fx-projected">
                  {seeds.slice(0, cut / 2).map((r, i) => (
                    <div key={r.clubId} className="fx-series">
                      {[r, seeds[cut - 1 - i]].map((x) => (
                        <div key={x.clubId}>
                          <ClubCell l={l} id={x.clubId} full />
                          <span className="fx-muted">
                            {recordText(x)}, {x.pts} points
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <h3>Closest to a place</h3>
                  <ul className="fx-list">
                    {all.slice(cut, cut + 3).map((x) => (
                      <li key={x.clubId}>
                        <ClubCell l={l} id={x.clubId} full />
                        <span>
                          {x.pts} points, {seeds.at(-1)!.pts - x.pts} behind
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>
            );
          })}
        </Grid>
      </div>
    );
  const total = Math.log2(l.config.playoffClubs);
  const over = l.history.find((h) => h.year === l.season);
  return (
    <div className="fx-fill fx-bracket">
      {Array.from({ length: total }, (_, k) => k + 1).map((n) => {
        const list = l.series.filter((s) => s.round === n);
        return (
          <section key={n}>
            <h2>{roundName(l, n)}</h2>
            <div>
              {Array.from({ length: l.config.playoffClubs / 2 ** n }, (_, k) => {
                const s = list[k];
                const Box = s ? "button" : "div";
                return (
                  <Box
                    key={k}
                    className="fx-series"
                    data-mine={s?.clubs.includes(l.user) || undefined}
                    onClick={s && (() => openSeries(s.id))}
                  >
                    {[0, 1].map((i) => {
                      const id = s?.clubs[i];
                      return id ? (
                        <span key={i} data-lost={(s.winner && s.winner !== id) || undefined}>
                          <ClubCell l={l} id={id} />
                          <b>{s.wins[i]}</b>
                        </span>
                      ) : (
                        <span key={i} className="fx-muted">
                          To be decided
                        </span>
                      );
                    })}
                  </Box>
                );
              })}
            </div>
          </section>
        );
      })}
      {over && (
        <button className="fx-bracket-cup" onClick={() => openClub(over.champion)}>
          <Crest club={clubOf(l, over.champion)} size={64} />
          <span>
            <strong>{clubName(clubOf(l, over.champion))}</strong>
            <small>Champions</small>
          </span>
        </button>
      )}
    </div>
  );
}
export function Leaders({ l }: { l: League }) {
  const seasons = [l.season, ...l.history.map((h) => h.year).filter((y) => y !== l.season)];
  const [year, setYear] = useState(String(l.season));
  const pos = usePosition("League stats");
  const kind = pos.value === "G" ? "Goalies" : "Skaters";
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
    <div className="fx-fill">
      <div className="fx-actions">
        <PositionPick {...pos} skaters={kind === "Skaters"} />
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
        rows={rows.filter((r) => atPosition(r.p, pos.value))}
        id={(r) => r.p.id}
        sort={{ key: kind === "Goalies" ? "gp" : "pts", dir: -1 }}
        selected={(r) => r.p.clubId === l.user && !club}
        empty="No games in this selection."
        cols={[
          nameCol(l),
          clubCol(l),
          { key: "pos", label: "Pos", text: true, value: (r) => listedPositions(r.p) },
          ...(kind === "Goalies" ? goalieCols<R>() : skaterCols<R>()),
        ]}
      />
    </div>
  );
}
function Affiliates({ l }: { l: League }) {
  const pos = usePosition("Affiliate stats");
  const kind = pos.value === "G" ? "Goalies" : "Skaters";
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
    <div className="fx-fill">
      <p className="fx-muted">
        Affiliates play {mine.length} games on the same engine. Clubs fill empty spots with players
        on tryouts, who are not listed here. Nobody gets hurt in these games.
      </p>
      <div className="fx-actions">
        <PositionPick {...pos} skaters={kind === "Skaters"} />
        <label className="fx-check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Every
          club
        </label>
      </div>
      <Grid cols="minmax(0,1.5fr) minmax(0,1fr)">
        <Table<R>
          label="Affiliate statistics"
          rows={rows.filter((r) => atPosition(r.p, pos.value))}
          id={(r) => r.p.id}
          sort={{ key: kind === "Goalies" ? "gp" : "pts", dir: -1 }}
          empty="No affiliate games in this selection."
          cols={[
            nameCol(l),
            clubCol(l),
            { key: "pos", label: "Pos", text: true, value: (r) => listedPositions(r.p) },
            ...(kind === "Goalies"
              ? goalieCols<R>()
              : skaterCols<R>().filter((c) => !["sp", "xg", "blocks", "drawn"].includes(c.key))),
          ]}
        />
        <Grid rows="minmax(0,1fr) minmax(0,1.5fr)">
          <Panel title="Your affiliate's games">
            <ul className="fx-list fx-spread">
              {mine.slice(from, from + 10).map((g) => (
                <li key={g.id}>
                  <span>{longDate(g.date)}</span>
                  <Crest club={clubOf(l, g.away)} size={28} />
                  <Crest club={clubOf(l, g.home)} size={28} />
                  <span>
                    {clubOf(l, g.away).short} at {clubOf(l, g.home).short}
                    {g.score &&
                      `, ${g.score[1]}-${g.score[0]}${g.finish === "REG" ? "" : ` (${finishText(g.finish!)})`}`}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Affiliate standings">
            <Table
              label="Affiliate standings"
              rows={affiliateTable(l).map((r, i) => ({ ...r, rank: i + 1 }))}
              id={(r) => r.clubId}
              selected={(r) => r.clubId === l.user}
              cols={cols(l).filter((c) =>
                ["rank", "club", "gp", "w", "l", "otl", "t", "pts"].includes(c.key),
              )}
            />
          </Panel>
        </Grid>
      </Grid>
    </div>
  );
}
