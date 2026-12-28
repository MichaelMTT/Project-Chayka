import { modes, speeds, type Mode } from "./playback.mts";

type Playback = { speed: number; mode: Mode; autoReplay: boolean; whistles: boolean };
type Store = Pick<Storage, "getItem" | "setItem">;
const key = "blue-line-match-playback";

// Keep the older camera and layer settings in their own key. Only explicit
// control changes belong here, never the temporary mode used to load a recap.
export function playbackOptions(store?: Store): Partial<Playback> {
  const options: Partial<Playback> = {};
  try {
    const saved = JSON.parse((store ?? localStorage).getItem(key) ?? "{}");
    if (speeds.includes(saved.speed)) options.speed = saved.speed;
    if (modes.includes(saved.mode)) options.mode = saved.mode;
    if (typeof saved.autoReplay === "boolean") options.autoReplay = saved.autoReplay;
    if (typeof saved.whistles === "boolean") options.whistles = saved.whistles;
  } catch {
    // Storage may be unavailable or unreadable.
  }
  return options;
}

export function rememberPlayback(change: Partial<Playback>, store?: Store) {
  try {
    (store ?? localStorage).setItem(key, JSON.stringify({ ...playbackOptions(store), ...change }));
  } catch {
    // The controller still applies the change to the current game.
  }
}
