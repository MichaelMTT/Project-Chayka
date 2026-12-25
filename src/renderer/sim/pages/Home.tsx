import { type CSSProperties, useMemo } from "react";
import {
  clubName,
  clubOf,
  available,
  money,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import {
  conferenceOf,
  points,
  recordText,
  savePct,
  standings,
  threes,
} from "../franchise/records.mts";
import { blocker, nextUserGame, roundName, userGame } from "../franchise/season.mts";
import type { Game, League } from "../franchise/types.mts";
import { ClubCell, Name } from "../ui/bits";
import { Crest, Empty } from "../ui/parts";
import {
  go,
  moveOn,
  openGame,
  openPlayer,
  use,
  useFranchise,
  watchGame,
  type Page,
} from "../ui/store";

export function Home({ l }: { l: League }) {
  const { busy } = useFranchise();
  const table = useMemo(() => standings(l), [l]);
  const game = nextUserGame(l),
    today = userGame(l),
    stop = blocker(l);
  const mine = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const at = mine.findIndex((g) => !g.result);
  const strip = mine.slice(
    Math.max(0, (at < 0 ? mine.length : at) - 5),
    (at < 0 ? mine.length : at) + 6,
  );
  const own = clubOf(l, l.user);
  const cap = payroll(l, l.user);
  const show = game ?? mine.at(-1);
  const stats = l.phase === "Playoffs" ? l.playoffStats : l.stats;
  const mineOut = roster(l, l.user).filter((p) => !available(l, p));
  const top = Object.entries(stats)
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter((x) => x.p?.clubId === l.user);
  const skaters = top
    .filter((x) => x.p.position !== "G")
    .sort((a, b) => points(b.s) - points(a.s))
    .slice(0, 5);
  const goalies = top
    .filter((x) => x.p.position === "G")
    .sort((a, b) => b.s.gp - a.s.gp)
    .slice(0, 2);
  const conference = conferenceOf(l, own.conference);
  const place = Math.max(
    0,
    Math.min(conference.length - 8, conference.findIndex((r) => r.clubId === l.user) - 3),
  );
  const latest = l.schedule.filter(
    (g) => g.result && g.date === [...l.schedule].reverse().find((x) => x.result)?.date,
  );
  return (
    <main className="work fx-page fx-home">
      <h1 className="sr-only">{clubName(own)}</h1>
      {latest.length > 0 && (
        <div className="fx-scores" aria-label="Latest scores">
          <b>{shortDate(latest[0].date)}</b>
          {latest.map((g) => (
            <Score key={g.id} l={l} g={g} />
          ))}
        </div>
      )}
      {show && (
        <section
          className="fx-hero"
          style={
            {
              "--away": clubOf(l, show.away).field,
              "--home": clubOf(l, show.home).field,
            } as CSSProperties
          }
        >
          {[show.away, show.home].map((id, i) => {
            const c = clubOf(l, id),
              r = table.find((x) => x.clubId === id)!;
            return (
              <div key={id} className={i ? "home-side" : "away-side"}>
                <Crest club={c} size={150} />
                <div>
                  <span>{c.city}</span>
                  <strong>{c.nickname}</strong>
                  <p>
                    <b>{recordText(r)}</b> {r.pts} points
                    <span className="form-pips">
                      {r.form.slice(-5).map((f, k) => (
                        <i key={k} data-outcome={f}>
                          {f}
                        </i>
                      ))}
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
          <div className="fx-hero-center">
            <strong>
              {today
                ? "Tonight"
                : show.result
                  ? show.result.score[1] + "–" + show.result.score[0]
                  : shortDate(show.date)}
            </strong>
            <span>
              {show.series
                ? roundName(l, l.series.find((s) => s.id === show.series)!.round)
                : l.phase}
            </span>
            {today ? (
              <>
                <button
                  className="primary"
                  disabled={!!busy || !!stop}
                  onClick={() => void watchGame(today)}
                >
                  Go to the match
                </button>
                <button disabled={!!busy || !!stop} onClick={() => void moveOn("day")}>
                  Simulate it
                </button>
              </>
            ) : (
              game && (
                <button
                  className="primary"
                  disabled={!!busy || !!stop}
                  onClick={() => void moveOn("game")}
                >
                  Go to game day
                </button>
              )
            )}
          </div>
        </section>
      )}
      {stop && (
        <p className="fx-alert" role="alert">
          {stop.text} <button onClick={() => go(stop.page as Page)}>Open {stop.page}</button>
        </p>
      )}
      <div className="fx-strip" aria-label="Schedule">
        {strip.map((g) => {
          const home = g.home === l.user,
            foe = home ? g.away : g.home;
          const r = g.result;
          const [us, them] = r ? (home ? r.score : [r.score[1], r.score[0]]) : [0, 0];
          const mark = !r ? "" : us > them ? "W" : r.finish === "REG" ? "L" : "OTL";
          return (
            <button
              key={g.id}
              disabled={!r}
              onClick={() => openGame(g.id)}
              data-now={g === today || undefined}
            >
              <time>{shortDate(g.date)}</time>
              <span>
                <Crest club={clubOf(l, foe)} size={20} /> {home ? "vs" : "at"}{" "}
                {clubOf(l, foe).short}
              </span>
              <strong data-outcome={mark}>
                {r ? `${mark} ${us}–${them}` : recordText(table.find((x) => x.clubId === foe)!)}
              </strong>
            </button>
          );
        })}
      </div>
      <div className="fx-columns">
        <section>
          <h2>
            {own.conference} <button onClick={() => go("League", "Standings")}>Standings</button>
          </h2>
          <table className="fx-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>GP</th>
                <th>W</th>
                <th>L</th>
                <th>OTL</th>
                <th>PTS</th>
              </tr>
            </thead>
            <tbody>
              {conference.slice(place, place + 8).map((r, i) => (
                <tr key={r.clubId} data-mine={r.clubId === l.user || undefined}>
                  <td>
                    <span className="fx-rank">{place + i + 1}</span>
                    <ClubCell l={l} id={r.clubId} />
                  </td>
                  <td>{r.gp}</td>
                  <td>{r.w}</td>
                  <td>{r.l}</td>
                  <td>{r.otl}</td>
                  <td>
                    <b>{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>
            Leading {own.city || own.nickname}{" "}
            <button onClick={() => go("League", "Statistics")}>Statistics</button>
          </h2>
          {skaters.length ? (
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>GP</th>
                  <th>G</th>
                  <th>A</th>
                  <th>PTS</th>
                </tr>
              </thead>
              <tbody>
                {skaters.map(({ p, s }) => (
                  <tr key={p.id}>
                    <td>
                      <Name l={l} p={p} />
                    </td>
                    <td>{s.gp}</td>
                    <td>{s.g}</td>
                    <td>{s.a}</td>
                    <td>
                      <b>{points(s)}</b>
                    </td>
                  </tr>
                ))}
                {goalies.map(({ p, s }) => (
                  <tr key={p.id}>
                    <td>
                      <Name l={l} p={p} />
                    </td>
                    <td>{s.gp}</td>
                    <td colSpan={2}>{recordText(s)}</td>
                    <td>
                      <b>{threes(savePct(s))}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No games played yet.</Empty>
          )}
        </section>
        <section>
          <h2>
            Club <button onClick={() => go("Finances")}>Finances</button>
            <button onClick={() => go("Owner")}>Owner</button>
          </h2>
          <dl className="fx-facts">
            <div>
              <dt>Cap space</dt>
              <dd data-bad={cap.space < 0 || undefined}>{money(cap.space)}</dd>
            </div>
            <div>
              <dt>Roster</dt>
              <dd>
                {cap.count} of {l.config.roster}
              </dd>
            </div>
            <div>
              <dt>Average overall</dt>
              <dd>
                {(
                  roster(l, l.user).reduce((n, p) => n + overall(p), 0) / Math.max(1, cap.count)
                ).toFixed(1)}
              </dd>
            </div>
            <div>
              <dt>Expiring contracts</dt>
              <dd>{roster(l, l.user).filter((p) => p.contract?.years === 1).length}</dd>
            </div>
          </dl>
          <h3>Unavailable</h3>
          {mineOut.length ? (
            <ul className="fx-list">
              {mineOut.map((p) => (
                <li key={p.id}>
                  <button className="fx-name" onClick={() => openPlayer(p.id)}>
                    {p.name}
                  </button>
                  <span>
                    {p.injury
                      ? `${p.injury.description}, back ${shortDate(p.injury.until)}`
                      : p.suspension
                        ? `Suspended, ${p.suspension.games} left`
                        : "On waivers"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Everyone can play.</Empty>
          )}
          {l.offers.length > 0 && (
            <p className="fx-alert">
              {l.offers.length} trade offer{l.offers.length > 1 ? "s" : ""} waiting.{" "}
              <button onClick={() => go("Transactions", "Offers")}>Review</button>
            </p>
          )}
        </section>
        <Inbox l={l} />
      </div>
    </main>
  );
}
function Score({ l, g }: { l: League; g: Game }) {
  const r = g.result!;
  return (
    <button onClick={() => openGame(g.id)}>
      {[1, 0].map((i) => (
        <span key={i} data-lost={r.score[i] < r.score[1 - i] || undefined}>
          {clubOf(l, i ? g.away : g.home).short} <b>{r.score[i]}</b>
        </span>
      ))}
      <small>{r.finish === "REG" ? "" : r.finish}</small>
    </button>
  );
}
function Inbox({ l }: { l: League }) {
  const unread = l.news.filter((n) => !n.read).length;
  return (
    <section>
      <h2>
        Inbox {unread > 0 && <span className="fx-count">{unread}</span>}
        {unread > 0 && (
          <button onClick={() => use({ ...l, news: l.news.map((n) => ({ ...n, read: true })) })}>
            Mark all read
          </button>
        )}
      </h2>
      {l.news.length ? (
        <ul className="fx-news" tabIndex={0} aria-label="Inbox">
          {l.news.slice(0, 40).map((n) => (
            <li key={n.id} data-new={!n.read || undefined}>
              <time>{shortDate(n.date)}</time>
              <div>
                <strong>
                  {n.playerId && l.players[n.playerId] ? (
                    <button onClick={() => openPlayer(n.playerId!)}>{n.title}</button>
                  ) : (
                    n.title
                  )}
                </strong>
                <span>{n.body}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nothing yet. News about your club arrives here.</Empty>
      )}
    </section>
  );
}
