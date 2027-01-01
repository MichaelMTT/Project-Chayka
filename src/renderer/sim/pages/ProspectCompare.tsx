import type { ReactNode } from "react";
import { ageOf, seasonLabel, shortDate } from "../franchise/core.mts";
import { pointsOf, savesOf, type Numbers } from "../franchise/prospectNumbers.mts";
import { threes } from "../franchise/records.mts";
import { clearlyBest, compareLimit, type Report } from "../franchise/scouting.mts";
import { sizeOf, sizeText } from "../franchise/size.mts";
import type { League, Player, WorldLine } from "../franchise/types.mts";
import { Empty } from "../ui/parts";
import { span } from "../ui/bits";
import { Badge } from "../ui/PlayerCard";
import { leagueOf } from "../franchise/world.mts";
import { openPlayer, openWorld, openTeam } from "../ui/store";

export { span };

export type Row = { p: Player; r: Report; n: Numbers; rank: number; mine: number | null };

/** Where a range lies between 30 and 99, the lowest and highest a scout can report. */
const Range = ({ of: [a, b] }: { of: [number, number] }) => (
  <i className="fx-range" aria-hidden="true">
    <i style={{ left: ((a - 30) / 69) * 100 + "%", width: ((b - a) / 69) * 100 + "%" }} />
  </i>
);
/** A season in a few words */
const brief = (s: WorldLine | null, goalie: boolean) =>
  !s
    ? "—"
    : goalie
      ? `${threes(savesOf(s))} in ${s.gp} games`
      : `${pointsOf(s)} points in ${s.gp} games`;
/** Prospects side by side: what the scouts report and what they did on the ice, never true ratings. */
export function ProspectCompare({
  l,
  rows,
  actions,
  note,
}: {
  l: League;
  rows: Row[];
  /** Instead of how to read the ranges */
  note?: string;
  actions: (r: Row) => ReactNode;
}) {
  if (rows.length < 2)
    return (
      <Empty>
        {rows.length ? `${rows[0].p.name} is chosen. Choose one more prospect` : "Choose prospects"}{" "}
        with Compare in a list of prospects. You can compare up to {compareLimit}.
      </Empty>
    );
  const ranged = (label: string, of: (r: Report) => [number, number]) => {
    const best = clearlyBest(rows.map((x) => of(x.r)));
    return (
      <tr>
        <th scope="row">{label}</th>
        {rows.map((x, i) => (
          <td key={x.p.id}>
            <b>{span(of(x.r))}</b>
            <Range of={of(x.r)} />
            {i === best && <span className="fx-ahead">Highest range</span>}
          </td>
        ))}
      </tr>
    );
  };
  const plain = (label: string, of: (x: Row) => ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {rows.map((x) => (
        <td key={x.p.id}>{of(x)}</td>
      ))}
    </tr>
  );
  const goalie = (x: Row) => x.p.position === "G",
    skaters = rows.some((x) => !goalie(x)),
    goalies = rows.some(goalie);
  const skater = (label: string, of: (s: WorldLine) => ReactNode) =>
    skaters && plain(label, (x) => (x.n.now && !goalie(x) ? of(x.n.now) : "—"));
  const inGoal = (label: string, of: (s: WorldLine) => ReactNode) =>
    goalies && plain(label, (x) => (x.n.now && goalie(x) ? of(x.n.now) : "—"));
  const season = l.world?.season ?? l.season;
  return (
    <section className="fx-panel">
      {note && <p>{note}</p>}
      <p className="fx-muted">
        Scout estimates can miss. Points also depend on ice time and linemates.
      </p>
      <div
        className="fx-panel-body fx-compare"
        role="region"
        aria-label="Prospect comparison"
        tabIndex={0}
      >
        <table className="fx-table fx-spread">
          <thead>
            <tr>
              <td />
              {rows.map((x) => (
                <th key={x.p.id} scope="col">
                  <Badge l={l} p={x.p} size="big" />
                  <button className="fx-name" onClick={() => openPlayer(x.p.id)}>
                    {x.p.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranged("Potential", (r) => r.ceiling)}
            {ranged("Overall now", (r) => r.now)}
            {plain("Learns", (x) => x.r.learns ?? "Not known yet")}
            {plain("Scouted", (x) => x.r.known + "%")}
            {plain("Confidence", (x) => x.r.confidence)}
            {plain("Last watched", (x) =>
              x.r.watched ? (
                <time dateTime={x.r.watched} title={x.r.watched}>
                  {shortDate(x.r.watched)}
                </time>
              ) : (
                "—"
              ),
            )}
            {plain("Scouts' rank", (x) => x.rank)}
            {plain("My rank", (x) => x.mine ?? "—")}
            {plain("Position", (x) => x.p.position)}
            {plain("Shoots or catches", (x) => (x.p.shoots === "L" ? "Left" : "Right"))}
            {plain("Size", (x) => sizeText(sizeOf(l, x.p)))}
            {plain("Age", (x) => ageOf(l, x.p))}
            {plain("Nation", (x) => x.p.nation)}
            {plain("League", (x) =>
              x.n.league ? (
                <button className="fx-name" onClick={() => openWorld(leagueOf(x.p).id)}>
                  {x.n.league}
                </button>
              ) : (
                "—"
              ),
            )}
            {plain("Club", (x) =>
              x.n.team && x.n.league ? (
                <button className="fx-name" onClick={() => openTeam(x.n.team, leagueOf(x.p).id)}>
                  {x.n.team}
                </button>
              ) : (
                "—"
              ),
            )}
            {plain(`Games in ${seasonLabel(season)}`, (x) => x.n.now?.gp ?? "—")}
            {skater("Goals", (s) => s.g)}
            {skater("Assists", (s) => s.a)}
            {skater("Points", (s) => (
              <b>{pointsOf(s)}</b>
            ))}
            {skater("Points per game", (s) => (pointsOf(s) / s.gp).toFixed(2))}
            {inGoal("Wins", (s) => s.w ?? 0)}
            {inGoal("Save percentage", (s) => (
              <b>{threes(savesOf(s))}</b>
            ))}
            {rows.some((x) => x.n.before) &&
              plain("Season before", (x) => brief(x.n.before, goalie(x)))}
            {rows.some((x) => x.n.juniors) &&
              plain("World juniors", (x) => brief(x.n.juniors, goalie(x)))}
            {plain("", actions)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
