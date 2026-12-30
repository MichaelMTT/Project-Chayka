import { atPosition, listedPositions } from "../franchise/positions.mts";
import { PositionPick, usePosition } from "../ui/PositionTable";
import { useEffect, useMemo, useState } from "react";
import { Reports } from "../analytics/charts";
import { clubName, clubOf, seasonLabel, shortDate } from "../franchise/core.mts";
import { num, percent, savePct, share } from "../franchise/records.mts";
import { listGames } from "../franchise/storage.mts";
import type { Archive, League, Player, SeasonLine } from "../franchise/types.mts";
import { advancedCols, ClubCell, clubCol, goalieCols, nameCol } from "../ui/bits";
import { Top } from "../ui/Layout";
import { Empty, Pick, Tabs } from "../ui/parts";
import { fail, replayGame, useTab } from "../ui/store";
import { leagueValues, type Value } from "../analytics/value.mts";
import { Table, type Col } from "../ui/Table";
import { tabsOf } from "../ui/pages.mts";
import { Leaders } from "./League";
import { useFinishedGame } from "./GamePage";

const tabs = tabsOf.Statistics;
type R = { p: Player; s: SeasonLine };
export function Statistics({ l }: { l: League }) {
  const [tab, setTab] = useTab("Statistics", tabs);
  const pos = usePosition("Statistics " + tab);
  const [club, setClub] = useState(l.user);
  // A club has two goalies, so theirs are compared across the league first.
  const [goalieClub, setGoalieClub] = useState("");
  const by = tab === "Goalies" ? goalieClub : club;
  const [least, setLeast] = useState("5");
  const stats = l.phase === "Playoffs" ? { ...l.stats } : l.stats;
  const rows = useMemo(
    () =>
      Object.entries(stats)
        .map(([id, s]): R => ({ p: l.players[id], s }))
        .filter((r) => r.p && (!by || r.p.clubId === by) && r.s.gp >= +least),
    [l, by, least],
  );
  const filter = (
    <div className="fx-actions">
      <Pick
        label="Club"
        value={by}
        list={["", ...l.clubs.map((c) => c.id)]}
        names={{ "": "All clubs", ...Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)])) }}
        onChange={tab === "Goalies" ? setGoalieClub : setClub}
      />
      <Pick
        label="Games played"
        value={least}
        list={["1", "5", "20", "40"]}
        names={{ 1: "1 or more", 5: "5 or more", 20: "20 or more", 40: "40 or more" }}
        onChange={setLeast}
      />
      {tab !== "Goalies" && (
        <PositionPick {...pos} skaters={tab === "Skaters"} omitGoalies={tab === "Skaters"} />
      )}
      <span className="fx-muted">{seasonLabel(l.season)} regular season</span>
    </div>
  );
  return (
    <main className="work fx-page">
      <Top
        title="Statistics"
        tabs={<Tabs label="Statistics" list={tabs} value={tab} onChange={setTab} />}
      />
      {tab === "Leaders" && <Leaders l={l} />}
      {tab === "Games" && <Games l={l} />}
      {tab === "Value" && (
        <div className="fx-fill">
          {filter}
          <ValueTable l={l} rows={rows.filter((r) => atPosition(r.p, pos.value))} />
        </div>
      )}
      {tab === "Skaters" && (
        <div className="fx-fill">
          {filter}
          <Table<R>
            wide
            label="Advanced player statistics"
            rows={rows.filter((r) => r.p.position !== "G" && atPosition(r.p, pos.value))}
            id={(r) => r.p.id}
            sort={{ key: "p60", dir: -1 }}
            empty="Nobody has played enough games yet."
            cols={[
              nameCol(l),
              clubCol(l),
              { key: "pos", label: "Pos", text: true, value: (r) => listedPositions(r.p) },
              ...advancedCols<R>(),
            ]}
          />
        </div>
      )}
      {tab === "Goalies" && (
        <div className="fx-fill">
          {filter}
          <Table<R>
            label="Advanced goalie statistics"
            rows={rows.filter((r) => r.p.position === "G")}
            id={(r) => r.p.id}
            sort={{ key: "gsax", dir: -1 }}
            empty="Nobody has played enough games yet."
            cols={[nameCol(l), clubCol(l), ...goalieCols<R>()]}
          />
        </div>
      )}
      {tab === "Clubs" && <Clubs l={l} />}
    </main>
  );
}
/** Goals and wins above replacement, part by part */
function ValueTable({ l, rows }: { l: League; rows: R[] }) {
  const { values, perWin } = leagueValues(l);
  type V = R & { v: Value };
  const list = rows.flatMap((r): V[] => {
    const v = values.get(r.p.id);
    return v ? [{ ...r, v }] : [];
  });
  const part = (key: keyof Value["parts"], label: string, title: string): Col<V> => ({
    key,
    label,
    title,
    value: (r) => r.v.parts[key],
    show: (r) => num(r.v.parts[key], 1),
  });
  return (
    <>
      <p className="fx-muted">
        An estimate of the goals a player added over a replacement from the affiliate, from ice time
        and events only. It does not read ratings. {perWin.toFixed(1)} goals are worth one win this
        season. The ± is one standard deviation, so close players cannot be told apart.
      </p>
      <Table<V>
        label="Goals and wins above replacement"
        rows={list}
        id={(r) => r.p.id}
        sort={{ key: "war", dir: -1 }}
        empty="Nobody has played enough games yet."
        cols={[
          nameCol(l),
          clubCol(l),
          { key: "pos", label: "Pos", text: true, value: (r) => listedPositions(r.p) },
          { key: "gp", label: "GP", value: (r) => r.s.gp },
          {
            key: "war",
            label: "WAR",
            title: "Wins above replacement",
            value: (r) => r.v.war,
            show: (r) => (
              <>
                <b>{r.v.war.toFixed(1)}</b> <small>± {(r.v.error / perWin).toFixed(1)}</small>
              </>
            ),
          },
          {
            key: "gar",
            label: "GAR",
            title: "Goals above replacement",
            value: (r) => r.v.gar,
            show: (r) => num(r.v.gar, 1),
          },
          {
            key: "rate",
            label: "GAR/60",
            title: "Goals above replacement per 60 minutes",
            value: (r) => r.v.rate,
            show: (r) => num(r.v.rate, 2),
          },
          part("offence", "Off", "Even-strength offence"),
          part("defence", "Def", "Even-strength defence"),
          part(
            "finishing",
            "Fin",
            "Finishing: goals over expected goals, for small samples in part",
          ),
          part("powerPlay", "PP", "Share of the club's power play"),
          part("penaltyKill", "PK", "Share of the club's penalty kill"),
          part("penalties", "Pen", "Penalties drawn and taken"),
          part("goaltending", "Goal", "Goals saved above expected"),
          {
            key: "time",
            label: "Time",
            title: "What an average player is worth over a replacement in the same ice time",
            value: (r) => r.v.time,
            show: (r) => num(r.v.time, 1),
          },
        ]}
      />
    </>
  );
}
function Games({ l }: { l: League }) {
  const [list, setList] = useState<Archive[] | null>(null);
  const [id, setId] = useState("");
  useEffect(() => {
    listGames(l.id)
      .then((x) =>
        setList(
          x.filter((a) => a.season === l.season).sort((a, b) => b.date.localeCompare(a.date)),
        ),
      )
      .catch((e) => {
        setList([]);
        fail(e);
      });
  }, [l]);
  const chosen = list?.find((a) => a.gameId === id) ?? list?.[0];
  const { match, error } = useFinishedGame(chosen?.gameId ?? null);
  if (!list) return <Empty>Loading your games.</Empty>;
  if (!chosen)
    return (
      <Empty>
        Play or simulate a game with your club to see its shot map, heatmap and passing network.
      </Empty>
    );
  const name = (a: Archive) =>
    `${shortDate(a.date)}: ${a.setup.teams[1].short} ${a.score[1]}, ${a.setup.teams[0].short} ${a.score[0]}`;
  const game = l.schedule.find((g) => g.id === chosen.gameId);
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Game"
          value={chosen.gameId}
          list={list.map((a) => a.gameId)}
          names={Object.fromEntries(list.map((a) => [a.gameId, name(a)]))}
          onChange={setId}
        />
        {game && <button onClick={() => void replayGame(game)}>Watch the game</button>}
      </div>
      {match ? (
        <Reports
          setup={match.setup}
          tape={match.tape}
          events={match.tape.events}
          until={match.tape.end}
        />
      ) : (
        <Empty>{error || "Loading the game."}</Empty>
      )}
    </div>
  );
}
function Clubs({ l }: { l: League }) {
  // Season totals from player lines. On-ice counts are shared by five skaters, so shares still hold.
  const rows = l.clubs.map((c) => {
    const own = Object.entries(l.stats).filter(([id, s]) => s.clubId === c.id && l.players[id]);
    const sum = (
      k:
        | "sog"
        | "attempts"
        | "xg"
        | "g"
        | "onFor"
        | "onAgainst"
        | "onXgFor"
        | "onXgAgainst"
        | "sa"
        | "ga"
        | "hits"
        | "fow"
        | "fol",
    ) =>
      own.reduce<number | null>((n, [, s]) => (n === null || s[k] === null ? null : n + s[k]!), 0);
    const gp = l.schedule.filter(
      (g) => g.result && !g.series && [g.home, g.away].includes(c.id),
    ).length;
    return {
      c,
      gp,
      g: sum("g"),
      xg: sum("xg"),
      sog: sum("sog"),
      sa: sum("sa")!,
      ga: sum("ga")!,
      cf: share(sum("onFor")!, sum("onAgainst")!),
      xgf:
        sum("onXgFor") === null || sum("onXgAgainst") === null
          ? null
          : share(sum("onXgFor")!, sum("onXgAgainst")!),
      fo: share(sum("fow")!, sum("fol")!),
    };
  });
  type C = (typeof rows)[number];
  const per = (v: number | null, r: C) => (v === null || !r.gp ? null : v / r.gp);
  return (
    <Table<C>
      label="Club analytics"
      rows={rows}
      id={(r) => r.c.id}
      sort={{ key: "xgf", dir: -1 }}
      selected={(r) => r.c.id === l.user}
      cols={[
        {
          key: "club",
          label: "Club",
          text: true,
          value: (r) => clubName(clubOf(l, r.c.id)),
          show: (r) => <ClubCell l={l} id={r.c.id} full />,
        },
        { key: "gp", label: "GP", value: (r) => r.gp },
        { key: "gpg", label: "G/GP", value: (r) => per(r.g, r), show: (r) => num(per(r.g, r), 2) },
        {
          key: "xgpg",
          label: "xG/GP",
          value: (r) => per(r.xg, r),
          show: (r) => num(per(r.xg, r), 2),
        },
        {
          key: "spg",
          label: "S/GP",
          value: (r) => per(r.sog, r),
          show: (r) => num(per(r.sog, r), 1),
        },
        {
          key: "sapg",
          label: "SA/GP",
          value: (r) => per(r.sa, r),
          show: (r) => num(per(r.sa, r), 1),
        },
        {
          key: "cf",
          label: "CF%",
          title: "Share of shot attempts, even strength",
          value: (r) => r.cf,
          show: (r) => percent(r.cf),
        },
        {
          key: "xgf",
          label: "xGF%",
          title: "Share of expected goals, even strength",
          value: (r) => r.xgf,
          show: (r) => percent(r.xgf),
        },
        { key: "sv", label: "SV%", value: (r) => savePct(r), show: (r) => percent(savePct(r)) },
        { key: "fo", label: "FO%", value: (r) => r.fo, show: (r) => percent(r.fo) },
      ]}
    />
  );
}
