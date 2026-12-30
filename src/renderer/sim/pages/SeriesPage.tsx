import { useMemo } from "react";
import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import { finishText } from "../franchise/eras.mts";
import { nameOf, seriesText, seriesView, type Scorer } from "../franchise/events.mts";
import { roundName } from "../franchise/season.mts";
import type { League, Series } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Versus } from "../ui/parts";
import { PlayerList } from "../ui/PlayerCard";
import { keep, openGame, seriesKey } from "../ui/store";
import { Matchup } from "./Preview";

/** Every game of a series, played or still to come */
export function SeriesGames({ l, s }: { l: League; s: Series }) {
  const { games } = useMemo(() => seriesView(l, s), [l, s]);
  return (
    <table className="fx-table fx-spread">
      <thead>
        <tr>
          <th>Game</th>
          <th data-text>Date</th>
          <th data-text>Away</th>
          <th data-text>Home</th>
          <th>Score</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {games.map((g) => {
          const r = g.game?.result;
          return (
            <tr key={g.number}>
              <td>{g.number}</td>
              <td data-text>
                {g.game ? shortDate(g.game.date) : g.maybe ? "If needed" : "To be decided"}
              </td>
              {[g.away, g.home].map((id, i) => (
                <td
                  key={id}
                  data-text
                  className={r && !(r.score[1 - i] > r.score[i]) ? "fx-muted" : ""}
                >
                  <ClubCell l={l} id={id} />
                </td>
              ))}
              <td>
                {r ? (
                  <button
                    className="fx-score"
                    aria-label={`Game ${g.number}, ${r.score[1]} to ${r.score[0]}. Open the report`}
                    onClick={() => openGame(g.game!.id)}
                  >
                    {r.score[1]}–{r.score[0]} {finishText(r.finish)}
                  </button>
                ) : (
                  "—"
                )}
              </td>
              <td>
                {g.game && (
                  <button
                    aria-label={`${r ? "Report" : "Preview"} of game ${g.number}`}
                    onClick={() => openGame(g.game!.id)}
                  >
                    {r ? "Report" : "Preview"}
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
export function SeriesPage({ l, s }: { l: League; s: Series }) {
  const v = useMemo(() => seriesView(l, s), [l, s]);
  const [home, away] = s.clubs;
  const played = s.wins[0] + s.wins[1],
    name = nameOf(l);
  const colors = [clubOf(l, away).field, clubOf(l, home).field] as [string, string];
  const line = new Map(v.scorers.map((x) => [x.id, x]));
  const count = (x: Scorer) => `${x.g} G, ${x.a} A`;
  return (
    <div className="fx-fill fx-seriespage">
      <Matchup l={l} g={{ home, away }}>
        <strong>
          {s.wins[1]}–{s.wins[0]}
        </strong>
        <span>{roundName(l, s.round)}</span>
        <span>{seriesText(s, name)}</span>
        <button onClick={() => keep(seriesKey, "")}>All series</button>
      </Matchup>
      <Grid cols="minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr)">
        <Panel title="Games">
          <SeriesGames l={l} s={s} />
        </Panel>
        <Panel title="Leading scorers">
          {[away, home].map((id) => {
            const list = v.scorers
              .filter((x) => x.clubId === id && l.players[x.id])
              .slice(0, 4)
              .map((x) => l.players[x.id]);
            return (
              <div key={id}>
                <h3>{clubName(clubOf(l, id))}</h3>
                {list.length ? (
                  <PlayerList
                    l={l}
                    list={list}
                    about={(p) => `${p.position}, ${count(line.get(p.id)!)}`}
                    note={(p) => line.get(p.id)!.g + line.get(p.id)!.a}
                  />
                ) : (
                  <Empty>{played ? "No goals yet." : "The series has not started."}</Empty>
                )}
              </div>
            );
          })}
        </Panel>
        <Panel title="The series in numbers">
          <Versus label="Goals" a={v.goals[1]} b={v.goals[0]} colors={colors} />
          <Versus label="Shots" a={v.shots[1]} b={v.shots[0]} colors={colors} />
          <Versus
            label="Shooting"
            a={v.shots[1] ? v.goals[1] / v.shots[1] : null}
            b={v.shots[0] ? v.goals[0] / v.shots[0] : null}
            colors={colors}
            show={(n) => (n * 100).toFixed(1) + "%"}
          />
          <dl className="fx-facts">
            <div>
              <dt>Games played</dt>
              <dd>
                {played} of up to {l.config.bestOf}
              </dd>
            </div>
            <div>
              <dt>Decided in overtime</dt>
              <dd>{v.overtime}</dd>
            </div>
            <div>
              <dt>Home ice</dt>
              <dd>{name(home)}</dd>
            </div>
          </dl>
        </Panel>
      </Grid>
    </div>
  );
}
