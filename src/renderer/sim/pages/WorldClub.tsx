import { ageOf, clubOf, longDate } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { inWorld, leagueOfTeam, teamOf, worldGames, worldTable } from "../franchise/world.mts";
import { ClubCell, nameCol, Team } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Empty } from "../ui/parts";
import { openWorld } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { claim, pts, rate } from "./World";

type R = { p: Player; s: WorldLine | undefined };
/** One junior or college club: its place, everyone the career knows there, the next games and who left */
export function WorldClub({ l, team }: { l: League; team: string }) {
  const league = leagueOfTeam(team)!;
  const table = worldTable(l, league),
    at = table.findIndex((r) => r.team === team),
    row = table[at];
  const all = Object.values(l.players);
  const own: R[] = all
    .filter((p) => inWorld(l, p) && teamOf(p) === team)
    .map((p) => ({ p, s: l.world?.stats[p.id] }));
  const left = all
    .filter(
      (p) =>
        !inWorld(l, p) &&
        p.status !== "retired" &&
        (p.world?.some((s) => s.team === team) || l.world?.stats[p.id]?.team === team),
    )
    .map((p) => ({ p }));
  const next = worldGames(l, league)
    .filter((g) => g.date > (l.world?.date ?? "") && [g.home, g.away].includes(team))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 5);
  const about: Col<R>[] = [
    nameCol(l),
    { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    {
      key: "claim",
      label: "Rights",
      text: true,
      value: (r) => claim(l, r.p),
      show: (r) => (r.p.clubId ? <ClubCell l={l} id={r.p.clubId} /> : claim(l, r.p)),
    },
    { key: "gp", label: "GP", value: (r) => r.s?.gp ?? 0 },
  ];
  const skaters: Col<R>[] = [
    ...about,
    { key: "g", label: "G", value: (r) => r.s?.g ?? 0 },
    { key: "a", label: "A", value: (r) => r.s?.a ?? 0 },
    {
      key: "pts",
      label: "PTS",
      value: (r) => (r.s ? pts(r.s) : 0),
      show: (r) => <b>{r.s ? pts(r.s) : 0}</b>,
    },
  ];
  const goalies: Col<R>[] = [
    ...about,
    { key: "w", label: "W", value: (r) => r.s?.w ?? 0 },
    {
      key: "sv",
      label: "SV%",
      value: (r) => r.s && rate(r.s),
      show: (r) => threes(r.s ? rate(r.s) : null),
    },
  ];
  return (
    <div className="fx-fill">
      <h2>{team}</h2>
      <p className="fx-muted">
        <button className="fx-name" onClick={() => openWorld(league.name)}>
          {league.name}
        </button>
        . {league.about}.{" "}
        {row.gp
          ? `Place ${at + 1} of ${table.length}, ${row.w}-${row.l}-${row.otl}, ${row.pts} points.`
          : "No games yet this season."}{" "}
        Only draft prospects, unsigned picks and young free agents are listed. The other players
        have no names.
      </p>
      <Grid cols="minmax(0,1.7fr) minmax(0,1fr)">
        <Grid
          rows={own.some((r) => r.p.position === "G") ? "minmax(0,2.4fr) minmax(0,1fr)" : undefined}
        >
          <Table<R>
            label="Skaters"
            rows={own.filter((r) => r.p.position !== "G")}
            id={(r) => r.p.id}
            sort={{ key: "pts", dir: -1 }}
            empty="Nobody the career knows plays here now."
            cols={skaters}
          />
          {own.some((r) => r.p.position === "G") && (
            <Table<R>
              label="Goalies"
              rows={own.filter((r) => r.p.position === "G")}
              id={(r) => r.p.id}
              sort={{ key: "gp", dir: -1 }}
              cols={goalies}
            />
          )}
        </Grid>
        <Grid rows="minmax(0,1fr) minmax(0,1.6fr)">
          <Panel title="Next games">
            {next.length ? (
              <ul className="fx-list">
                {next.map((g) => (
                  <li key={g.id}>
                    <span>{longDate(g.date)}</span>
                    <span>
                      {g.home === team ? "Home to " : "At "}
                      <Team name={g.home === team ? g.away : g.home} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>The season is over.</Empty>
            )}
          </Panel>
          <Panel title="Played here before">
            <Table
              label="Played here before"
              rows={left}
              id={(r) => r.p.id}
              size={10}
              empty="Nobody has moved on yet."
              cols={[
                nameCol(l),
                { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
                { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
                {
                  key: "club",
                  label: "Club",
                  text: true,
                  value: (r) => (r.p.clubId ? clubOf(l, r.p.clubId).short : ""),
                  show: (r) => <ClubCell l={l} id={r.p.clubId} />,
                },
              ]}
            />
          </Panel>
        </Grid>
      </Grid>
    </div>
  );
}
