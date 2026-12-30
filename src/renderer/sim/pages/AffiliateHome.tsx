import { pageLabel } from "../ui/labels.mts";
import { mainOf, isTryout } from "../franchise/affiliate.mts";
import { nameOf, seriesText } from "../franchise/events.mts";
import {
  ageOf,
  available,
  averageOverall,
  clubName,
  clubOf,
  longDate,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { backText } from "../franchise/medical.mts";
import { points } from "../franchise/records.mts";
import {
  blocker,
  linesNow,
  nextUserGame,
  roundName,
  stageOf,
  userGame,
} from "../franchise/season.mts";
import type { League, Player } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Fit } from "../ui/Fit";
import { Grid, Panel } from "../ui/Layout";
import { Empty } from "../ui/parts";
import { PlayerList } from "../ui/PlayerCard";
import { SeriesResult } from "../ui/SeriesResult";
import { go, moveOn, openGame, openSeries, setLevel, useFranchise, watchGame } from "../ui/store";
import { ConferenceTable, Leaders, Strip } from "./Home";
import { Matchup } from "./Preview";

/** Home while the switch is on the AHL. `l` is the view of the AHL. */
export function AffiliateHome({ l }: { l: League }) {
  const busy = useFranchise((s) => !!s.busy);
  const main = mainOf(l),
    own = clubOf(l, l.user),
    parent = clubOf(main, l.user);
  const mine = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const game = nextUserGame(l),
    today = userGame(l),
    shown = game ?? mine.at(-1),
    series = shown?.series && l.series.find((s) => s.id === shown.series);
  const stop = blocker(main),
    also = userGame(main);
  const players = roster(l, l.user),
    signed = players.filter((p) => !isTryout(p.id)),
    out = signed.filter((p) => !available(l, p));
  const stats = linesNow(l, l.user);
  const scored = signed
    .filter((p) => stats[p.id])
    .map((p) => ({ p, s: stats[p.id] }))
    .sort((a, b) => points(b.s) - points(a.s));
  const leaders = [
    ...scored.filter((x) => x.p.position !== "G").slice(0, 5),
    ...scored
      .filter((x) => x.p.position === "G")
      .sort((a, b) => b.s.gp - a.s.gp)
      .slice(0, 2),
  ];
  const best = [...signed].sort((a, b) => overall(b) - overall(a));
  const ready = best.filter((p) => available(l, p)).slice(0, 7);
  if (!shown)
    return (
      <main className="work fx-page">
        <h1>{clubName(own)}</h1>
        <Empty>The AHL starts with the next season of this career.</Empty>
      </main>
    );
  const locked = busy || !!stop;
  return (
    <main className="work fx-page fx-home">
      <h1 className="sr-only">{clubName(own)}</h1>
      {stop && (
        <p className="fx-alert" role="alert">
          Your NHL club stops the calendar. {stop.text}{" "}
          <button onClick={() => go(stop.page as "Roster", undefined, "NHL")}>
            Open {pageLabel(stop.page)}
          </button>
        </p>
      )}
      <SeriesResult l={l} />
      <Grid className="fx-home-grid" rows="minmax(0,var(--hero)) auto minmax(0,1fr)">
        <Matchup l={l} g={shown} faces>
          <strong>
            {today ? (
              "Tonight"
            ) : shown.result ? (
              <button
                className="fx-score"
                aria-label={`${shown.result.score[1]} to ${shown.result.score[0]}. Open the report`}
                onClick={() => openGame(shown.id)}
              >
                {shown.result.score[1]}–{shown.result.score[0]}
              </button>
            ) : (
              shortDate(shown.date)
            )}
          </strong>
          <span>
            {!shown.series && shown === mine[0] ? "Season opener" : stageOf(l, shown)}
            {series && (series.wins[0] || series.wins[1])
              ? ", " + seriesText(series, nameOf(l))
              : ""}
          </span>
          {today ? (
            <>
              <button className="primary" disabled={busy} onClick={() => void watchGame(today)}>
                Watch game
              </button>
              <button
                disabled={locked}
                title={also ? "Also simulates tonight's NHL game" : undefined}
                onClick={() => void moveOn("day")}
              >
                {also ? "Simulate both games" : "Simulate today"}
              </button>
            </>
          ) : (
            game && (
              <button
                className="primary"
                disabled={locked}
                title="NHL games before it are simulated"
                onClick={() => void moveOn("farm")}
              >
                Advance to {shortDate(game.date)}
              </button>
            )
          )}
          {!shown.result && !today && <button onClick={() => openGame(shown.id)}>Preview</button>}
        </Matchup>
        <Strip l={l} />
        {l.series.length ? <Rounds l={l} /> : <ConferenceTable l={l} />}
        <Panel
          title="Next in line for a call-up"
          more={<button onClick={() => go("Roster", "Players")}>Roster</button>}
        >
          {ready.length ? (
            <PlayerList
              fit
              l={l}
              list={ready}
              about={(p) => `${p.position}, ${ageOf(l, p)}, ${line(p, stats[p.id])}`}
            />
          ) : (
            <Empty>Everyone with the affiliate is on a tryout.</Empty>
          )}
        </Panel>
        <Leaders l={l} stats={stats} own={leaders} best={best.slice(0, 5)} />
        <Panel
          className="fx-home-club"
          title="Team"
          more={
            <>
              <button onClick={() => go("Coaching", "Lines")}>Lines</button>
              <button onClick={() => go("Roster", "Development")}>Development</button>
            </>
          }
        >
          <Fit parts=".fx-facts > div, h3, li">
            <dl className="fx-facts">
              <div>
                <dt>NHL club</dt>
                <dd>
                  <button className="fx-name" onClick={() => setLevel("NHL")}>
                    {clubName(parent)}
                  </button>
                </dd>
              </div>
              <div>
                <dt>Players</dt>
                <dd>{signed.length}</dd>
              </div>
              <div>
                <dt>On tryouts</dt>
                <dd>{players.length - signed.length}</dd>
              </div>
              <div>
                <dt>Average overall</dt>
                <dd>{averageOverall(l, l.user).toFixed(1)}</dd>
              </div>
              <div>
                <dt>Next NHL game</dt>
                <dd>
                  {also
                    ? "Tonight"
                    : nextUserGame(main)
                      ? shortDate(nextUserGame(main)!.date)
                      : "None"}
                </dd>
              </div>
            </dl>
            <h3>
              <button className="fx-name" onClick={() => go("Roster", "Injuries")}>
                Unavailable {out.length > 0 && <span className="fx-count">{out.length}</span>}
              </button>
            </h3>
            {out.length ? (
              <PlayerList
                l={l}
                list={out}
                about={(p) =>
                  p.injury
                    ? `${p.injury.description}, back ${backText(main, main.players[p.id])}`
                    : `Suspended, ${p.suspension?.games} left`
                }
              />
            ) : (
              <Empty>Everyone can play on {longDate(l.date)}.</Empty>
            )}
          </Fit>
        </Panel>
      </Grid>
    </main>
  );
}
const line = (p: Player, s: League["stats"][string] | undefined) =>
  !s ? "no games yet" : p.position === "G" ? `${s.gp} GP` : `${points(s)} points in ${s.gp} GP`;
/** The series of the round that is played now */
function Rounds({ l }: { l: League }) {
  const round = Math.max(...l.series.map((s) => s.round));
  const list = l.series
    .filter((s) => s.round === round)
    .sort((a, b) => Number(b.clubs.includes(l.user)) - Number(a.clubs.includes(l.user)));
  return (
    <Panel
      className="fx-home-table"
      title={roundName(l, round)}
      more={<button onClick={() => go("League", "Playoffs")}>Bracket</button>}
    >
      <Fit parts="tbody > tr">
        <table className="fx-table">
          <tbody>
            {list.map((s) => (
              <tr key={s.id} data-mine={s.clubs.includes(l.user) || undefined}>
                <td>
                  <ClubCell l={l} id={s.clubs[0]} />
                </td>
                <td>
                  <button
                    className="fx-score"
                    aria-label={`${seriesText(s, nameOf(l))}. Open the series`}
                    onClick={() => openSeries(s.id)}
                  >
                    {s.wins[0]}–{s.wins[1]}
                  </button>
                </td>
                <td>
                  <ClubCell l={l} id={s.clubs[1]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Fit>
    </Panel>
  );
}
