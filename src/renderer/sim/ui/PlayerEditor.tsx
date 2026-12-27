import { useState } from "react";
import { BEST, canStillGrow, editPlayer, LEAST } from "../franchise/commissioner.mts";
import { likely } from "../franchise/growth.mts";
import { overallAs } from "../franchise/core.mts";
import type { League, Player, Ratings } from "../franchise/types.mts";
import { skillNames, skillsOf } from "./skills";
import { act } from "./store";

/** Commissioner tool for the ratings of any player */
export function PlayerEditor({ l, p }: { l: League; p: Player }) {
  const [ratings, setRatings] = useState<Ratings>(p.ratings);
  const [peak, setPeak] = useState(likely(l, p));
  const young = canStillGrow(l, p);
  const now = overallAs(ratings, p.position);
  const field = (label: string, value: number, set: (v: number) => void) => (
    <label key={label}>
      {label}
      <input
        type="number"
        required
        min={LEAST}
        max={BEST}
        value={value || ""}
        onChange={(e) => set(Math.round(+e.target.value))}
      />
    </label>
  );
  return (
    <section>
      <h2>Edit the ratings</h2>
      <p className="fx-muted">
        Commissioner tool. Overall with these ratings: <b>{now}</b>
      </p>
      <form
        className="fx-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(
            (n) => editPlayer(n, p.id, ratings, young ? Math.max(peak, now) : undefined),
            `${p.name}'s ratings are changed.`,
          );
        }}
      >
        {skillsOf(p).map((k) =>
          field(skillNames[k], ratings[k], (v) => setRatings({ ...ratings, [k]: v })),
        )}
        {young && field("Will probably reach", peak, setPeak)}
        <button className="primary">Save ratings</button>
      </form>
    </section>
  );
}
