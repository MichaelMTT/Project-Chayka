import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import { deadlineView } from "../franchise/deadlineView.mts";
import type { League } from "../franchise/types.mts";
import { go } from "./store";

const limit = 4;

export function DeadlineActivity({
  l,
  view,
}: {
  l: League;
  view: ReturnType<typeof deadlineView>;
}) {
  const { offers, competition, listed, completed } = view;
  return (
    <>
      {offers.length > 0 && (
        <>
          <button onClick={() => go("Trades", "Offers")}>See the offers</button>
          <h3>Clubs making offers</h3>
          <ul>
            {offers.slice(0, limit).map((offer) => (
              <li key={offer.id}>
                <strong>{clubName(clubOf(l, offer.club))}</strong>
                {offer.targets.length > 0 &&
                  " wants " + offer.targets.map((target) => target.name).join(", ")}
                {" · Answer by "}
                {shortDate(offer.until)}
              </li>
            ))}
          </ul>
          {competition.length > 0 && (
            <p>
              <strong>Competing bids</strong>
              {" · "}
              {competition
                .slice(0, limit)
                .map(({ name, count }) => `${name} (${count} clubs)`)
                .join(", ")}
              {competition.length > limit && ` and ${competition.length - limit} more`}
            </p>
          )}
        </>
      )}
      {listed.length > 0 && (
        <>
          <h3>Your trade block</h3>
          <p>
            {listed
              .slice(0, limit)
              .map(({ name }) => name)
              .join(", ")}
            {listed.length > limit && ` and ${listed.length - limit} more`}
          </p>
        </>
      )}
      <h3>Completed trades in the last seven days</h3>
      {completed.length ? (
        <>
          <ul>
            {completed.slice(0, limit).map((move) => (
              <li key={move.i}>
                <time dateTime={move.date}>{shortDate(move.date)}</time>
                {" · "}
                {move.text}
              </li>
            ))}
          </ul>
          <button onClick={() => go("Trades", "Log")}>Trade history</button>
        </>
      ) : (
        <p>No trades recorded.</p>
      )}
    </>
  );
}
