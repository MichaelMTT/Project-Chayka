import { seriesOutcome } from "../franchise/events.mts";
import { Crown } from "./Crown";
import { SeriesResult } from "../ui/SeriesResult";
import { GamePage } from "./GamePage";
import { useState, useEffect, useRef } from "react";
import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import { outcome } from "../franchise/eras.mts";
import { type Recap as Data, type Stretch } from "../franchise/recap.mts";
import { conferenceOf, recordText, threes } from "../franchise/records.mts";
import { roundName } from "../franchise/season.mts";
import { backText } from "../franchise/medical.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell, Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Crest, Empty } from "../ui/parts";
import { closeRecap, openGame, showRecaps, useFranchise } from "../ui/store";

const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
const span = (r: Data) =>
  r.games.length === 1
    ? shortDate(r.games[0].date)
    : r.from === r.to
      ? shortDate(r.from)
      : `${shortDate(r.from)} to ${shortDate(r.to)}`;

/** Whether a recap has anything to show. If not, the page stays as it was. */
export const hasNews = (r: Data) =>
  !!(r.champion || r.games.length || r.hurt.length || r.healthy.length || r.recovered.length) ||
  r.moves.length > 0;
/** What the last simulation brought, in place of the page it was started from until it is closed */
export function Recap({ l, r }: { l: League; r: Data }) {
  const [news, setNews] = useState(false);
  const [crown, setCrown] = useState(!!r.champion);
  const single = r.games.length === 1;
  const recaps = useFranchise((s) => s.recaps);
  const head = useRef<HTMLHeadingElement>(null);
  const injuries = r.hurt.length + r.healthy.length + r.recovered.length;
  useEffect(() => head.current?.focus({ preventScroll: true }), [r, news]);
  const result = seriesOutcome(l);
  const banner =
    result && r.games.some((g) => g.id === result.game.id) ? <SeriesResult l={l} /> : null;
  if (crown && l.history[0]?.champion === r.champion)
    return <Crown l={l} close={closeRecap} more={() => setCrown(false)} />;
  if (single && !news)
    return (
      <>
        {banner}
        <GamePage l={l} game={r.games[0]} news={() => setNews(true)} />
      </>
    );
  return (
    <section className="work fx-page fx-recap" aria-label="Recap">
      <div className="fx-head">
        <h2 ref={head} tabIndex={-1}>
          {l.level && "AHL "}
          {single ? "Club news" : "Recap"}, {span(r)}
        </h2>
        <label className="fx-check">
          <input type="checkbox" checked={recaps} onChange={(e) => showRecaps(e.target.checked)} />
          Show after simulating
        </label>
        {single && <button onClick={() => setNews(false)}>Summary</button>}
        <button className="primary" onClick={closeRecap}>
          Close
        </button>
      </div>
      {banner}
      {!banner && r.champion && <p>{clubName(clubOf(l, r.champion))} are champions.</p>}
      <div className="fx-grid fx-flowcols">
        {r.games.length ? (
          <Games l={l} r={r} />
        ) : (
          <Panel title="Games">
            <Empty>Your {l.level ? "affiliate" : "club"} did not play.</Empty>
          </Panel>
        )}
        {(r.best.length > 0 || r.worst.length > 0) && (
          <Panel title="Players">
            <Players l={l} title="Best" list={r.best} />
            <Players l={l} title="Worst" list={r.worst} />
            <p className="fx-muted">
              Compared with players of the same position and rating over the same days.
            </p>
          </Panel>
        )}
        <Grid rows="minmax(0,1fr) minmax(0,1fr)">
          <Panel title="Injuries">
            {injuries ? (
              <ul className="fx-list">
                {r.hurt.map((x) => (
                  <li key={x.id}>
                    <Person l={l} id={x.id} />
                    <span>
                      {x.description}
                      {backText(l, l.players[x.id]) && `, back ${backText(l, l.players[x.id])}`}
                    </span>
                  </li>
                ))}
                {r.healthy.map((id) => (
                  <li key={id}>
                    <Person l={l} id={id} />
                    <span>Healthy again</span>
                  </li>
                ))}
                {r.recovered.map((id) => (
                  <li key={id}>
                    <Person l={l} id={id} />
                    <span>Was hurt, healthy again</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No changes.</Empty>
            )}
          </Panel>
          <Panel title="Moves">
            {r.moves.length ? (
              <ul className="fx-news" tabIndex={0} aria-label="Moves">
                {r.moves.map((m, i) => (
                  <li key={i}>
                    <time dateTime={m.date}>{shortDate(m.date)}</time>
                    <div>{m.text}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Your club made none.</Empty>
            )}
          </Panel>
        </Grid>
        <Panel title={clubOf(l, l.user).conference}>
          <table className="fx-table fx-spread">
            <tbody>
              {conferenceOf(l, clubOf(l, l.user).conference).map((x, i) => (
                <tr key={x.clubId} data-mine={x.clubId === l.user || undefined}>
                  <td>{i + 1}</td>
                  <td data-text>
                    <ClubCell l={l} id={x.clubId} />
                  </td>
                  <td>{recordText(x)}</td>
                  <td>
                    <b>{x.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </section>
  );
}
function Players({ l, title, list }: { l: League; title: string; list: Stretch[] }) {
  if (!list.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className="fx-list">
        {list.map((x) => (
          <li key={x.id}>
            {l.players[x.id] && <Badge l={l} p={l.players[x.id]} />}
            <Person l={l} id={x.id} />
            <span>
              {l.players[x.id]?.position === "G"
                ? `${threes((x.sa - x.ga) / x.sa)} in ${x.gp} GP`
                : `${x.g} G, ${x.a} A in ${x.gp} GP`}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
function Games({ l, r }: { l: League; r: Data }) {
  const last = r.games.length > 16 ? r.games.slice(-10) : r.games;
  const series = l.series.filter((s) => r.games.some((g) => g.series === s.id));
  /** The user's score, the other club's, and what it was worth */
  const told = (g: Data["games"][number]) => {
    const home = g.home === l.user,
      x = g.result!,
      [us, them] = home ? x.score : [x.score[1], x.score[0]];
    // Nobody gets a point for losing a playoff game.
    const mark = g.series ? (us > them ? "W" : "L") : outcome(l.config, us, them, x.finish);
    return { home, us, them, mark };
  };
  const won = r.games.filter((g) => told(g).mark === "W").length;
  return (
    <Panel title={r.games.length === 1 ? "Result" : "Your games"}>
      <p className="fx-run">
        <strong>
          {won} of {r.games.length}
        </strong>
        <span>{r.games.length === 1 ? "game won" : "games won"}</span>
      </p>
      <dl className="fx-facts">
        {r.regular && (
          <div>
            <dt>Record</dt>
            <dd>
              {recordText(r.regular)}, {r.regular.pts} points
            </dd>
          </div>
        )}
        {r.playoffs && (
          <div>
            <dt>Playoffs</dt>
            <dd>{r.playoffs.join("-")}</dd>
          </div>
        )}
        {series.map((s) => {
          const at = s.clubs.indexOf(l.user);
          return (
            <div key={s.id}>
              <dt>
                {roundName(l, s.round)}, {clubName(clubOf(l, s.clubs[1 - at]))}
              </dt>
              <dd>
                {s.winner ? (s.winner === l.user ? "Won " : "Lost ") : ""}
                {s.wins[at]}-{s.wins[1 - at]}
              </dd>
            </div>
          );
        })}
        <div>
          <dt>Goals</dt>
          <dd>
            {r.goals[0]} for, {r.goals[1]} against
          </dd>
        </div>
        {r.place && (
          <div>
            <dt>{clubOf(l, l.user).conference}</dt>
            <dd>
              {nth(r.place[1])}
              {r.place[0] !== r.place[1] && `, was ${nth(r.place[0])}`}
            </dd>
          </div>
        )}
      </dl>
      {last !== r.games && <h3>Last {last.length} games</h3>}
      <div className="fx-played">
        {last.map((g) => {
          const { home, us, them, mark } = told(g);
          return (
            <button key={g.id} onClick={() => openGame(g.id)}>
              <Crest club={clubOf(l, home ? g.away : g.home)} size={32} />
              <span>
                {home ? "vs" : "at"} {clubOf(l, home ? g.away : g.home).short}
              </span>
              <time>{shortDate(g.date)}</time>
              <strong data-outcome={mark}>
                {mark} {us}–{them}
              </strong>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
