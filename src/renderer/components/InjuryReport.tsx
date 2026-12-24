import { injuryText } from "../models/feedback.mjs";
import { useState } from "react";
import type { League, Player } from "../types";
type Props = { data: League; browse: (team: number, p?: Player) => void };
export function Injuries({ data: d, browse }: Props) {
  const [all, set] = useState(false);
  const players = d.players.filter(
    (p) =>
      all || p.team === d.controlledTeam || p.team === d.overview.affiliate,
  );
  const injured = players.filter((p) => p.injury);
  return (
    <>
      <div className="seasonHead">
        <p>{players.length.toLocaleString()} player records checked</p>
        <button onClick={() => set(!all)}>
          {all ? "Organization" : "All teams"}
        </button>
      </div>
      <p>
        Return dates come from the save and may appear before an in-game update.
        Unmapped codes can still have a diagnosis in NHL 27.
      </p>
      <div className="scrollbox">
        {injured.length ? (
          injured.map((p) => (
            <button
              key={p.offset}
              className="event"
              onClick={() => browse(p.team, p)}
            >
              <strong>
                {p.name} · {d.teams[p.team]}
              </strong>
              <br />
              {injuryText(p.injury!)}
            </button>
          ))
        ) : (
          <p>No injury flags found.</p>
        )}
      </div>
    </>
  );
}
