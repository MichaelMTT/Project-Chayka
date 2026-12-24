import type { Box, BoxSide, League, Player } from "../types";
import { boxOf, savesBy, type SkaterLine } from "../models/boxScore.mts";
import type { Game } from "../models/gameContext.mjs";
import { abbreviation } from "../models/matchStyle";
import { nameParts } from "../models/nhlClubs.mjs";
import { fmt, pos } from "../models/format";
import { skatersFor } from "../state/gameBoxes.mts";
import { Avatar, Crest } from "./Artwork";
import { Compare } from "./Compare";
import { FitName } from "./FitName";
import { useSort, type Column } from "./SortHeading";

const pair = (box: Box): [BoxSide, BoxSide] => [box.away, box.home];
type Open = (p: Player) => void;

/** Goals and shots by period, as on a scoreboard. */
export function LineScore({ d, game }: { d: League; game: Game }) {
  const box = boxOf(game);
  if (!box) return null;
  const sides = pair(box), result = game.result!;
  const extra = result.finish !== "REG", shootout = result.finish === "SO";
  const row = (kind: string, i: number, cells: (number | string)[], total: number) => <tr key={kind + i}>
    <th scope="row"><Crest d={d} team={game.teams[1 - i]} />{abbreviation(d, game.teams[1 - i])}</th>
    {cells.map((c, n) => <td key={n}>{c}</td>)}<td>{total}</td></tr>;
  const head = (title: string) => <tr><th scope="col">{title}</th>{["1", "2", "3"].map((n) => <th scope="col" key={n}>{n}</th>)}{extra && <th scope="col">OT</th>}{shootout && <th scope="col">SO</th>}<th scope="col">Total</th></tr>;
  return <div className="line-score">
    <table><thead>{head("Goals")}</thead><tbody>{sides.map((s, i) => row("g", i, [...s.goals, ...(extra ? [s.overtime] : []), ...(shootout ? [s.shootout] : [])], i ? result.home : result.away))}</tbody></table>
    <table><thead>{head("Shots")}</thead><tbody>{sides.map((s, i) => { const p = s.shotPeriods; return row("s", i,
      [...(p ?? ["—", "—", "—"]), ...(extra ? [p ? s.shots - p[0] - p[1] - p[2] : "—"] : []), ...(shootout ? [""] : [])], s.shots); })}</tbody></table>
  </div>;
}

export function TeamNumbers({ game }: { game: Game }) {
  const box = boxOf(game);
  if (!box) return null;
  const [a, h] = pair(box);
  const saves = [savesBy(h), savesBy(a)], rate = (n: number, s: BoxSide) => (s.shots - s.emptyNet ? (n / (s.shots - s.emptyNet)).toFixed(3).replace(/^0/, "") : null);
  return <Compare rows={[
    { label: "Shots", away: a.shots, home: h.shots },
    { label: "Saves", away: saves[0], home: saves[1], notes: [rate(saves[0], h), rate(saves[1], a)] },
    { label: "Power play goals", away: a.ppGoals, home: h.ppGoals, notes: [`of ${a.ppChances}`, `of ${h.ppChances}`] },
    { label: "Faceoffs won", away: a.faceoffs, home: h.faceoffs },
    { label: "Penalty minutes", away: a.pim, home: h.pim, low: true },
    ...(a.shGoals + h.shGoals ? [{ label: "Shorthanded goals", away: a.shGoals, home: h.shGoals }] : []),
    ...(a.emptyNet + h.emptyNet ? [{ label: "Empty net goals", away: a.emptyNet, home: h.emptyNet }] : []),
  ]} />;
}

/** The people the save names for a game: stars, the winning goal and both goalies. */
export function GamePeople({ d, game, open }: { d: League; game: Game; open?: Open }) {
  const box = boxOf(game);
  if (!box) return null;
  const person = (id: number | null) => (id === null ? undefined : d.players.find((p) => p.playerId === id));
  const rows: [string, Player | undefined][] = [
    ...box.stars.map((id, i) => [["First star", "Second star", "Third star"][i], person(id)] as [string, Player | undefined]),
    [game.result!.finish === "SO" ? "Shootout winner" : "Winning goal", person(box.winner)],
    ...pair(box).map((s, i) => [`${abbreviation(d, game.teams[1 - i])} goalie`, person(s.goalie)] as [string, Player | undefined]),
  ];
  return <ul className="game-people">{rows.map(([label, p]) => p && <li key={label}>
    <button disabled={!open} onClick={() => open?.(p)}><Avatar p={p} /><span><FitName name={p.name} /><small>{label}</small></span><Crest d={d} team={p.team} /></button></li>)}</ul>;
}

const columns: Column<SkaterLine>[] = [
  { key: "name", label: "Skater", value: (l) => l.player.name },
  { key: "goals", label: "G", value: (l) => l.goals }, { key: "assists", label: "A", value: (l) => l.assists },
  { key: "points", label: "PTS", value: (l) => l.points }, { key: "plus_minus", label: "+/-", value: (l) => l.plus_minus },
  { key: "shots", label: "S", value: (l) => l.shots }, { key: "hits", label: "HIT", value: (l) => l.hits },
  { key: "blocks", label: "BLK", value: (l) => l.blocks }, { key: "pim", label: "PIM", value: (l) => l.pim },
  { key: "toi", label: "TOI", value: (l) => l.toi },
];
function Skaters({ d, team, lines, open }: { d: League; team: number; lines: SkaterLine[]; open: Open }) {
  const { rows, headings } = useSort(lines, columns);
  return <section aria-label={d.teams[team] + " skaters"}><h2>{nameParts(d.teams[team]).nickname}</h2>
    <div className="sheet"><table><thead><tr>{headings}</tr></thead><tbody>{rows.map((l) => <tr key={l.player.offset} className="player-hit-row" onClick={() => open(l.player)}>
      <td><button><Avatar p={l.player} />{l.player.name}<small>{pos(l.player)}</small></button></td>
      {columns.slice(1, -1).map((c) => <td key={c.key}>{c.value(l)}</td>)}<td>{fmt("toi_avg", l.toi)}</td></tr>)}</tbody></table></div>
  </section>;
}

export function SkaterTables({ d, game, open }: { d: League; game: Game; open: Open }) {
  const both = [game.teams[1], game.teams[0]].map((team) => ({ team, lines: skatersFor(d, game, team) }));
  if (!both.some((b) => b.lines)) return <p className="fine-print">
    Skater lines are missing for this game. The save keeps season totals only, so Blue Line works out who scored from the change between two saves. Save after each game and open that save here to fill them in.</p>;
  return <div className="skater-boxes">{both.map(({ team, lines }) => lines
    ? <Skaters key={team} d={d} team={team} lines={lines} open={open} />
    : <p key={team} className="fine-print">Skater lines are missing for the {nameParts(d.teams[team]).nickname}. They may have played more than once between your saves.</p>)}</div>;
}
