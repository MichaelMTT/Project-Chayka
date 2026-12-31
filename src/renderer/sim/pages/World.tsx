import { observedRate } from "../franchise/worldProgress.mts";
import { useArt } from "../ui/art";
import { LocalWorld } from "./LocalWorld";
import { useState } from "react";
import { ageOf, clubOf } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { leagueOfTeam, worldTable, type WorldStanding } from "../franchise/world.mts";
import { competitions } from "../franchise/world.mts";
import { ClubCell, nameCol, Team } from "../ui/bits";
import { keep, teamKey, useFranchise, worldKey } from "../ui/store";
import { WorldClub } from "./WorldClub";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Pick, Tabs } from "../ui/parts";
import { byAge, byPosition } from "../franchise/filters.mts";
import { FilterBar, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Table, type Col } from "../ui/Table";

type R = { p: Player; s: WorldLine };
export const rate = (s: WorldLine) => observedRate(s, true);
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
  { key: "pts", label: "PTS", value: (r) => r.pts, show: (r) => <b>{r.pts}</b> },
  { key: "w", label: "W", value: (r) => r.w },
  { key: "l", label: "L", value: (r) => r.l },
  { key: "otl", label: "OTL", value: (r) => r.otl },
  { key: "gf", label: "GF", value: (r) => r.gf },
  { key: "ga", label: "GA", value: (r) => r.ga },
];
/** The leagues prospects play in, with every prospect's season */
export function World({ l }: { l: League }) {
  const source = useArt((s) => s.background);
  const [local, setLocal] = useState(false);
  const name = useFranchise((s) => s.tab[worldKey]) ?? "All leagues",
    team = useFranchise((s) => s.tab[teamKey]);
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const worldLeagues = competitions(l);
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
  if (l.realCompetitions)
    return source ? (
      <LocalWorld l={l} source={source} />
    ) : (
      <Empty>Choose a local roster folder in Settings to browse verified leagues.</Empty>
    );
  if (team && leagueOfTeam(team)) return <WorldClub l={l} team={team} />;
  if (local && source) return <LocalWorld l={l} source={source} back={() => setLocal(false)} />;
  const browse = source && <button onClick={() => setLocal(true)}>View local leagues</button>;
  if (!l.world)
    return (
      <div>
        <Empty>Prospect leagues start with the next day you play.</Empty>
        {browse}
      </div>
    );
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
      <FilterBar of={f} end={browse}>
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
      <Grid className="prospect-tables" cols="minmax(0,1.9fr) minmax(0,1fr)">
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
            <section
              key={w.id}
              className="fx-worldtable"
              role="region"
              aria-label={w.name + " standings"}
              tabIndex={0}
            >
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
