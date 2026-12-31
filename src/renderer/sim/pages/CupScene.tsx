import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clubName, clubOf, seasonLabel } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";
import { Crest } from "../ui/parts";
import { TrophyArt } from "../ui/Trophy";

const cup = { kind: "cup", name: "champions" } as const;
/** How long each shot stays, in milliseconds. The last one waits for the user. */
const shots = [2600, 2800, 3200];

/** The user's club has won: the trophy in a few close shots, then the club beside it */
export function CupScene({ l, done }: { l: League; done: () => void }) {
  const h = l.history[0],
    club = clubOf(l, h.champion),
    end = shots.length;
  const [at, cutTo] = useState(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? end : 0,
  );
  useEffect(() => {
    if (at === end) return;
    const t = setTimeout(() => cutTo(at + 1), shots[at]);
    return () => clearTimeout(t);
  }, [at]);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  // The newest champions are on the first band in the first season, and on the second after it.
  const band = 112 + 78 * Math.min(l.history.length - 1, 1);
  const views = [
    "95 -4 210 118",
    `112 ${band - 8} 176 99`,
    `130 ${band + 22} 140 79`,
    "0 0 400 300",
  ];
  return (
    <dialog
      ref={box}
      onCancel={(e) => {
        e.preventDefault();
        if (at < end) cutTo(end);
        else done();
      }}
      className="fx-cupscene"
      aria-label="Champions"
      data-shot={at === end ? "end" : at}
      style={{ "--spot": club.field } as CSSProperties}
    >
      <div className="fx-cupscene-shot" key={at}>
        <TrophyArt l={l} trophy={cup} view={views[at]} />
      </div>
      {at < end ? (
        <button key="skip" autoFocus onClick={() => cutTo(end)}>
          Skip
        </button>
      ) : (
        <div className="fx-cupscene-words">
          <Crest club={club} size={200} />
          <h1>{clubName(club)}</h1>
          <p>{seasonLabel(h.year)} champions</p>
          <button className="primary" autoFocus onClick={done}>
            See how it was won
          </button>
        </div>
      )}
    </dialog>
  );
}
