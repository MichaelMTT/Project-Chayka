import { dress, looksFor, originalLooks } from "../franchise/art.mts";
import type { League } from "../franchise/types.mts";
import { canUseArt, chooseArt, forgetArt, useArt } from "./art";
import { act, fail } from "./store";

/** Settings for pictures from a folder of the user. */
export function ArtFolder() {
  const { art, name } = useArt();
  if (!canUseArt)
    return <p className="fx-muted">Your own pictures work in the installed game only.</p>;
  if (!art)
    return (
      <>
        <p>
          Show team logos, player photos and flags from a folder on this computer. The game reads
          them there and copies nothing.
        </p>
        <div className="fx-actions">
          <button onClick={() => chooseArt().catch(fail)}>Choose folder</button>
        </div>
      </>
    );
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
        <button onClick={() => chooseArt().catch(fail)}>Choose another folder</button>
        <button onClick={() => forgetArt().catch(fail)}>Stop using it</button>
      </div>
    </>
  );
}

/** Team identities can be changed in a generated career. Imported rosters bring their own teams. */
export function CareerArtwork({ l }: { l: League }) {
  const art = useArt((s) => s.art);
  if (!art || l.source.kind !== "original") return null;
  const looks = looksFor(art, l.clubs.length);
  const plain = originalLooks(l.clubs.length);
  const original = l.clubs.every((c, i) => c.nickname === plain[i]?.nickname);
  if (!looks && original) return null;
  return (
    <>
      <h3>Team identities</h3>
      <p className="fx-muted">Apply team names, colors and logos to this career.</p>
      {looks && original && (
        <button
          onClick={() =>
            act((n) => dress(n, looks), "The teams in your artwork folder are in use.")
          }
        >
          Use the artwork folder’s teams
        </button>
      )}
      {!original && (
        <button onClick={() => act((n) => dress(n, plain), "The original teams are back.")}>
          Use the original teams
        </button>
      )}
    </>
  );
}
