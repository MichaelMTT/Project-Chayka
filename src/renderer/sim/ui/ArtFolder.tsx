import { useMemo, useState } from "react";
import { localIndex } from "../franchise/localPhotos.mts";
import { plain, type Art } from "../franchise/art.mts";
import { Picture } from "./parts";
import { dress, looksFor, originalLooks, localTeams, faceOf } from "../franchise/art.mts";
import type { League } from "../franchise/types.mts";
import { changeNhlMetadata, canUseArt, chooseArt, forgetArt, useArt } from "./art";
import { act, fail } from "./store";

function NhlArtworkMetadata() {
  const { nhl, nhlUnavailable } = useArt();
  return (
    <>
      <h3>NHL artwork metadata</h3>
      {nhl ? (
        <p>
          {nhl.asOf} · {nhl.total} roster {nhl.total === 1 ? "identity" : "identities"},{" "}
          {nhl.photos} local portrait {nhl.photos === 1 ? "mapping" : "mappings"}.
        </p>
      ) : (
        <p>
          {nhlUnavailable
            ? "The selected pack has no verified snapshot."
            : "Choose an NHL metadata folder to link players to your existing local portraits."}
        </p>
      )}
      <div className="fx-actions">
        <button onClick={() => changeNhlMetadata("choose").catch(fail)}>
          Choose NHL metadata folder
        </button>
        {(nhl || nhlUnavailable) && (
          <>
            <button onClick={() => changeNhlMetadata("refresh").catch(fail)}>
              Reload metadata
            </button>
            <button onClick={() => changeNhlMetadata("forget").catch(fail)}>
              Disconnect metadata
            </button>
          </>
        )}
      </div>
    </>
  );
}

/** Settings for pictures from a folder of the user. */
export function ArtFolder() {
  const { art, name, warning, coaches, leagues, players: csv, turn } = useArt();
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
        <NhlArtworkMetadata />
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
          ? `${current ? "NHL and AHL opening roster" : "32-team roster with simulated contracts"} · ${players.length} indexed players, ${players.filter((p) => faceOf(art, p)).length} linked photos. `
          : "Full 32-team rosters are missing. "}
        Career rosters use eligible players only. Missing files use generated art. Existing careers
        keep their rosters.
      </p>
      <div className="fx-actions">
        <button onClick={() => chooseArt().catch(fail)}>Choose another folder</button>
        <button onClick={() => forgetArt().catch(fail)}>Stop using it</button>
      </div>
      <NhlArtworkMetadata />
      {csv && <RosterIndex key={turn} csv={csv} art={art} />}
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

function RosterIndex({ csv, art }: { csv: string; art: Art }) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)} className="local-index">
      <summary>Browse local players</summary>
      {open && <LocalRows csv={csv} art={art} />}
    </details>
  );
}
function LocalRows({ csv, art }: { csv: string; art: Art }) {
  const records = useMemo(() => localIndex(csv, art), [csv, art]);
  const [league, pick] = useState(""),
    options = useMemo(
      () => [...new Set(records.map((r) => r.league).filter(Boolean))].sort(),
      [records],
    );
  const [term, change] = useState(""),
    [page, move] = useState(0);
  const rows = useMemo(() => {
    const q = plain(term);
    const selected = league ? records.filter((r) => r.league === league) : records;
    return q
      ? selected.filter((p) =>
          plain([p.name, p.league, p.team, p.birth, p.id].join(" ")).includes(q),
        )
      : selected;
  }, [records, term, league]);
  const start = page * 8;
  return (
    <div>
      <p className="fx-muted">
        Source file only. Teams are listed as supplied. This list does not assign contracts, rights
        or free-agent status.
      </p>
      <select
        aria-label="Filter local players by league"
        value={league}
        onChange={(e) => {
          pick(e.target.value);
          move(0);
        }}
      >
        <option value="">All leagues</option>
        {options.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      <input
        type="search"
        placeholder="Name, team, league or ID"
        aria-label="Search local players"
        value={term}
        onChange={(e) => {
          change(e.target.value);
          move(0);
        }}
      />
      <div className="fx-actions">
        <button onClick={() => move(page - 1)} disabled={!page}>
          Previous
        </button>
        <span role="status">
          {rows.length ? start + 1 : 0}–{Math.min(start + 8, rows.length)} of {rows.length}
        </span>
        <button onClick={() => move(page + 1)} disabled={start + 8 >= rows.length}>
          Next
        </button>
      </div>
      <ul>
        {rows.slice(start, start + 8).map((p, i) => (
          <li key={start + i}>
            <Picture file={p.photo} size={40} className="fx-face">
              <span className="fx-muted" aria-label="No photo">
                {p.role}
              </span>
            </Picture>
            <span>
              <strong>{p.name}</strong> · {p.role}
              <br />
              {[p.team, p.league, p.legend ? "Legend" : ""].filter(Boolean).join(" · ") ||
                "Team unknown"}
              <br />
              <small className="fx-muted">
                {p.birth}
                {p.id && " · ID " + p.id}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
