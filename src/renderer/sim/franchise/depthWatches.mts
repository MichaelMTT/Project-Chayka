import { catalogue, type WorldData } from "./hockeyWorld.mts";
import { partialDirectory } from "./realLeagues.mts";
import { directory } from "./rosterDirectory.mts";
import type { League } from "./types.mts";
import { activeWatch, type Watch } from "./worldWatch.mts";

/** Archive displaced fictional entries once an available full local roster confirms the change. */
export function reconcileDepthWatches(l: League, data: WorldData): League {
  if (!l.realCompetitions || !data.tables || !l.worldWatch?.length) return l;

  const candidates = l.worldWatch.filter(
    (w) => !w.career && w.id.startsWith("depth/") && activeWatch(l, w),
  );
  if (!candidates.length) return l;

  const entries = catalogue(l, data);
  const observedIds = new Set(
    entries.flatMap((entry) =>
      partialDirectory(entry.name) &&
      !entry.trimmed &&
      entry.field?.clubs.some((club) => club.players.length)
        ? [entry.id]
        : [],
    ),
  );
  const observedWatches = candidates.filter((w) => observedIds.has(w.league));
  if (!observedWatches.length) return l;

  const current = directory(entries, l);
  const displaced = new Set(
    observedWatches.filter(
      (w) =>
        !current
          .find((entry) => entry.id === w.league && !entry.trimmed)
          ?.field?.clubs.find((club) => club.id === w.team)
          ?.players.some(
            (p) =>
              p.id === w.id &&
              p.name === w.name &&
              p.birth === w.birth &&
              p.position === w.position,
          ),
    ),
  );
  if (!displaced.size) return l;

  return {
    ...l,
    worldWatch: l.worldWatch.map((w): Watch => {
      if (!displaced.has(w)) return w;
      const archived: Watch = { ...w, unavailable: true };
      delete archived.scout;
      return archived;
    }),
  };
}
