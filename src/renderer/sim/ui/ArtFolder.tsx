import { dress, looksFor, originalLooks, localTeams, faceOf } from "../franchise/art.mts";
import type { League } from "../franchise/types.mts";
import { canUseArt, chooseArt, forgetArt, useArt } from "./art";
import { act, fail } from "./store";

/** Settings for pictures from a folder of the user. */
export function ArtFolder() {
  const { art, name, warning, coaches, leagues } = useArt();
  if (!canUseArt)
    return <p className="fx-muted">Your own pictures work in the installed game only.</p>;
  if (!art)
    return (
      <>
        <p>
          {warning && <strong role="status">{warning} </strong>}Choose Chayka Assets or its parent.
          Keep the folder outside a versioned installation. Original teams, crests and generated
          portraits are included for offline play.
        </p>
        <div className="fx-actions">
          <button onClick={() => chooseArt().catch(fail)}>Choose folder</button>
        </div>
      </>
    );
  const found = art.logos.size + art.faces.size + art.flags.size + coaches.size + leagues.size;
  const looks = looksFor(art, 32),
    teams = looks && localTeams(art, looks);
  const current = teams?.every((t) => t.current?.length);
  const players = teams?.flatMap((t) => (current ? t.current! : t.players)) ?? [];
  return (
    <>
      <p>
        {warning && <strong role="status">{warning} </strong>}
        {found
          ? `${name} · ${art.logos.size} team logos, ${leagues.size} league logos, ${art.faces.size} player photos, ${coaches.size} coaches and ${art.flags.size} flags indexed.`
          : `${name} has no tables the game can read, so nothing changes.`}
      </p>
      <p className="fx-muted">
        {teams
          ? `${current ? "NHL and AHL opening roster" : "32-team roster with simulated contracts"} · ${players.length} players, ${players.filter((p) => faceOf(art, p)).length} photo matches. `
          : "Full 32-team rosters are missing. "}
        Missing files use generated art. Existing careers keep their rosters.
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

/** Keep a missing roster visible after an install or upgrade, before continuing a save. */
export function RosterSetup() {
  const { art, warning } = useArt();
  if (!canUseArt) return null;
  const looks = art && looksFor(art, 32),
    teams = art && looks && localTeams(art, looks);
  const ready = teams?.every((t) => t.current?.length);
  return (
    <section className="roster-setup" aria-label="Roster setup">
      <div role="status">
        <strong>
          {ready
            ? "NHL and AHL roster available"
            : teams
              ? "Local roster · simulated contracts"
              : art
                ? "Incomplete local roster"
                : "Original teams and generated portraits"}
        </strong>
        {warning && <div>{warning}</div>}
        {!ready && (
          <div className="fx-muted">
            For local rosters and photos, choose your Chayka Assets folder. Saved careers keep their
            rosters.
          </div>
        )}
      </div>
      <button onClick={() => chooseArt().catch(fail)}>
        {art ? "Change folder" : "Set up local rosters"}
      </button>
    </section>
  );
}
