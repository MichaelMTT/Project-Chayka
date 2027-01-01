import { collegeHistory } from "../franchise/collegeHistory.mts";
import { useState } from "react";
import {
  activeWatch,
  findWatch,
  listingTarget,
  proTarget,
  scoutsFor,
  updateWatch,
  type Follow,
  type Watch,
} from "../franchise/worldWatch.mts";
import { eligibility } from "../franchise/worldEligibility.mts";
import { seasonView, type Entry, type Listed } from "../franchise/hockeyWorld.mts";
import { shortlist } from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { useCatalogue } from "./world";
import { act, openListing, openPlayer, openWorld, openTeam } from "./store";
import { Panel } from "./Layout";

function Toggle({ l, t }: { l: League; t: Follow }) {
  const found = findWatch(l, t);
  return (
    <button data-watch onClick={() => act((x) => updateWatch(x, t, found ? "remove" : "add"))}>
      {found ? "Remove from watchlist" : "Add to watchlist"}
    </button>
  );
}
export function CareerWatch({ l, p }: { l: League; p: Player }) {
  if (p.status === "pool")
    return (
      <button onClick={() => act((x) => shortlist(x, p.id))}>
        {l.scouting.list.includes(p.id)
          ? "Remove from prospect watchlist"
          : "Add to prospect watchlist"}
      </button>
    );
  return p.status === "retired" ? null : <Toggle l={l} t={proTarget(l, p)} />;
}
export function Assign({ l, t }: { l: League; t: Follow }) {
  const [choice, set] = useState("");
  const w = findWatch(l, t);
  const staff = scoutsFor(l).filter(
    (s) => !l.worldWatch?.some((a) => a.scout === s.id && activeWatch(l, a)),
  );
  const id = staff.find((s) => s.id === choice)?.id ?? staff[0]?.id;
  if (w?.unavailable) return <span>Archived · listing no longer available</span>;
  if (w?.scout)
    return (
      <>
        <span>
          {scoutsFor(l).find((s) => s.id === w.scout)?.name ?? "Scout unavailable"} · {w.visits}/3
          visits
        </span>
        <button onClick={() => act((x) => updateWatch(x, t, "stop"))}>Cancel review</button>
      </>
    );
  if (w?.completed)
    return (
      <b data-reviewed>
        {w.author} · {w.completed} · 3 visits {w.summary}
      </b>
    );
  return id ? (
    <>
      <select aria-label="Player scout" value={id} onChange={(e) => set(e.target.value)}>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <button
        title="One daily visit for three days"
        onClick={() => act((x) => updateWatch(x, t, "assign", id))}
      >
        Assign scout
      </button>
    </>
  ) : (
    <span>No available club scout</span>
  );
}
export function WorldControls({ l, e, r }: { l: League; e: Entry; r: Listed }) {
  const t = listingTarget(l, e, r),
    w = findWatch(l, t);
  const games = seasonView(l, e).table.find((c) => c.id === r.team)?.gp ?? 0;
  const gp = r.line?.gp ?? 0;
  const sample =
    seasonView(l, e).people?.filter(
      (other) =>
        other.id !== r.id &&
        other.position === r.position &&
        other.age != null &&
        r.age != null &&
        Math.abs(other.age - r.age) <= 1 &&
        other.line &&
        other.line.gp >= 5,
    ) ?? [];
  const peers = sample.reduce(
    (a, x) => {
      const v = x.line!;
      return r.position === "G"
        ? [a[0] + (v.sa ?? 0) - (v.ga ?? 0), a[1] + (v.sa ?? 0)]
        : [a[0] + v.g + v.a, a[1] + v.gp];
    },
    [0, 0],
  );
  const comparison =
    gp >= 5 &&
    sample.length >= 3 &&
    peers[1] > 0 &&
    (r.position !== "G" || (r.line?.sa ?? 0) >= 100)
      ? (peers[0] / peers[1]).toFixed(r.position === "G" ? 3 : 2) +
        (r.position === "G" ? " SV%" : " P/GP") +
        " across " +
        sample.length +
        " other " +
        r.position +
        "s within one year of age in " +
        e.name +
        "."
      : "Too little evidence for a same-league peer comparison.";

  return (
    <div data-world-scout>
      <div className="fx-actions">
        <Toggle l={l} t={t} />
        <Assign l={l} t={t} />
      </div>
      {w?.completed ? (
        <p data-world-report>
          <strong>Scouting report · </strong>
          {gp} appearances in {games} team games.{" "}
          {games < 5
            ? "Early sample. Revisit after five team games."
            : gp * 2 < games
              ? "Limited opportunity. Check the role before judging production."
              : r.position === "G"
                ? "Review shot volume and save rate together."
                : "Regular appearances. Compare scoring only within this league."}{" "}
          {comparison} Confidence in ability remains low.
        </p>
      ) : (
        <p>Three daily visits for a usage report. Review in Scouting &amp; Draft → Watchlist.</p>
      )}
      <p className="fx-muted">
        Skill chart unavailable for this listing · {eligibility(e.name, r.birth, l.season).note}
      </p>
    </div>
  );
}
function Item({ l, w, list }: { l: League; w: Watch; list: Entry[] }) {
  const signed = w.collegePlayer && l.players[w.collegePlayer];
  const historical = signed && collegeHistory(l, signed) === w;
  const e = !w.career ? list.find((e) => e.id === w.league) : undefined;
  const team = e?.teams.find((t) => t.id === w.team);
  const visible =
    activeWatch(l, w) &&
    (w.career ||
      w.league === "local-d1" ||
      w.league === "local-d3" ||
      (e &&
        !e.trimmed &&
        seasonView(l, e).people?.some(
          (r) =>
            r.id === w.id && r.birth === w.birth && r.name === w.name && r.team === w.team && !r.p,
        )));
  return (
    <tr>
      <td data-text>
        {historical ? (
          <button className="fx-name" onClick={() => openPlayer(signed.id)}>
            {w.name}
          </button>
        ) : visible ? (
          <button
            className="fx-name"
            onClick={() => (w.career ? openPlayer(w.id) : openListing(w.league, w.team, w.id))}
          >
            {w.name}
          </button>
        ) : (
          w.name
        )}
      </td>
      <td>{w.position}</td>
      <td>
        {visible && e ? (
          <>
            <button className="fx-name" onClick={() => openWorld(e.id)}>
              {e.id === "local-d1" ? "NCAA D1" : e.name}
            </button>
            {team && (
              <>
                {" "}
                ·{" "}
                <button className="fx-name" onClick={() => openTeam(team.id, e.id)}>
                  {team.name}
                </button>
              </>
            )}
          </>
        ) : w.career ? (
          "Career"
        ) : (
          (e?.name ?? "Unavailable")
        )}
      </td>
      <td>
        {visible ? (
          <div className="fx-actions">
            <Assign l={l} t={w} />
          </div>
        ) : w.unavailable ? (
          <span data-watch-archived>
            {historical ? "Archived · NCAA D1 scouting" : "Archived · listing no longer available"}
            {w.visits ? " · " + w.visits + "/3 visits" : ""}
            {w.completed ? " · reviewed " + w.completed : ""}
          </span>
        ) : w.id.startsWith("depth/") && w.season < l.season ? (
          <span>
            Archived · {w.season} · {w.visits ?? 0}/3 visits {w.completed ?? w.last}
          </span>
        ) : (
          "Listing inactive · check season and league detail"
        )}
      </td>
      <td>
        <button onClick={() => act((x) => updateWatch(x, w, "remove"))}>Remove</button>
      </td>
    </tr>
  );
}
export function WorldWatchlist({ l }: { l: League }) {
  const list = useCatalogue(l);
  const rows = l.worldWatch?.filter((w) => w.club === l.user) ?? [];
  return (
    <Panel title="Player watchlist" className="fx-fill">
      <p>
        Open a player in Hockey World to follow them. Each assignment uses one daily scout visit for
        three days. Select the name to review the player. Draft eligibility and signing rights stay
        unchanged.
      </p>
      <div className="sheet fx-sheet">
        <table aria-label="Player watchlist">
          <thead>
            <tr>
              {["Player", "Pos", "Source", "Review", "Action"].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <Item key={w.id + w.birth + "/" + w.season} w={w} l={l} list={list} />
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
