import { useMemo } from "react";
import type { League, Player } from "../types";
import { boxOf, ordinal, rankedRates, RATES, showRate } from "../models/boxScore.mts";
import { savedLines, slotName, UNITS } from "../models/frontOffice.mjs";
import { clubResult, meetings, type Game } from "../models/gameContext.mjs";
import { clubSample } from "../models/matchupModel.mjs";
import { abbreviation, longDay, matchStyle, shortDay } from "../models/matchStyle";
import { nameParts } from "../models/nhlClubs.mjs";
import { Avatar, Crest } from "./Artwork";
import { ClubSide } from "./ClubSide";
import { Compare } from "./Compare";
import { FitName } from "./FitName";
import { MatchupLeaders, type BrowsePlayer } from "./MatchupLeaders";
import { decimal } from "./PlayerSpotlight";

/** Everything the save knows about the next game, away club on the left and home club on the right. */
export function MatchupReport({ d, game, browse }: { d: League; game: Game; browse: BrowsePlayer }) {
  const sides = [game.teams[1], game.teams[0]];
  const { table, place } = useMemo(() => rankedRates(d, game.preseason), [d, game.preseason]);
  const samples = sides.map((team) => clubSample(d, team, 0, game.preseason ? 9 : 0));
  const series = meetings(d.overview.season.games, game);
  const open = (team: number, p: Player) => browse(team, p);
  return <div className="matchup-report" style={matchStyle(d, game)}>
    <section className="split-hero" aria-label="Clubs">
      {sides.map((team, i) => <div key={team} className={i ? "home-side" : "away-side"}><ClubSide d={d} team={team} preseason={game.preseason} /></div>)}
      <div className="split-center"><strong>{shortDay(game.day)}</strong><time dateTime={game.day}>{longDay(game.day).split(",")[0]}</time>
        <span>{game.preseason ? "Preseason" : "Regular season"}</span></div>
    </section>
    <div className="matchup-columns">
      <Lines d={d} team={sides[0]} open={open} />
      <section aria-label="Team comparison"><h2>Team comparison</h2>
        <Compare rows={RATES.map(({ key, label, low }) => {
          const [away, home] = sides.map((team) => table.get(team)?.[key] ?? null);
          const rank = (team: number) => { const n = place(team, key); return n ? ordinal(n) : null; };
          return { label, away, home, low, show: (n) => showRate(key, n), notes: [rank(sides[0]), rank(sides[1])] };
        })} />
        <h2>Leaders</h2><MatchupLeaders d={d} teamIds={sides} league={0} gameType={game.preseason ? 9 : 0} browse={browse} />
      </section>
      <Lines d={d} team={sides[1]} open={open} />
    </div>
    <div className="matchup-columns matchup-lower">
      <Form d={d} team={sides[0]} sample={samples[0]} open={open} />
      <section aria-label="Season series"><h2>Season series</h2>
        <ol className="series-list">{series.slice(0, 6).map((g) => <li key={g.day}>
          <time dateTime={g.day}>{shortDay(g.day)}</time><span>{abbreviation(d, g.teams[1])} at {abbreviation(d, g.teams[0])}</span>
          <span>{g.result ? `${g.result.away}–${g.result.home}${g.result.finish === "REG" ? "" : " " + g.result.finish}` : g.day === game.day ? "This game" : "To play"}</span>
        </li>)}</ol>
      </section>
      <Form d={d} team={sides[1]} sample={samples[1]} open={open} />
    </div>
    <p className="fine-print">Lines are the ones stored in your save. Clubs can change them before the game, and the goalie shown first may not start.
      Rates cover {game.preseason ? "preseason" : "regular-season"} games through {d.overview.simulationDate ? shortDay(d.overview.simulationDate) : "the latest save"}, ranked across the NHL.</p>
  </div>;
}

function Lines({ d, team, open }: { d: League; team: number; open: (team: number, p: Player) => void }) {
  const saved = savedLines(d, team);
  const find = (slot: string) => d.players.find((p) => p.playerId === saved[slot] && p.team === team);
  const rows = UNITS[0].rows.map((row) => ({ ...row, players: row.slots.map((slot) => ({ slot, p: find(slot) })) })).filter((r) => r.players.some((x) => x.p));
  return <section className="lineup-card" aria-label={d.teams[team] + " lineup"}><h2>{nameParts(d.teams[team]).nickname} lineup</h2>
    {rows.map((row) => <div key={row.label} className="lineup-row" data-size={row.players.length}>
      {row.players.map(({ slot, p }) => p ? <button key={slot} onClick={() => open(team, p)}>
        <Avatar p={p} /><FitName name={p.name} /><small>{row.label === "Goalies" ? slotName(slot) : p.position}</small><b>{p.bio.overall ?? "—"}</b>
      </button> : <span key={slot}>Open</span>)}
    </div>)}
    {!rows.length && <p>No lineup is stored for this club.</p>}
  </section>;
}

function Form({ d, team, sample, open }: { d: League; team: number; sample: ReturnType<typeof clubSample>; open: (team: number, p: Player) => void }) {
  const hurt = d.players.filter((p) => p.team === team && p.injury);
  const games = d.overview.season.games.filter((g) => clubResult(g, team) && sample.recent.some((r) => r.day === g.day)).reverse();
  return <section aria-label={d.teams[team] + " form"}><h2>{nameParts(d.teams[team]).nickname} form</h2>
    <ol className="form-list">{games.map((g) => {
      const r = clubResult(g, team)!, box = boxOf(g);
      return <li key={g.day} data-outcome={r.outcome}><time dateTime={g.day}>{shortDay(g.day)}</time><Crest d={d} team={r.opponent} />
        <span>{r.home ? "vs" : "at"} {abbreviation(d, r.opponent)}</span>
        <small>{box ? `${(r.home ? box.home : box.away).shots}–${(r.home ? box.away : box.home).shots} shots` : ""}</small>
        <b>{r.outcome === "W" ? "W" : "L"} {r.scored}–{r.allowed}{r.finish === "REG" ? "" : " " + r.finish}</b></li>;
    })}</ol>
    {!games.length && <p>No completed games in this stage.</p>}
    <h2>Goalies</h2>
    {sample.goalies.map(({ player, v }) => <button className="goalie-row" key={player.offset} onClick={() => open(team, player)}>
      <Avatar p={player} /><FitName name={player.name} /><span>{[v.wins, v.losses, v.otl].map((n) => n ?? "—").join("–")}</span>
      <b>{decimal("save_pct", v.save_pct)}</b><b>{decimal("gaa", v.gaa)}</b></button>)}
    {!sample.goalies.length && <p>No goalie has played yet.</p>}
    <h2>Injured</h2>
    {hurt.length ? hurt.map((p) => <button className="goalie-row" key={p.offset} onClick={() => open(team, p)}>
      <Avatar p={p} /><FitName name={p.name} /><span>{p.position}</span><b>{p.injury!.back ? "Back " + shortDay(p.injury!.back) : "Out"}</b></button>) : <p>Everyone is healthy.</p>}
  </section>;
}
