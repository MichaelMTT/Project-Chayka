import { clubOf, seasonLabel, shortDate } from "../franchise/core.mts";
import { cupNations, cupTable, type CupRow } from "../franchise/cup.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { nameCol, Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Crest, Empty, Flag } from "../ui/parts";
import { replayGame } from "../ui/store";
import { Table, type Col } from "../ui/Table";

type R = { p: Player; s: WorldLine };
const Nation = ({ id }: { id: string }) => (
  <span className="fx-club">
    <Flag nation={id} size={30}>
      <Crest
        club={{ short: id, field: cupNations[id].field, trim: cupNations[id].trim }}
        size={30}
      />
    </Flag>
    {cupNations[id].name}
  </span>
);
const table: Col<CupRow>[] = [
  {
    key: "nation",
    label: "Nation",
    text: true,
    value: (r) => cupNations[r.nation].name,
    show: (r) => <Nation id={r.nation} />,
  },
  { key: "gp", label: "GP", value: (r) => r.gp },
  { key: "w", label: "W", value: (r) => r.w },
  { key: "l", label: "L", value: (r) => r.l },
  { key: "otl", label: "OTL", value: (r) => r.otl },
  { key: "pts", label: "PTS", value: (r) => r.pts, show: (r) => <b>{r.pts}</b> },
  { key: "gf", label: "GF", value: (r) => r.gf },
  { key: "ga", label: "GA", value: (r) => r.ga },
];
/** The world juniors: results to watch again, the table, scorers and past winners */
export function Cup({ l }: { l: League }) {
  const { cup } = l;
  const rows: R[] = Object.entries(cup?.stats ?? {})
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter((r) => r.p && r.p.position !== "G");
  const cols: Col<R>[] = [
    nameCol(l),
    {
      key: "rights",
      label: "Rights",
      text: true,
      value: (r) => (r.p.clubId ? clubOf(l, r.p.clubId).short : "—"),
    },
    { key: "gp", label: "GP", value: (r) => r.s.gp },
    { key: "g", label: "G", value: (r) => r.s.g },
    { key: "a", label: "A", value: (r) => r.s.a },
    {
      key: "pts",
      label: "PTS",
      value: (r) => r.s.g + r.s.a,
      show: (r) => <b>{r.s.g + r.s.a}</b>,
    },
  ];
  return (
    <div className="fx-fill">
      <p className="fx-muted">
        Six national teams compete from December 26 to January 5. The simulation selects eligible
        unsigned players under 20 from your career and adds generated camp players. Players under
        contract stay with their clubs.
      </p>
      {!cup ? (
        <Empty>The first tournament of this career starts on December 26.</Empty>
      ) : (
        <Grid cols="minmax(0,1.15fr) minmax(0,1fr) minmax(0,1.15fr)">
          <Panel title={`${seasonLabel(cup.season)} games`}>
            <table className="fx-table fx-spread">
              <tbody>
                {[...cup.games].reverse().map((g) => (
                  <tr key={g.id}>
                    <td>{shortDate(g.date)}</td>
                    <td data-text>{g.stage}</td>
                    <td data-text>
                      {g.score ? (
                        <>
                          <Nation id={g.away} />{" "}
                          <button
                            className="fx-score"
                            aria-label={`${g.score[1]} to ${g.score[0]}. Watch the game`}
                            onClick={() => void replayGame(g)}
                          >
                            {g.score[1]}–{g.score[0]}
                          </button>{" "}
                          <Nation id={g.home} />
                          {g.finish !== "REG" && ` (${g.finish})`}
                        </>
                      ) : (
                        <>
                          <Nation id={g.away} />, <Nation id={g.home} />
                        </>
                      )}
                    </td>
                    <td>
                      {g.score && (
                        <button
                          aria-label={`Watch ${cupNations[g.away].name} against ${cupNations[g.home].name}`}
                          onClick={() => void replayGame(g)}
                        >
                          Watch
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Grid rows={l.cups?.length ? "minmax(0,1.4fr) minmax(0,1fr)" : undefined}>
            <Panel title="Group">
              <Table
                label="World juniors group"
                rows={cupTable(l)}
                id={(r) => r.nation}
                cols={table.filter((c) => !["gf", "ga"].includes(c.key))}
              />
            </Panel>
            {!!l.cups?.length && <Winners l={l} />}
          </Grid>
          <Panel title="Scorers">
            <Table<R>
              label="World juniors scorers"
              rows={rows}
              id={(r) => r.p.id}
              sort={{ key: "pts", dir: -1 }}
              empty="No games yet."
              cols={cols}
            />
          </Panel>
        </Grid>
      )}
      {!cup && !!l.cups?.length && <Winners l={l} />}
    </div>
  );
}
function Winners({ l }: { l: League }) {
  return (
    <Panel title="Winners" className="fx-fill">
      <ul className="fx-list fx-winners">
        {l.cups!.map((c) => (
          <li key={c.season}>
            <b>{seasonLabel(c.season)}</b>
            {[c.gold, c.silver, c.bronze].map((id, i) => (
              <span key={id}>
                <Nation id={id} />
                <small className="fx-muted">{["Gold", "Silver", "Bronze"][i]}</small>
              </span>
            ))}
            {c.best && (
              <p>
                Top scorer: <Person l={l} id={c.best.playerId} name={c.best.name} /> (
                {c.best.nation}), {c.best.g + c.best.a} points
              </p>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
