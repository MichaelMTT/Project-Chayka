import { useState, type CSSProperties } from "react";
import {
  clubResult,
  meetings,
  neighbors,
  sameGame,
  seasonThrough,
  type Game,
} from "../models/gameContext.mjs";
import type { League, Player } from "../types";
import { clubNamed, matchColors, nameParts } from "../models/nhlClubs.mjs";
import { TeamHubLink } from "./TeamHub";
import { Crest } from "../components/Artwork";

const finishes: Record<string, string> = { REG: "Final", OT: "Final, overtime", SO: "Final, shootout" };

export const longDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));

export const shortDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(day + "T12:00:00Z"),
  );

/** Sets the two club colors that every split panel reads. */
export function matchStyle(d: League, game: Game) {
  const { away, home } = matchColors(d.teams[game.teams[1]], d.teams[game.teams[0]]);
  return {
    "--away-field": away.field,
    "--away-trim": away.trim,
    "--home-field": home.field,
    "--home-trim": home.trim,
  } as CSSProperties;
}

/** Lets long nicknames shrink to the room beside the crest. */
export const fitName = (nickname: string) =>
  ({ "--length": Math.max(8, nickname.length) }) as CSSProperties;

export function GameSummary({ d, game: opened, open }: {
  d: League;
  game: Game;
  open: (player: Player) => void;
}) {
  const [game, show] = useState(opened);
  const { result, teams } = game;
  if (!result) return <p>This game has no verified final score.</p>;
  const games = d.overview.season.games;
  // Follow the club you manage when it played, otherwise the home club.
  const followed = d.controlledTeam !== null && teams.includes(d.controlledTeam) ? d.controlledTeam : teams[0];
  const around = neighbors(games, game, followed);
  const sides = [teams[1], teams[0]].map((team) => ({
    team,
    name: d.teams[team],
    score: team === teams[0] ? result.home : result.away,
    season: seasonThrough(games, game, team),
  }));
  const average = (total: number, played: number) => (played ? (total / played).toFixed(2) : "—");
  const rows = [
    ["Record", ({ wins, losses, otl }: typeof sides[0]["season"]) => `${wins}–${losses}–${otl}`],
    ...(game.preseason ? [] : [["Points", (s: typeof sides[0]["season"]) => String(s.points)] as const]),
    ["Streak", (s: typeof sides[0]["season"]) => (s.streak ? `${s.streak.won ? "Won" : "Lost"} ${s.streak.length}` : "—")],
    ["Goals per game", (s: typeof sides[0]["season"]) => average(s.scored, s.games.length)],
    ["Allowed per game", (s: typeof sides[0]["season"]) => average(s.allowed, s.games.length)],
  ] as const;
  const series = meetings(games, game);
  return (
    <div className="game-summary" style={matchStyle(d, game)}>
      <section className="split-hero final-hero" aria-label="Final score">
        {sides.map(({ team, name, score }, i) => {
          const { place, nickname } = nameParts(name);
          const lost = score < sides[1 - i].score;
          return (
            <div key={team} className={(i ? "home-side" : "away-side") + (lost ? " lost" : "")}>
              <Crest d={d} team={team} />
              <div className="club-name"><span>{place}</span><strong style={fitName(nickname)}>{nickname}</strong></div>
              <b className="final-score">{score}</b>
            </div>
          );
        })}
        <div className="split-center">
          <strong>{finishes[result.finish] ?? "Final"}</strong>
          <time dateTime={game.day}>{longDay(game.day)}</time>
          <span>{game.preseason ? "Preseason" : "Regular season"}</span>
        </div>
      </section>
      <div className="summary-columns">
        <section aria-label="After this game">
          <h2>After this game</h2>
          <table className="tape">
            <thead>
              <tr>
                <th scope="col">{clubNamed(sides[0].name)?.abbreviation ?? sides[0].name}</th>
                <td />
                <th scope="col">{clubNamed(sides[1].name)?.abbreviation ?? sides[1].name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label}>
                  <td>{value(sides[0].season)}</td>
                  <th scope="row">{label}</th>
                  <td>{value(sides[1].season)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section aria-label="Goal margins">
          <h2>Goal margin, last ten games</h2>
          {sides.map(({ team, name, season }) => (
            <MarginChart key={team} d={d} team={team} name={name} games={season.games.slice(-10)} current={game} show={show} />
          ))}
        </section>
        <section aria-label="Season series">
          <h2>Season series</h2>
          <ol className="series-list">
            {series.slice(0, 6).map((g) => (
              <li key={g.day} aria-current={sameGame(g, game) || undefined}>
                <time dateTime={g.day}>{shortDay(g.day)}</time>
                <span>{clubNamed(d.teams[g.teams[1]])?.abbreviation} at {clubNamed(d.teams[g.teams[0]])?.abbreviation}</span>
                {g.result ? (
                  <button disabled={sameGame(g, game)} onClick={() => show(g)}>
                    {g.result.away}–{g.result.home}{g.result.finish === "REG" ? "" : " " + g.result.finish}
                  </button>
                ) : <span>To play</span>}
              </li>
            ))}
          </ol>
          <div className="summary-actions">
            {sides.map(({ team, name }) => (
              <TeamHubLink key={team} d={d} team={team} open={open} label={`${nameParts(name).nickname} hub`} />
            ))}
          </div>
        </section>
      </div>
      <footer>
        <button disabled={!around.previous} onClick={() => around.previous && show(around.previous)}>
          Previous {nameParts(d.teams[followed]).nickname} game
        </button>
        <p>Blue Line can read final scores only. Period scoring, shots and player totals for a single game are not available yet.</p>
        <button disabled={!around.next} onClick={() => around.next && show(around.next)}>
          Next {nameParts(d.teams[followed]).nickname} game
        </button>
      </footer>
    </div>
  );
}

function MarginChart({ d, team, name, games, current, show }: {
  d: League;
  team: number;
  name: string;
  games: Game[];
  current: Game;
  show: (game: Game) => void;
}) {
  const margins = games.map((g) => clubResult(g, team)!);
  const reach = Math.max(1, ...margins.map((r) => Math.abs(r.scored - r.allowed)));
  return (
    <div className="margin-chart">
      <h3>{nameParts(name).nickname}</h3>
      <div>
        {games.map((g, i) => {
          const { scored, allowed, opponent, home } = margins[i];
          const label = `${shortDay(g.day)}, ${scored > allowed ? "won" : "lost"} ${scored}–${allowed} ${home ? "vs" : "at"} ${d.teams[opponent]}`;
          return (
            <button
              key={g.day}
              title={label}
              aria-label={label}
              aria-current={sameGame(g, current) || undefined}
              data-won={scored > allowed}
              style={{ "--size": Math.abs(scored - allowed) / reach } as CSSProperties}
              onClick={() => show(g)}
            >
              <i />
              <span>{scored > allowed ? "+" : "−"}{Math.abs(scored - allowed)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
