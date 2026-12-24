import { useEffect, useMemo, useState } from "react";
import { Reports } from "../analytics/charts";
import { clubName, clubOf, seasonLabel, shortDate } from "../franchise/core.mts";
import { num, percent, savePct, share } from "../franchise/records.mts";
import { listGames } from "../franchise/storage.mts";
import type { Archive, League, Player, SeasonLine } from "../franchise/types.mts";
import { advancedCols, clubCol, goalieCols, nameCol } from "../ui/bits";
import { Empty, Pick, Tabs } from "../ui/parts";
import { fail, replayGame, useTab } from "../ui/store";
import { Table } from "../ui/Table";
import { useFinishedGame } from "./GamePage";

const tabs = ["Games", "Players", "Goalies", "Clubs"] as const;
type R = { p: Player; s: SeasonLine };
export function Analytics({ l }: { l: League }) {
  const [tab, setTab] = useTab("Analytics", tabs);
  const [club, setClub] = useState(l.user);
  const [least, setLeast] = useState("5");
  const stats = l.phase === "Playoffs" ? { ...l.stats } : l.stats;
  const rows = useMemo(
    () =>
      Object.entries(stats)
        .map(([id, s]): R => ({ p: l.players[id], s }))
        .filter((r) => r.p && (!club || r.p.clubId === club) && r.s.gp >= +least),
    [l, club, least],
  );
  const filter = (
    <div className="fx-actions">
      <Pick
        label="Club"
        value={club}
        list={["", ...l.clubs.map((c) => c.id)]}
        names={{ "": "All clubs", ...Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)])) }}
        onChange={setClub}
      />
      <Pick
        label="Games played"
        value={least}
        list={["1", "5", "20", "40"]}
        names={{ 1: "1 or more", 5: "5 or more", 20: "20 or more", 40: "40 or more" }}
        onChange={setLeast}
      />
      <span className="fx-muted">{seasonLabel(l.season)} regular season</span>
    </div>
  );
  return (
    <main className="work fx-page">
      <h1>Analytics</h1>
      <Tabs label="Analytics" list={tabs} value={tab} onChange={setTab} />
      {tab === "Games" && <Games l={l} />}
      {tab === "Players" && (
        <>
          {filter}
          <Table<R>
            label="Advanced player statistics"
            rows={rows.filter((r) => r.p.position !== "G")}
            id={(r) => r.p.id}
            sort={{ key: "p60", dir: -1 }}
            empty="Nobody has played enough games yet."
            cols={[
              nameCol(l),
              clubCol(l),
              { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
              ...advancedCols<R>(),
            ]}
          />
        </>
      )}
      {tab === "Goalies" && (
        <>
          {filter}
          <Table<R>
            label="Advanced goalie statistics"
            rows={rows.filter((r) => r.p.position === "G")}
            id={(r) => r.p.id}
            sort={{ key: "gsax", dir: -1 }}
            empty="Nobody has played enough games yet."
            cols={[nameCol(l), clubCol(l), ...goalieCols<R>()]}
          />
        </>
      )}
      {tab === "Clubs" && <Clubs l={l} />}
    </main>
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
    <>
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
    </>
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
        { key: "club", label: "Club", text: true, value: (r) => clubName(clubOf(l, r.c.id)) },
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
