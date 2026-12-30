/**
 * Asks the worker for faces, and keeps the last few hundred. What was asked last is drawn first, since
 * that is what the user is looking at. Nothing of this is saved.
 */
import { drawn } from "./style";
import type { Portrait } from "../franchise/people.mts";
import type { Drawn, View } from "./draw";
import type { Done, Job } from "./worker";

type Wait = { key: string; drawn: Drawn; view: View; tell: ((b: ImageBitmap | null) => void)[] };
/** In lists, and on cards. Both have the shape of the photos. */
export const sizes = {
  small: { width: 240, height: 160, keep: 300 },
  large: { width: 720, height: 480, keep: 16 },
} as const;
export type Size = keyof typeof sizes;
/** Keep the jacket and shoulders in the square centre of both portrait sizes. */
const close = 0.94;
const portraitVersion = "shoulders-v1";

let worker: Worker | null = null,
  broken = false,
  busy: Wait | null = null,
  calm = () => false,
  timer = 0;
const queue: Wait[] = [];
const kept: Record<Size, Map<string, ImageBitmap>> = { small: new Map(), large: new Map() };

/** While this says yes, as in a live game, faces are drawn with pauses between them. */
export const restWhile = (f: () => boolean) => void (calm = f);
export const canDraw = () => !broken;

function finish(picture: ImageBitmap | null) {
  const w = busy;
  busy = null;
  if (!w?.tell.length) picture?.close();
  w?.tell.forEach((f) => f(picture));
  window.clearTimeout(timer);
  timer = window.setTimeout(next, calm() ? 150 : 0);
}
function fail() {
  // Without WebGL the sweater and the crest stay, as they were before there were faces.
  broken = true;
  worker?.terminate();
  worker = null;
  finish(null);
  for (const w of queue.splice(0)) w.tell.forEach((f) => f(null));
}
function next() {
  if (busy || broken) return;
  // An editor change goes ahead of the thumbnail grid.
  const at = queue.findIndex((w) => w.key.startsWith("pose"));
  const w = at < 0 ? queue.pop() : queue.splice(at, 1)[0];
  if (!w) return;
  busy = w;
  if (!worker) {
    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    } catch {
      return fail();
    }
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<Done>) => {
      if (data.picture) finish(data.picture);
      else {
        console.error("Faces cannot be drawn. " + data.error);
        fail();
      }
    };
  }
  worker.postMessage({ id: 0, drawn: w.drawn, view: w.view } satisfies Job);
}
function ask(key: string, d: Drawn, view: View, tell: (b: ImageBitmap | null) => void) {
  if (broken) {
    tell(null);
    return () => undefined;
  }
  let w = busy?.key === key ? busy : queue.find((x) => x.key === key);
  if (!w) queue.push((w = { key, drawn: d, view, tell: [] }));
  w.tell.push(tell);
  const mine = w;
  window.setTimeout(next, 0);
  return () => {
    mine.tell = mine.tell.filter((f) => f !== tell);
    // Nobody waits for it any more, such as after a fast scroll.
    const at = queue.indexOf(mine);
    if (!mine.tell.length && at >= 0) queue.splice(at, 1);
  };
}
const make = (p: Portrait) => drawn(p.look, p.age, p.field, p.trim, p.shirt);
export const keyOf = (p: Portrait) =>
  JSON.stringify([portraitVersion, p.look, p.age, p.field, p.trim, p.shirt]);

export function ready(key: string, size: Size) {
  const map = kept[size],
    b = map.get(key);
  if (b) {
    map.delete(key);
    map.set(key, b);
  }
  return b;
}
/** A face for a list or a card. Returns the way to stop waiting. */
export function face(p: Portrait, size: Size, tell: (b: ImageBitmap | null) => void) {
  const key = keyOf(p),
    { width, height, keep } = sizes[size],
    map = kept[size];
  const cached = ready(key, size);
  if (cached) {
    tell(cached);
    return () => undefined;
  }
  return ask(size + key, make(p), { width, height, close }, (b) => {
    if (b && !map.has(key)) {
      map.set(key, b);
      for (const [old, x] of map) {
        if (map.size <= keep) break;
        map.delete(old);
        x.close();
      }
    }
    tell(b);
  });
}
let requestId = 0;
/** The head in the editor. Each picture is for one use, and is not kept. */
export const pose = (p: Portrait, view: View, tell: (b: ImageBitmap | null) => void) =>
  ask("pose" + ++requestId, make(p), view, tell);
