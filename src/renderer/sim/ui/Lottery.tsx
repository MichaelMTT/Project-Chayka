import { useState, type CSSProperties } from "react";
import { clubName, clubOf } from "../franchise/core.mts";
import {
  lotteryField,
  lotteryResult,
  movedText,
  nameOf,
  type LotteryPick,
} from "../franchise/events.mts";
import { seasonDates } from "../franchise/create.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "./bits";
import { Top } from "./Layout";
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
  const club = last && clubOf(l, last.clubId),
    own = picks.find((x) => x.clubId === l.user);
  // Clubs whose place is not known yet. The order is the one before the draw, so it tells nothing.
  const left = lotteryField(l).filter(
    (c) => !picks.slice(hidden).some((x) => x.clubId === c.clubId),
  );
  const waiting = !!own && left.some((c) => c.clubId === l.user);
  return (
    <main className="work fx-page fx-lottery">
      <Top title="Draft lottery" note={`${seasonDates(l.season).draft.slice(0, 4)} draft`}>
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
      <div className="fx-draw">
        <section
          className="fx-draw-stage"
          style={{ "--spot": club?.field ?? "#2c4a68" } as CSSProperties}
          data-last={(seen > 0 && hidden === 0) || undefined}
          aria-label="The draw"
        >
          <div className="fx-drawn" role="status" key={seen}>
            {last && club ? (
              <>
                <b>{last.place}</b>
                <Crest club={club} size={300} />
                <div>
                  <h2>{hidden ? clubName(club) : `${clubName(club)} pick first`}</h2>
                  <p>
                    {movedText(last)}. Place {last.before} before the draw
                    {last.share > 0 &&
                      `, with a ${percent(last.share)} chance in the first one`}.{" "}
                    {held(l, last) && `${held(l, last)}.`}
                  </p>
                </div>
              </>
            ) : (
              <div>
                <h2>Who picks first?</h2>
                <p>
                  {picks.length} clubs missed the playoffs. Two draws decide who moves up. You see
                  the order from pick {picks.length} to the first.
                </p>
              </div>
            )}
          </div>
          <div className="fx-draw-left" aria-label="Clubs still in the draw">
            {hidden > 0 ? (
              left.map((c) => (
                <span
                  key={c.clubId}
                  data-mine={c.clubId === l.user || undefined}
                  title={`${clubName(clubOf(l, c.clubId))}, ${percent(c.share)}`}
                >
                  <Crest club={clubOf(l, c.clubId)} size={64} />
                </span>
              ))
            ) : (
              <p>That is the order of the first round.</p>
            )}
          </div>
          {own && (
            <p className="fx-draw-own" data-in={waiting || undefined}>
              {waiting
                ? seen
                  ? `${clubOf(l, l.user).nickname} are still in it. ${left.length} ${left.length === 1 ? "club is" : "clubs are"} left.`
                  : `${clubOf(l, l.user).nickname} have a ${percent(lotteryField(l).find((c) => c.clubId === l.user)!.share)} chance in the first draw.`
                : `${clubOf(l, l.user).nickname} are in place ${own.place}. ${movedText(own)}.`}
            </p>
          )}
        </section>
        <ol className="fx-draw-order" aria-label="Draft order">
          {picks.map((x, i) => {
            const open = i >= hidden;
            return (
              <li
                key={x.place}
                data-open={open || undefined}
                data-now={(seen > 0 && i === hidden) || undefined}
                data-mine={(open && x.clubId === l.user) || undefined}
              >
                <b>{x.place}</b>
                {open ? (
                  <>
                    <Crest club={clubOf(l, x.clubId)} size={34} />
                    <span>{clubOf(l, x.clubId).nickname}</span>
                    <small>{movedText(x)}</small>
                  </>
                ) : (
                  <span aria-label="Not shown yet" />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
