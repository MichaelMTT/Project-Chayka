import { type CSSProperties, useMemo, useState } from "react";
import {
  clubName,
  clubOf,
  available,
  money,
  averageOverall,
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
import { blocker, nextUserGame, linesNow, stageOf, userGame } from "../franchise/season.mts";
import type { Game, League, Player, SeasonLine } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { PlayerList, Portrait } from "../ui/PlayerCard";
import { Crest, Empty, Tabs } from "../ui/parts";
import { go, moveOn, openGame, openPlayer, useFranchise, watchGame, type Page } from "../ui/store";
import { HomeInbox } from "./Inbox";
import { Matchup, WhoToWatch } from "./Preview";
import { ScenarioStatus } from "./Scenarios";
import { finishText, otherColumns, outcome } from "../franchise/eras.mts";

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
  const stats = linesNow(l, l.user);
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
  const star = skaters[0];
  const best = roster(l, l.user)
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, 5);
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
        <Matchup l={l} g={show}>
            <strong>
              {today
                ? "Tonight"
                : show.result
                  ? show.result.score[1] + "–" + show.result.score[0]
                  : shortDate(show.date)}
            </strong>
            <span>{stageOf(l, show)}</span>
            {today ? (
              <>
                <button
                  className="primary"
                  disabled={!!busy || !!stop}
                  onClick={() => void watchGame(today)}
                >
                  Go to the game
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
            {!show.result && <button onClick={() => openGame(show.id)}>Preview</button>}
        </Matchup>
      )}
      {stop && (
        <p className="fx-alert" role="alert">
          {stop.text} <button onClick={() => go(stop.page as Page)}>Open {stop.page}</button>
        </p>
      )}
      <HomeInbox l={l} />
      <ScenarioStatus l={l} />
      <div className="fx-strip" aria-label="Schedule">
        {strip.map((g) => {
          const home = g.home === l.user,
            foe = home ? g.away : g.home;
          const r = g.result;
          const [us, them] = r ? (home ? r.score : [r.score[1], r.score[0]]) : [0, 0];
          const mark = r ? outcome(l.config, us, them, r.finish) : "";
          return (
            <button
              key={g.id}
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
                {otherColumns(l.config).map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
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
                  {otherColumns(l.config).map((c) => (
                    <td key={c.key}>{r[c.key] ?? 0}</td>
                  ))}
                  <td>
                    <b>{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {game && (
          <section>
            <h2>
              Who to watch <button onClick={() => openGame(game.id)}>Preview</button>
            </h2>
            <WhoToWatch l={l} away={game.away} home={game.home} />
          </section>
        )}
        <section>
          <h2>
            Leading {own.city || own.nickname}{" "}
            <button onClick={() => go("League", "Statistics")}>Statistics</button>
          </h2>
          {star ? (
            <>
              <Star l={l} p={star.p} s={star.s} />
              <PlayerList
                l={l}
                list={[...skaters.slice(1), ...goalies].map((x) => x.p)}
                note={(p) =>
                  p.position === "G" ? threes(savePct(stats[p.id])) : points(stats[p.id])
                }
              />
            </>
          ) : (
            <PlayerList l={l} list={best} />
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
              <dd>{averageOverall(l, l.user).toFixed(1)}</dd>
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
          <Leaders l={l} />
        </section>
      </div>
    </main>
  );
}
/** The club's leading scorer, with a photo when there is one */
function Star({ l, p, s }: { l: League; p: Player; s: SeasonLine }) {
  return (
    <button
      className="fx-star"
      style={{ "--spot": clubOf(l, l.user).field } as CSSProperties}
      onClick={() => openPlayer(p.id)}
    >
      <Portrait l={l} p={p} size={150} />
      <span>
        <strong>{p.name}</strong>
        <span>
          <b>{s.g}</b> goals <b>{s.a}</b> assists <b>{points(s)}</b> points
        </span>
      </span>
    </button>
  );
}
/** Who leads the league */
function Leaders({ l }: { l: League }) {
  const [by, setBy] = useState<"Points" | "Goals" | "Assists">("Points");
  const value = { Points: points, Goals: (s: SeasonLine) => s.g, Assists: (s: SeasonLine) => s.a }[by];
  const all = linesNow(l, l.user);
  const list = Object.entries(all)
    .filter(([id, s]) => l.players[id] && s.gp)
    .sort(([a, x], [b, y]) => value(y) - value(x) || x.gp - y.gp || (a < b ? -1 : 1))
    .slice(0, 5)
    .map(([id]) => l.players[id]);
  return (
    <div className="fx-leaders">
      <h2>
        League leaders <button onClick={() => go("League", "Statistics")}>Statistics</button>
      </h2>
      <Tabs
        label="League leaders"
        list={["Points", "Goals", "Assists"] as const}
        value={by}
        onChange={setBy}
      />
      {list.length ? (
        <PlayerList l={l} list={list} note={(p) => value(all[p.id])} />
      ) : (
        <Empty>No games played yet.</Empty>
      )}
    </div>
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
      <small>{finishText(r.finish)}</small>
    </button>
  );
}
