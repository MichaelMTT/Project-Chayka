// How skaters move, in numbers, from the frames the viewer draws. Running play only.
// node scripts/motionlab.mjs [games=12] [workers=6] [--version=0.16.0] [--league=100] [--from=7001] [--disc=3.8] [--json]
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine as current, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { DISC, facing, leaving } from "../src/renderer/sim/match/pose.mts";

const flag = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const CLOSE = 9,
  WINDOW = 20;
/** Counts for one game. Add those of several games up before dividing. */
export function motion(setup, frames, disc = DISC) {
  const who = new Map(
    setup.teams.flatMap((t, side) =>
      t.players.map((p) => [
        p.id,
        { side, goalie: p.position === "G", back: /D$/.test(p.position) },
      ]),
    ),
  );
  const n = {
    frames: 0,
    overlap: 0,
    overlaps: 0,
    contact: 0,
    bunched: 0,
    crowded: 0,
    extra: 0,
    extraDrawn: 0,
    windows: 0,
    turned: 0,
    idle: 0,
    defending: 0,
    backTravel: 0,
    backDrawn: 0,
    crossings: 0,
    leaps: 0,
    loose: 0,
    carried: 0,
  };
  const speeds = new Uint32Array(60);
  const past = [],
    plays = [];
  let half = 0,
    before = null;
  for (const f of frames) {
    if (!f.running) {
      past.length = plays.length = 0;
      before = null;
      half = 0;
      continue;
    }
    n.frames++;
    const gone = leaving(
      f,
      (id) => who.get(id).side,
      (id) => who.get(id).goalie,
    );
    const at = new Map();
    f.onIce.forEach((id, k) => {
      const [x, y, vx, vy] = f.motion.subarray(k * 4, k * 4 + 4);
      at.set(id, { id, x, y, vx, vy, ...who.get(id), gone: gone.has(id) });
    });
    const skaters = [...at.values()].filter((p) => !p.goalie);
    let pairs = 0,
      touching = 0;
    const near = new Map(skaters.map((p) => [p, 0]));
    for (let i = 1; i < skaters.length; i++)
      for (let k = 0; k < i; k++) {
        const p = skaters[i],
          q = skaters[k],
          g = Math.hypot(p.x - q.x, p.y - q.y);
        if (g < 4.7) pairs++;
        if (g < disc) touching++;
        if (g < CLOSE && p.side === q.side && !p.gone && !q.gone) {
          near.set(p, near.get(p) + 1);
          near.set(q, near.get(q) + 1);
        }
      }
    n.overlap += Number(pairs > 0);
    n.overlaps += Number(pairs > 1);
    n.contact += Number(touching > 0);
    const tight = [...near.values()].filter((v) => v >= 2).length;
    n.bunched += Number(tight > 0);
    n.crowded += tight;
    const many = (list) => [0, 1].some((s) => list.filter((p) => p.side === s).length > 5);
    n.extra += Number(many(skaters));
    n.extraDrawn += Number(many(skaters.filter((p) => !p.gone)));

    const s = Math.sign(f.puck.y);
    if (s && half && s !== half) n.crossings++;
    if (s) half = s;
    const holder = f.carrier && at.get(f.carrier);
    if (holder) {
      n.carried++;
      n.loose += Number(Math.hypot(holder.x - f.puck.x, holder.y - f.puck.y) > 6);
    }
    for (const p of skaters) {
      if (p.gone) continue;
      const v = Math.hypot(p.vx, p.vy);
      speeds[Math.min(59, Math.floor(v * 2))]++;
      const old = before?.get(p.id);
      if (old && Math.hypot(p.x - old.x, p.y - old.y) > 4.5) n.leaps++;
      const mine = f.possession === (p.side ? "away" : "home");
      if (p.back && !mine && v > 3) {
        const puck = Math.atan2(f.puck.y - p.y, f.puck.x - p.x);
        const away = (a) => Number(Math.cos(a - puck) < 0);
        n.defending++;
        n.backTravel += away(Math.atan2(p.vy, p.vx));
        n.backDrawn += away(facing(p, f.puck, { goalie: false, has: false, mine }));
      }
    }
    // Who has the puck, and in which zone it is
    const play = f.carrier + " " + (Math.abs(f.puck.x) < 25 ? 0 : Math.sign(f.puck.x));
    past.push(at);
    plays.push(play);
    before = at;
    if (past.length > WINDOW) {
      // A second one way, then a second back: more than a quarter turn, and two feet or more each
      if (n.frames % 5 === 0) {
        const quiet = plays.every((k) => k === play);
        for (const p of skaters) {
          if (p.gone) continue;
          const a = past.at(-1 - WINDOW).get(p.id),
            b = past.at(-1 - WINDOW / 2).get(p.id);
          if (!a || !b) continue;
          n.windows++;
          const x = b.x - a.x,
            y = b.y - a.y,
            X = p.x - b.x,
            Y = p.y - b.y,
            l = Math.hypot(x, y),
            L = Math.hypot(X, Y);
          if (l > 2 && L > 2 && x * X + y * Y < 0) {
            n.turned++;
            n.idle += Number(quiet);
          }
        }
      }
      past.shift();
      plays.shift();
    }
  }
  return { n, speeds: [...speeds] };
}
export function summary(parts) {
  const n = {},
    speeds = new Array(60).fill(0);
  for (const p of parts) {
    for (const k in p.n) n[k] = (n[k] ?? 0) + p.n[k];
    p.speeds.forEach((v, i) => (speeds[i] += v));
  }
  const total = speeds.reduce((a, b) => a + b, 0);
  const at = (share) => {
    let sum = 0;
    return speeds.findIndex((v) => (sum += v) >= total * share) / 2;
  };
  const pct = (a, b) => +((100 * a) / Math.max(1, b)).toFixed(1);
  return {
    "frames with skaters within 4.7 ft, %": pct(n.overlap, n.frames),
    "frames with two such pairs, %": pct(n.overlaps, n.frames),
    "frames where the drawn discs overlap, %": pct(n.contact, n.frames),
    "frames with a skater and two teammates within 9 ft, %": pct(n.bunched, n.frames),
    "frames with more than five of a club, %": pct(n.extra, n.frames),
    "the same without skaters leaving, %": pct(n.extraDrawn, n.frames),
    "two-second windows with a turn back, %": pct(n.turned, n.windows),
    "the same with one carrier in one zone, %": pct(n.idle, n.windows),
    "defender travels with the back to the puck, %": pct(n.backTravel, n.defending),
    "defender drawn with the back to the puck, %": pct(n.backDrawn, n.defending),
    "puck crosses the middle, per game": Math.round(n.crossings / parts.length),
    "speed, median ft/s": at(0.5),
    "speed, 99% under ft/s": at(0.99) + 0.5,
    "jumps over 4.5 ft": n.leaps,
    "puck more than 6 ft from its carrier, %": pct(n.loose, n.carried),
  };
}
if (!isMainThread && workerData?.motion) {
  const { version, league, disc } = workerData.motion;
  const e = version ? engineFor({ id: current().info.id, version }) : current();
  if (!e) throw Error("Unknown engine " + version);
  const l = createLeague({ ...defaultConfig(), seed: league });
  parentPort.on("message", async (seed) => {
    if (seed === null) return parentPort.close();
    const s = setupFor(l, l.schedule[seed % l.schedule.length]);
    s.seed = seed;
    const game = await e.open(s);
    const { frames } = await game.advance(Infinity);
    parentPort.postMessage(motion(s, frames, disc));
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = 12, workers = 6] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const from = Number(flag("from", 7001)),
    parts = [],
    t0 = performance.now();
  let sent = 0;
  const data = {
    version: flag("version"),
    league: Number(flag("league", 100)),
    disc: Number(flag("disc", DISC)),
  };
  await Promise.all(
    Array.from(
      { length: Math.min(12, workers, games) },
      () =>
        new Promise((ok, no) => {
          const w = new Worker(new URL(import.meta.url), { workerData: { motion: data } });
          const next = () => w.postMessage(sent < games ? from + sent++ : null);
          w.on("message", (p) => (parts.push(p), next()));
          w.on("error", no);
          w.on("exit", ok);
          next();
        }),
    ),
  );
  const out = summary(parts);
  if (process.argv.includes("--json")) console.log(JSON.stringify(out));
  else {
    console.log(
      `Engine ${data.version ?? current().info.version}, ${games} games, disc ${data.disc} ft`,
    );
    for (const [k, v] of Object.entries(out)) console.log(k.padEnd(56), v);
    console.log(Math.round((performance.now() - t0) / 1000) + "s");
  }
}
