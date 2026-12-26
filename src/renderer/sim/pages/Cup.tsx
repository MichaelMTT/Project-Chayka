import { clubOf, seasonLabel, shortDate } from "../franchise/core.mts";
import { cupNations, cupTable, type CupRow } from "../franchise/cup.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { nameCol, Person } from "../ui/bits";
import { Crest, Empty, Flag } from "../ui/parts";
import { replayGame } from "../ui/store";
import { Table, type Col } from "../ui/Table";

type R = { p: Player; s: WorldLine };
const Nation = ({ id }: { id: string }) => (
  <span className="fx-club">
    <Flag nation={id}>
      <Crest
        club={{ short: id, field: cupNations[id].field, trim: cupNations[id].trim }}
        size={22}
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
    { key: "nation", label: "Nation", text: true, value: (r) => r.p.nation },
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
    <>
      <p className="fx-muted">
        Six national teams of players under 20 meet from December 26 to January 5, on the match
        engine. Teams come from the prospect leagues. Players already under contract stay with their
        clubs.
      </p>
      {!cup ? (
        <Empty>The first tournament of this career starts on December 26.</Empty>
      ) : (
        <div className="fx-columns">
          <section>
            <h2>{seasonLabel(cup.season)} games</h2>
            <table className="fx-table">
              <tbody>
                {[...cup.games].reverse().map((g) => (
                  <tr key={g.id}>
                    <td>{shortDate(g.date)}</td>
                    <td data-text>{g.stage}</td>
                    <td data-text>
                      {g.score ? (
                        <>
                          {cupNations[g.away].name} <b>{g.score[1]}</b>, {cupNations[g.home].name}{" "}
                          <b>{g.score[0]}</b>
                          {g.finish !== "REG" && ` (${g.finish})`}
                        </>
                      ) : (
                        `${cupNations[g.away].name}, ${cupNations[g.home].name}`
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
          </section>
          <section>
            <h2>Group</h2>
            <Table
              label="World juniors group"
              rows={cupTable(l)}
              id={(r) => r.nation}
              cols={table}
            />
            <h2>Scorers</h2>
            <Table<R>
              label="World juniors scorers"
              rows={rows}
              id={(r) => r.p.id}
              size={12}
              sort={{ key: "pts", dir: -1 }}
              empty="No games yet."
              cols={cols}
            />
          </section>
        </div>
      )}
      {!!l.cups?.length && (
        <section>
          <h2>Winners</h2>
          <table className="fx-table">
            <thead>
              <tr>
                <th>Season</th>
                <th>Gold</th>
                <th>Silver</th>
                <th>Bronze</th>
                <th>Top scorer</th>
              </tr>
            </thead>
            <tbody>
              {l.cups.map((c) => (
                <tr key={c.season}>
                  <td>{seasonLabel(c.season)}</td>
                  {[c.gold, c.silver, c.bronze].map((id) => (
                    <td key={id}>
                      <Nation id={id} />
                    </td>
                  ))}
                  <td>
                    {c.best && (
                      <>
                        <Person l={l} id={c.best.playerId} name={c.best.name} /> ({c.best.nation}),{" "}
                        {c.best.g + c.best.a} points
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
