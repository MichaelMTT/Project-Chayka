import type { CSSProperties } from "react";
import type { Side } from "../engine/contract.mts";
import { nameOf, seriesText } from "../franchise/events.mts";
import { recordNow } from "../franchise/preview.mts";
import { points, recordText, savePct, threes } from "../franchise/records.mts";
import { linesNow, nextUserGame, stageOf } from "../franchise/season.mts";
import { stakesOf } from "../franchise/stakes.mts";
import type { Game, League } from "../franchise/types.mts";
import { Crest } from "../ui/parts";
import type { MatchController } from "./controller.mts";
import { useFace } from "./EventCard";
import { sheetNow } from "./orders.mts";

/** Over the rink until the puck drops: who is here, who is in net, and what is at stake */
export function Pregame({
  l,
  game,
  match,
  side,
  onLines,
}: {
  l: League;
  game: Game;
  match: MatchController;
  side: Side | null;
  onLines: () => void;
}) {
  const { setup } = match,
    face = useFace(setup);
  const series = l.series.find((s) => s.id === game.series);
  const stakes = side && nextUserGame(l)?.id === game.id ? stakesOf(l) : [];
  return (
    <div className="mx-break mx-pregame" role="region" aria-label="Before the game">
      <div className="mx-pre-clubs">
        {([1, 0] as const).map((i) => {
          const t = setup.teams[i],
            stats = linesNow(l, t.clubId);
          // A change made on the bench before the start already counts.
          const start = sheetNow(setup, i ? "away" : "home", match.receipts).lines.goalies[0];
          const goalie = t.players.find((p) => p.id === start),
            saves = stats[start],
            pct = saves && savePct(saves);
          const best = t.players
            .filter((p) => p.position !== "G" && stats[p.id] && points(stats[p.id]))
            .sort((a, b) => points(stats[b.id]) - points(stats[a.id]))[0];
          return (
            <section
              key={t.clubId}
              aria-label={t.name}
              data-side={i ? "away" : "home"}
              style={{ "--club": t.colors.field } as CSSProperties}
            >
              <Crest club={{ short: t.short, name: t.name, ...t.colors }} size={150} />
              <h2>{t.name}</h2>
              <p>{recordText(recordNow(l, t.clubId, false))}</p>
              <ul>
                {goalie && (
                  <li>
                    {face(goalie, 120)}
                    <span>
                      <b title={goalie.name}>
                        {goalie.name.split(" ").slice(1).join(" ") || goalie.name}
                      </b>
                      <small>Starts in goal{pct ? `, ${threes(pct)} save percentage` : ""}</small>
                    </span>
                  </li>
                )}
                {best && (
                  <li>
                    {face(best, 120)}
                    <span>
                      <b>{best.name}</b>
                      <small>
                        {stats[best.id].g} G, {stats[best.id].a} A
                      </small>
                    </span>
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="mx-pre-start">
        <div>
          <h3>
            {stageOf(l, game)}
            {series && (series.wins[0] || series.wins[1])
              ? `, ${seriesText(series, nameOf(l))}`
              : ""}
          </h3>
          {stakes.map((s) => (
            <p key={s.id}>{s.text}</p>
          ))}
        </div>
        <div className="mx-break-actions">
          <button className="primary" autoFocus onClick={() => match.play(true)}>
            Drop the puck
          </button>
          {side && <button onClick={onLines}>Change lines</button>}
        </div>
      </div>
    </div>
  );
}
