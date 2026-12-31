import { useMemo } from "react";
import { stakesOf } from "../franchise/stakes.mts";
import type { League } from "../franchise/types.mts";
import { openSubject } from "../pages/Inbox";
import { Badge } from "./PlayerCard";

/** What the next game can change, over the schedule on Home. The first line is the biggest. */
export function Stakes({ l }: { l: League }) {
  const list = useMemo(() => stakesOf(l), [l]);
  if (!list.length) return null;
  return (
    <ul className="fx-stakes" aria-label="What is at stake">
      {list.map(({ id, text, playerId, about }) => {
        const p = playerId ? l.players[playerId] : undefined;
        return (
          <li key={id}>
            {p && <Badge l={l} p={p} size="small" />}
            {about ? (
              <button onClick={() => openSubject(about)}>{text}</button>
            ) : (
              <span>{text}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
