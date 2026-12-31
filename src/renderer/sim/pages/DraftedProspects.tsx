import { useState } from "react";
import { ageOf, clubName, clubOf, overall, shortDate } from "../franchise/core.mts";
import { byAge, byPosition } from "../franchise/filters.mts";
import { currentTeam } from "../franchise/hockeyWorld.mts";
import { projections } from "../franchise/projections.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { leagueOfTeam, worldLines } from "../franchise/world.mts";
import { observedRate, worldProgress } from "../franchise/worldProgress.mts";
import { nameCol, span, TeamLink } from "../ui/bits";
import { FilterBar, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Tabs } from "../ui/parts";
import { openTeam, openWorld } from "../ui/store";
import { Table, type Col } from "../ui/Table";

type R = { p: Player; at: ReturnType<typeof currentTeam>; now?: WorldLine; before?: WorldLine };
const trend = (l: League, p: Player) => {
  const r = worldProgress(l, p);
  if ("reason" in r) return { word: null, why: r.reason ?? "" };
  if (r.before.gap == null || r.after.gap == null)
    return { word: null, why: "Too few peers of the same age and position to compare." };
  const by = r.after.gap - r.before.gap,
    least = p.position === "G" ? 0.0005 : 0.005;
  return {
    word: by > least ? "Up" : by < -least ? "Down" : "Level",
    why: "Against players of the same age and position in the same league, last season to this one.",
  };
};
/** What the staff see now against what was written down on draft day. Only the user's own picks have that. */
function scouting(l: League, p: Player, range: [number, number]) {
  const day = p.clubId === l.user ? l.scouting.drafted?.[p.id] : undefined;
  if (!day) return null;
  const by = range[0] + range[1] - day[1] - day[2];
  return {
    word: by > 2 ? "Up" : by < -2 ? "Down" : "Level",
    why: `Expected peak ${span([day[1], day[2]])} on ${shortDate(day[0])}, ${span(range)} now.`,
  };
}
const Word = ({ of: t }: { of: { word: string | null; why: string } | null }) => (
  <span
    title={t?.why ?? "No report from draft day."}
    data-trend={t?.word ?? undefined}
    className={t?.word ? "fx-worldtrend" : "fx-muted"}
  >
    {t?.word ?? "Unknown"}
  </span>
);
/** Drafted players without a contract, wherever they play */
export function DraftedProspects({ l }: { l: League }) {
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const goalies = kind === "Goalies";
  const project = projections(l);
  const all: R[] = Object.values(l.players)
    .filter((p) => p.status === "rights" && p.clubId && !p.contract && p.drafted)
    .map((p) => {
      const lines = worldLines(l, p);
      return {
        p,
        at: currentTeam(l, p),
        now: lines.find((s) => s.season === l.season && s.gp),
        before: lines.find((s) => s.season === l.season - 1 && s.gp && leagueOfTeam(s.team)),
      };
    });
  const f = useFilter(
    "Drafted prospects " + kind,
    all.filter((r) => (r.p.position === "G") === goalies),
    {
      search: nameOfRow,
      facets: [
        {
          key: "rights",
          label: "NHL rights",
          any: "All NHL teams",
          usual: l.user,
          choices: l.clubs.map((c) => ({
            id: c.id,
            name: clubName(c),
            fits: (r) => r.p.clubId === c.id,
          })),
        },
        ...(goalies ? [] : [byPosition<R>("skaters")]),
        byAge<R>(l),
      ],
    },
  );
  const rate = (s?: WorldLine) => (s ? observedRate(s, goalies) : null);
  const show = (n: number | null) => (n == null ? "—" : goalies ? threes(n) : n.toFixed(2));
  const grown = (p: Player) => {
    const last = p.growth.at(-1);
    return last ? overall(p) - last.overall : null;
  };
  const cols: Col<R>[] = [
    nameCol(l),
    { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    {
      key: "rights",
      label: "NHL rights",
      text: true,
      value: (r) => clubOf(l, r.p.clubId!).short,
      show: (r) => <TeamLink l={l} id={r.p.clubId} />,
    },
    {
      key: "team",
      label: "Current team",
      text: true,
      value: (r) => r.at?.team,
      show: (r) =>
        r.at ? (
          <span className="fx-worldwhere">
            <button className="fx-name" onClick={() => openTeam(r.at!.team, r.at!.league.id)}>
              {r.at.team}
            </button>
            <button className="fx-name" onClick={() => openWorld(r.at!.league.id)}>
              <small>{r.at.league.name}</small>
            </button>
          </span>
        ) : (
          <span className="fx-muted">Not listed</span>
        ),
    },
    { key: "gp", label: "GP", value: (r) => r.now?.gp },
    ...(goalies
      ? ([{ key: "w", label: "W", value: (r) => r.now?.w }] satisfies Col<R>[])
      : ([
          { key: "g", label: "G", value: (r) => r.now?.g },
          { key: "a", label: "A", value: (r) => r.now?.a },
          {
            key: "pts",
            label: "PTS",
            value: (r) => r.now && r.now.g + r.now.a,
            show: (r) => <b>{r.now ? r.now.g + r.now.a : "—"}</b>,
          },
        ] satisfies Col<R>[])),
    {
      key: "rate",
      label: goalies ? "SV%" : "P/GP",
      title: "This season, in the player's own league",
      value: (r) => rate(r.now),
      show: (r) => show(rate(r.now)),
    },
    {
      key: "last",
      label: "Last season",
      title: "The same number a season before. The league is named when it was another one.",
      value: (r) => rate(r.before),
      show: (r) => (
        <span className="fx-worldwhere">
          {show(rate(r.before))}
          {r.before && r.now && leagueOfTeam(r.before.team) !== leagueOfTeam(r.now.team) && (
            <small className="fx-muted">{leagueOfTeam(r.before.team)?.name}</small>
          )}
        </span>
      ),
    },
    {
      key: "trend",
      label: "Vs peers",
      text: true,
      title: "Production against players of the same age in the same league, year over year",
      value: (r) => trend(l, r.p).word,
      show: (r) => <Word of={trend(l, r.p)} />,
    },
    {
      key: "grown",
      label: "OVR +/-",
      title: "Change in overall since the start of the season",
      value: (r) => grown(r.p),
      show: (r) => {
        const n = grown(r.p);
        return n == null ? "—" : n > 0 ? "+" + n : n;
      },
    },
    {
      key: "scouts",
      label: "Scouts",
      text: true,
      title: "Your staff's expected peak now, against draft day. Known for your own picks.",
      value: (r) => scouting(l, r.p, project(r.p).range)?.word,
      show: (r) => <Word of={scouting(l, r.p, project(r.p).range)} />,
    },
  ];
  return (
    <div className="fx-fill">
      <FilterBar of={f}>
        <Tabs
          label="Player type"
          list={["Skaters", "Goalies"] as const}
          value={kind}
          onChange={setKind}
        />
      </FilterBar>
      <Table<R>
        wide
        key={kind}
        label="Drafted prospects"
        rows={f.rows}
        id={(r) => r.p.id}
        size={25}
        sort={{ key: goalies ? "gp" : "pts", dir: -1 }}
        filter={f.mark}
        empty={<NoneLeft of={f} empty="No drafted players are waiting for a contract." />}
        cols={cols}
      />
      <p className="fx-muted">
        {l.realCompetitions
          ? "This career does not track where unsigned picks play, so their team and statistics are not listed."
          : "Simulated statistics. Leagues differ in strength and length, so points in one do not equal points in another."}
      </p>
    </div>
  );
}
