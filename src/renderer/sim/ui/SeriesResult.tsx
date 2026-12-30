import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import { seriesOutcome, summer } from "../franchise/events.mts";
import { roundName } from "../franchise/season.mts";
import { trophyWon } from "../franchise/trophies.mts";
import type { League } from "../franchise/types.mts";
import { go, openGame, watchGame, type Page } from "./store";

export function SeriesResult({ l }: { l: League }) {
  const r = seriesOutcome(l);
  if (!r) return null;
  // Once the next round is under way, this is old news. The recap still shows it on its day.
  if (
    l.schedule.some(
      (g) => g.result && g.series && g.date > r.game.date && [g.home, g.away].includes(l.user),
    )
  )
    return null;
  const trophy = trophyWon(l);
  const name = (id: string) => clubName(clubOf(l, id));
  const watch = r.eliminated && l.schedule.find((g) => g.series && !g.result && g.date === l.date);
  const milestone = l.phase === "Playoffs" ? undefined : summer(l).find((m) => m.state === "now");
  return (
    <section className="fx-alert fx-actions" aria-label="Series result">
      <strong>
        {trophy && r.title !== "Champions" ? trophy.name : r.title} · {roundName(l, r.round)} vs{" "}
        {name(r.opponent)} · {r.tally.join("–")}
      </strong>
      <button onClick={() => openGame(r.game.id)}>
        Game {r.tally[0] + r.tally[1]} · {shortDate(r.game.date)} · {r.score.join("–")}
      </button>
      <button onClick={() => go("League", "Playoffs")}>Bracket</button>
      {milestone ? (
        <>
          <button onClick={() => go("League", "History")}>Season review</button>
          <button onClick={() => go(milestone.page as Page, milestone.tab)}>
            {milestone.name} · {shortDate(milestone.date)}
          </button>
        </>
      ) : (
        <>
          {r.pending && "Opponent pending"}
          {watch && (
            <button onClick={() => void watchGame(watch)}>
              Watch {clubOf(l, watch.away).short} at {clubOf(l, watch.home).short}
            </button>
          )}
          <button onClick={() => go("Calendar")}>
            {r.next ? "Calendar vs " + name(r.next) : r.pending ? "Calendar" : "Follow playoffs"}
          </button>
        </>
      )}
    </section>
  );
}
