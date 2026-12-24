import { create } from "zustand";
import type { Player } from "../types";

type Url = string | null;

/** Bumped when artwork changes on disk, so mounted images read it again. */
export const useMediaRevision = create<{ rev: number }>(() => ({ rev: 0 }));

/** Keeps resolved images in memory and shares requests that are still running. */
function imageCache<Key>(limit: number) {
  const settled = new Map<Key, Url>();
  const pending = new Map<Key, Promise<Url>>();
  return {
    peek: (key: Key) => settled.get(key),
    load(key: Key, fetch: () => Promise<Url>): Promise<Url> {
      const known = settled.get(key);
      if (known !== undefined) return Promise.resolve(known);
      const running = pending.get(key);
      if (running) return running;
      const request: Promise<Url> = fetch()
        .then((url) => {
          // A clear() during the request makes this result stale.
          if (pending.get(key) === request) {
            if (settled.size >= limit) settled.delete(settled.keys().next().value!);
            settled.set(key, url ?? null);
          }
          return url ?? null;
        })
        .finally(() => {
          if (pending.get(key) === request) pending.delete(key);
        });
      pending.set(key, request);
      return request;
    },
    clear() {
      settled.clear();
      pending.clear();
    },
  };
}

const crests = imageCache<number>(500);
const portraits = imageCache<string>(800);

// Portrait files follow the player's identity, so entries survive a save reload.
const portraitKey = (p: Player) =>
  [p.playerId, p.name, p.bio.birth, p.portraitId, p.portraitEnabled].join("/");

export const cachedCrest = (id: number | undefined) =>
  id === undefined ? null : crests.peek(id);
export const loadCrest = (id: number) =>
  crests.load(id, () => window.ice.crest(id));
export const cachedPortrait = (p: Player) => portraits.peek(portraitKey(p));
export const loadPortrait = (p: Player) =>
  portraits.load(portraitKey(p), () =>
    window.ice.photos("get", p.offset, { playerId: p.playerId, version: "", png: "" }),
  );

export const clearPortraits = () => portraits.clear();

/** Drop everything and tell mounted images to load again. */
export function refreshMedia() {
  crests.clear();
  portraits.clear();
  useMediaRevision.setState((s) => ({ rev: s.rev + 1 }));
}
