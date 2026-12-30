import { useState } from "react";
import { ageOf, clubOf, seasonLabel } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import {
  leagueOf,
  leagueOfTeam,
  teamOf,
  worldLines,
  worldTable,
  inWorld,
  type WorldStanding,
} from "../franchise/world.mts";
import { worldLeagues } from "../franchise/worldClubs.mts";
import { ClubCell, nameCol, Team } from "../ui/bits";
import { keep, openWorld, teamKey, useFranchise, worldKey } from "../ui/store";
import { WorldClub } from "./WorldClub";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Pick, Tabs } from "../ui/parts";
import { byAge, byPosition } from "../franchise/filters.mts";
import { FilterBar, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Table, type Col } from "../ui/Table";

type R = { p: Player; s: WorldLine };
export const rate = (s: WorldLine) => (s.sa ? 1 - (s.ga ?? 0) / s.sa : null);
export const pts = (s: WorldLine) => s.g + s.a;
/** Who can still sign or draft him */
export const claim = (l: League, p: Player) =>
  p.status === "pool" ? "Draft " + (l.season + 1) : p.clubId ? clubOf(l, p.clubId).short : "Free";
const standing: Col<WorldStanding & { rank: number }>[] = [
  { key: "rank", label: "#", value: (r) => -r.rank, show: (r) => r.rank },
  {
    key: "team",
    label: "Club",
    text: true,
    value: (r) => r.team,
    show: (r) => <Team name={r.team} />,
  },
  { key: "gp", label: "GP", value: (r) => r.gp },
  { key: "w", label: "W", value: (r) => r.w },
  { key: "l", label: "L", value: (r) => r.l },
  { key: "otl", label: "OTL", value: (r) => r.otl },
  { key: "pts", label: "PTS", value: (r) => r.pts, show: (r) => <b>{r.pts}</b> },
  { key: "gf", label: "GF", value: (r) => r.gf },
  { key: "ga", label: "GA", value: (r) => r.ga },
];
/** The leagues prospects play in, with every prospect's season */
export function World({ l }: { l: League }) {
  const name = useFranchise((s) => s.tab[worldKey]) ?? "All leagues",
    team = useFranchise((s) => s.tab[teamKey]);
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const league = worldLeagues.find((w) => w.name === name);
  const rows: R[] = Object.entries(l.world?.stats ?? {})
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter(
      ({ p, s }) =>
        p &&
        (p.position === "G") === (kind === "Goalies") &&
        (!league || league.clubs.includes(s.team)),
    );
  const f = useFilter("Other leagues " + kind, rows, {
    search: nameOfRow,
    facets: [...(kind === "Goalies" ? [] : [byPosition<R>("skaters")]), byAge<R>(l)],
    quick: [
      {
        key: "draft",
        name: "Draft prospects",
        title: "Can be drafted next",
        fits: (r) => r.p.status === "pool",
      },
      {
        key: "yours",
        name: "Your picks",
        title: "You hold their rights",
        fits: (r) => r.p.status === "rights" && r.p.clubId === l.user,
      },
    ],
  });
  if (team && leagueOfTeam(team)) return <WorldClub l={l} team={team} />;
  if (!l.world) return <Empty>Prospect leagues start with the next day you play.</Empty>;
  const cols: Col<R>[] = [
    nameCol(l),
    { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    {
      key: "team",
      label: "Club",
      text: true,
      value: (r) => r.s.team,
      show: (r) => <Team name={r.s.team} />,
    },
    {
      key: "claim",
      label: "Rights",
      text: true,
      value: (r) => claim(l, r.p),
      show: (r) => (r.p.clubId ? <ClubCell l={l} id={r.p.clubId} /> : <span>{claim(l, r.p)}</span>),
    },
    { key: "gp", label: "GP", value: (r) => r.s.gp },
    ...(kind === "Goalies"
      ? ([
          { key: "w", label: "W", value: (r) => r.s.w },
          { key: "sa", label: "SA", value: (r) => r.s.sa },
          { key: "ga", label: "GA", value: (r) => r.s.ga },
          { key: "sv", label: "SV%", value: (r) => rate(r.s), show: (r) => threes(rate(r.s)) },
        ] satisfies Col<R>[])
      : ([
          { key: "g", label: "G", value: (r) => r.s.g },
          { key: "a", label: "A", value: (r) => r.s.a },
          { key: "pts", label: "PTS", value: (r) => pts(r.s), show: (r) => <b>{pts(r.s)}</b> },
          {
            key: "ppg",
            label: "PTS/G",
            value: (r) => pts(r.s) / r.s.gp,
            show: (r) => (pts(r.s) / r.s.gp).toFixed(2),
          },
        ] satisfies Col<R>[])),
  ];
  return (
    <div className="fx-fill">
      <p className="fx-muted">
        Draft prospects and unsigned picks play here until they sign. The games are worked out from
        strengths, not on the game engine. Points also depend on ice time and linemates, so they are
        a clue about a player and not a rating.
      </p>
      <FilterBar of={f}>
        <Pick
          label="League"
          value={league ? name : "All leagues"}
          list={["All leagues", ...worldLeagues.map((w) => w.name)]}
          onChange={(v) => keep(worldKey, v)}
        />
        <Tabs
          label="Player type"
          list={["Skaters", "Goalies"] as const}
          value={kind}
          onChange={setKind}
        />
      </FilterBar>
      <Grid cols="minmax(0,1.9fr) minmax(0,1fr)">
        <Table<R>
          wide
          key={kind}
          label="Prospect statistics"
          rows={f.rows}
          id={(r) => r.p.id}
          size={25}
          sort={{ key: kind === "Goalies" ? "sv" : "pts", dir: -1 }}
          filter={f.mark}
          empty={<NoneLeft of={f} empty="Nobody here has played yet." />}
          cols={cols}
        />
        <Panel title={league ? league.name : "Standings"}>
          {(league ? [league] : worldLeagues).map((w) => (
            <section key={w.id} className="fx-worldtable">
              {!league && (
                <h3>
                  <button className="fx-name" onClick={() => keep(worldKey, w.name)}>
                    {w.name}
                  </button>
                </h3>
              )}
              <p className="fx-muted">
                {w.about}. {w.games} games.
              </p>
              <table className="fx-table" aria-label={w.name + " standings"}>
                <thead>
                  <tr>
                    {standing.map((c) => (
                      <th key={c.key}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {worldTable(l, w).map((r, i) => (
                    <tr key={r.team}>
                      {standing.map((c) => (
                        <td key={c.key} data-text={c.text || undefined}>
                          {(c.show ?? c.value)({ ...r, rank: i + 1 })}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </Panel>
      </Grid>
    </div>
  );
}
/** A player's seasons before the main league, on his page */
export function Outside({ l, p }: { l: League; p: Player }) {
  const lines = worldLines(l, p),
    now = inWorld(l, p);
  if (!lines.length && !now) return null;
  const goalie = p.position === "G";
  return (
    <Panel title="Junior and college">
      {now && (
        <p className="fx-muted">
          Plays for <Team name={teamOf(p)} /> in the{" "}
          <button className="fx-name" onClick={() => openWorld(leagueOf(p).name)}>
            {leagueOf(p).name}
          </button>
          .
        </p>
      )}
      {lines.length ? (
        <div className="sheet fx-sheet">
          <table>
            <thead>
              <tr>
                {[
                  "Season",
                  "Club",
                  "League",
                  "GP",
                  ...(goalie ? ["W", "SA", "GA", "SV%"] : ["G", "A", "PTS"]),
                ].map((h) => (
                  <th key={h} data-text={["Season", "Club", "League"].includes(h)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((s) => (
                <tr key={s.season + s.team}>
                  <td>{seasonLabel(s.season)}</td>
                  <td data-text>{leagueOfTeam(s.team) ? <Team name={s.team} /> : s.team}</td>
                  <td data-text>{leagueOfTeam(s.team)?.name ?? "World juniors"}</td>
                  <td>{s.gp}</td>
                  {(goalie ? [s.w, s.sa, s.ga, threes(rate(s))] : [s.g, s.a, pts(s)]).map(
                    (v, i) => (
                      <td key={i}>{v}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No games yet.</Empty>
      )}
    </Panel>
  );
}
