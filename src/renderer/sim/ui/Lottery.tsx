import { useState } from "react";
import { clubName, clubOf } from "../franchise/core.mts";
import {
  lotteryField,
  lotteryResult,
  movedText,
  nameOf,
  type LotteryPick,
} from "../franchise/events.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "./bits";
import { Grid, Panel, Top } from "./Layout";
import { Crest, Empty } from "./parts";

/*
 * How many picks were shown, for each career on this computer. The result itself is in the career,
 * so losing this only means the draw can be watched again.
 */
const seenKey = "project-chayka-lottery";
const read = (): Record<string, number> => {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};
/** The draw of this summer, and how many of its picks the user has seen. The last pick comes first. */
export function useLottery(l: League) {
  const id = `${l.id}-${l.season}`;
  const [, redraw] = useState(0);
  const picks = lotteryResult(l),
    saved = Number(read()[id]);
  const seen = Math.min(picks?.length ?? 0, Math.max(0, Math.floor(saved) || 0));
  const show = (n: number) => {
    try {
      const { [id]: _, ...rest } = read();
      const kept = Object.entries(rest).slice(-19);
      localStorage.setItem(seenKey, JSON.stringify(Object.fromEntries([...kept, [id, n]])));
    } catch {
      // Without storage the result is shown at once on the Draft page.
    }
    redraw((x) => x + 1);
  };
  return { picks, seen, show };
}
const percent = (v: number) => (v ? (v * 100).toFixed(1) + "%" : "None");
/** The odds of every club in the draw */
export function LotteryOdds({ l }: { l: League }) {
  const field = lotteryField(l);
  if (field.length < 2) return <Empty>This league has no lottery.</Empty>;
  return (
    <table className="fx-table fx-spread">
      <thead>
        <tr>
          <th>Place</th>
          <th data-text>Club</th>
          <th title="Share of the combinations in the first draw">First draw</th>
        </tr>
      </thead>
      <tbody>
        {field.map((c) => (
          <tr key={c.clubId} data-mine={c.clubId === l.user || undefined}>
            <td>{c.before}</td>
            <td data-text>
              <ClubCell l={l} id={c.clubId} />
            </td>
            <td>{percent(c.share)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
const held = (l: League, x: LotteryPick) =>
  x.owner === x.clubId ? "" : `Pick held by ${nameOf(l)(x.owner)}`;
/** The first picks after the draw */
export function LotteryOrder({ l, picks }: { l: League; picks: LotteryPick[] }) {
  return (
    <table className="fx-table fx-spread">
      <thead>
        <tr>
          <th>Pick</th>
          <th data-text>Club</th>
          <th data-text>Lottery</th>
        </tr>
      </thead>
      <tbody>
        {picks.map((x) => (
          <tr key={x.place} data-mine={x.owner === l.user || undefined}>
            <td>{x.place}</td>
            <td data-text>
              <ClubCell l={l} id={x.owner} />
            </td>
            <td data-text>{x.owner === x.clubId ? movedText(x) : `From ${nameOf(l)(x.clubId)}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
/** The draw, one pick at a time from the last to the first. The user sets the pace. */
export function Lottery({
  l,
  picks,
  seen,
  show,
  done,
}: {
  l: League;
  picks: LotteryPick[];
  seen: number;
  show: (n: number) => void;
  done: () => void;
}) {
  const hidden = picks.length - seen,
    last = seen ? picks[hidden] : undefined;
  const club = last && clubOf(l, last.clubId);
  return (
    <main className="work fx-page fx-lottery">
      <Top title="Draft lottery" note="The draw is already part of your career.">
        {hidden > 0 && <button onClick={() => show(picks.length)}>Show all</button>}
        <button
          key={hidden ? "next" : "done"}
          className="primary"
          autoFocus
          onClick={hidden ? () => show(seen + 1) : done}
        >
          {hidden ? `Show pick ${hidden}` : "Continue"}
        </button>
      </Top>
      <Grid cols="minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr)">
        <Panel title="Before the draw">
          <LotteryOdds l={l} />
        </Panel>
        <Panel title={last ? `Pick ${last.place}` : "The first picks"}>
          <div className="fx-drawn" role="status" key={seen}>
            {last && club ? (
              <>
                <Crest club={club} size={190} />
                <strong>{clubName(club)}</strong>
                <span>
                  {movedText(last)}. They had place {last.before} before the draw.
                </span>
                {held(l, last) && <span>{held(l, last)}</span>}
              </>
            ) : (
              <p>
                {picks.length} clubs missed the playoffs. Two draws decide who moves up. The order
                is shown from pick {picks.length} to the first.
              </p>
            )}
          </div>
        </Panel>
        <Panel title="Draft order">
          <table className="fx-table fx-spread">
            <thead>
              <tr>
                <th>Pick</th>
                <th data-text>Club</th>
                <th data-text>Lottery</th>
              </tr>
            </thead>
            <tbody>
              {picks.map((x, i) => {
                const open = i >= hidden;
                return (
                  <tr key={x.place} data-mine={(open && x.clubId === l.user) || undefined}>
                    <td>{x.place}</td>
                    <td data-text>
                      {open ? (
                        <ClubCell l={l} id={x.clubId} />
                      ) : (
                        <span className="fx-muted">—</span>
                      )}
                    </td>
                    <td data-text>{open && movedText(x)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </Grid>
    </main>
  );
}
