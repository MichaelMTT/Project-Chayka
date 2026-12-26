import { useState } from "react";
import { dress, looksFor, originalLooks } from "../franchise/art.mts";
import type { League } from "../franchise/types.mts";
import { canUseArt, chooseArt, forgetArt, useArt } from "./art";
import { act, fail } from "./store";

/** Settings for pictures from a folder of the user. */
export function ArtFolder({ l }: { l?: League }) {
  const { art, name } = useArt();
  const [agreed, agree] = useState(false);
  if (!canUseArt)
    return <p className="fx-muted">Your own pictures work in the installed game only.</p>;
  if (!art)
    return (
      <>
        <p>
          Show club logos, player photos and flags from a folder on this computer. The game reads
          them there and copies nothing.
        </p>
        <label className="fx-check">
          <input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} />I may
          use these pictures, and keep them to myself.
        </label>
        <div className="fx-actions">
          <button disabled={!agreed} onClick={() => chooseArt().catch(fail)}>
            Choose folder
          </button>
        </div>
      </>
    );
  // Only a career with invented players can change its clubs. A roster file brings its own.
  const own = l?.source.kind === "original" ? l.clubs : null;
  const looks = own && looksFor(art, own.length),
    plain = originalLooks(own?.length ?? 32);
  const original = own?.every((c, i) => c.nickname === plain[i]?.nickname);
  const found = art.logos.size + art.faces.size + art.flags.size;
  return (
    <>
      <p>
        {found
          ? `${name}: ${art.logos.size} logos, ${art.faces.size} player photos and ${art.flags.size} flags.`
          : `${name} has no tables the game can read, so nothing changes.`}
      </p>
      <p className="fx-muted">
        A photo appears when a player has the same name and birth date. Invented players have none.
      </p>
      <div className="fx-actions">
        {looks && original && (
          <button
            className="primary"
            onClick={() => act((n) => dress(n, looks), "The clubs in your folder are in use.")}
          >
            Use the folder's clubs
          </button>
        )}
        {own && !original && (
          <button onClick={() => act((n) => dress(n, plain), "The original clubs are back.")}>
            Use the original clubs
          </button>
        )}
        <button onClick={() => chooseArt().catch(fail)}>Choose another folder</button>
        <button onClick={() => forgetArt().catch(fail)}>Stop using it</button>
      </div>
    </>
  );
}
