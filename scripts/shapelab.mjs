// Can you see which system a club plays? Where the skaters stand in each phase, from the frames the viewer draws.
// node scripts/shapelab.mjs [games=12] [workers=6] [--version=0.16.0] [--set=forecheck:2-1-2] [--from=7001] [--json]
// --set changes a tactic of the home club. All numbers are about the home club.
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine as current, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { leaving } from "../src/renderer/sim/match/pose.mts";

const flag = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
/** Counts for the home club of one game. Everything is in its own frame: it attacks towards +x. */
export function shapes(setup, frames) {
  const back = new Set(setup.teams.flatMap((t) => t.lines.defence.flat()));
  const goalies = new Set(
    setup.teams.flatMap((t) => t.players.filter((p) => p.position === "G").map((p) => p.id)),
  );
  const home = new Set(setup.teams[0].players.map((p) => p.id));
  const n = {};
  const add = (k, v = 1) => (n[k] = (n[k] ?? 0) + v);
  // Tenths since the puck was last in the attacking zone
  let inside = 99,
    since = 0,
    last = null;
  for (const f of frames) {
    if (!f.running || f.possession !== last) {
      last = f.possession;
      since = 0;
      if (!f.running) continue;
    }
    since++;
    inside = f.puck.x * (f.period % 2 ? 1 : -1) > 25 ? 0 : inside + 1;
    const gone = leaving(
      f,
      (id) => (home.has(id) ? 0 : 1),
      (id) => goalies.has(id),
    );
    const d = f.period % 2 ? 1 : -1;
    const all = f.onIce
      .map((id, k) => ({ id, x: f.motion[k * 4] * d, y: f.motion[k * 4 + 1] * d }))
      .filter((p) => !goalies.has(p.id) && !gone.has(p.id));
    const us = all.filter((p) => home.has(p.id)),
      them = all.filter((p) => !home.has(p.id));
    const px = f.puck.x * d,
      py = f.puck.y * d;
    const near = (list, x, y, r) => list.some((p) => Math.hypot(p.x - x, p.y - y) < r);
    const theirs = f.possession === "away" && f.carrier,
      ours = f.possession === "home" && f.carrier;
    if (us.length === 5 && them.length === 5) {
      if (theirs && px > 55 && since > 15) {
        const f3 = us.filter((p) => !back.has(p.id)).sort((a, b) => b.x - a.x),
          d2 = us.filter((p) => back.has(p.id)).sort((a, b) => b.x - a.x);
        if (f3.length === 3 && d2.length === 2) {
          add("fore");
          f3.forEach((p, k) => add("f" + k, p.x));
          d2.forEach((p, k) => add("d" + k, p.x));
          add("deep", f3.filter((p) => p.x > 52).length);
          add("spread", Math.abs(d2[0].x - d2[1].x));
        }
      }
      if (theirs && px < -30 && since > 20) {
        add("own");
        add("net", Number(near(us, -83, 0, 10)));
        add("slot", Number(near(us, -70, 0, 13)));
        add("press", Number(near(us, px, py, 9)));
        add(
          "free",
          Number(
            them.some(
              (q) =>
                q.id !== f.carrier &&
                q.x < -66 &&
                q.x > -88 &&
                Math.abs(q.y) < 14 &&
                !near(us, q.x, q.y, 9),
            ),
          ),
        );
      }
      if (theirs && Math.abs(px) < 20 && since > 15) {
        add("mid");
        const last2 = us
          .filter((p) => back.has(p.id))
          .map((p) => px - p.x)
          .sort((a, b) => a - b);
        if (last2.length) add("gap", last2[0]);
        add("behind", Number(us.filter((p) => p.x < px - 3).length));
      }
      if (f.possession === "home" && px > 0 && px < 24 && since > 10) {
        add("line");
        add("ahead", Number(us.some((p) => p.id !== f.carrier && p.x > 26)));
        if (inside > 30) {
          add("fresh");
          add("early", Number(us.some((p) => p.id !== f.carrier && p.x > 26)));
        }
      }
      if (ours && px < -40 && since > 15) {
        add("out");
        const wall = us.filter((p) => Math.abs(p.y) > 24 && p.x > px + 8).length;
        add("wall", wall);
        add(
          "support",
          Number(
            us.some((p) => p.id !== f.carrier && Math.hypot(p.x - f.puck.x * d, p.y - py) < 28),
          ),
        );
      }
    }
    if (us.length === 5 && them.length === 4 && ours && px > 30 && since > 30) {
      add("pp");
      const spots = {
        "1-3-1": [
          [38, 0],
          [62, 25],
          [68, 2],
          [62, -25],
          [83, 1],
        ],
        Umbrella: [
          [37, 0],
          [54, 26],
          [80, 6],
          [54, -26],
          [83, -5],
        ],
        Overload: [
          [38, 8],
          [60, 30],
          [70, 8],
          [84, 20],
          [83, -2],
        ],
      }[setup.teams[0].tactics.powerPlay];
      add("ppFilled", spots.filter(([x, y]) => near(us, x, y, 11)).length);
    }
    if (us.length === 4 && them.length === 5 && theirs && px < -30 && since > 30) {
      add("pk");
      const c = us.reduce((a, p) => [a[0] + p.x / 4, a[1] + p.y / 4], [0, 0]);
      add(
        "pkSize",
        us.reduce((a, p) => a + Math.hypot(p.x - c[0], p.y - c[1]) / 4, 0),
      );
      add("pkIn", us.filter((p) => p.x < -44).length);
    }
  }
  return n;
}
export function summary(parts) {
  const n = {};
  for (const p of parts) for (const k in p) n[k] = (n[k] ?? 0) + p[k];
  const per = (a, b, f = 1) => +((f * (n[a] ?? 0)) / Math.max(1, n[b] ?? 0)).toFixed(1);
  return {
    "forecheck: forwards from deep to high, ft": [0, 1, 2]
      .map((k) => per("f" + k, "fore"))
      .join(" "),
    "forecheck: defensemen, ft": [0, 1].map((k) => per("d" + k, "fore")).join(" "),
    "forecheck: forwards past the hash marks": per("deep", "fore"),
    "neutral zone: gap to the first defenseman, ft": per("gap", "mid"),
    "neutral zone: skaters behind the puck": per("behind", "mid"),
    "own zone: someone at the net front, %": per("net", "own", 100),
    "own zone: someone in the slot, %": per("slot", "own", 100),
    "own zone: someone on the carrier, %": per("press", "own", 100),
    "own zone: an opponent free in the slot, %": per("free", "own", 100),
    "breakout: teammates on the boards ahead": per("wall", "out"),
    "breakout: support within 28 ft, %": per("support", "out", 100),
    "entry: a skater ahead of the puck, %": per("ahead", "line", 100),
    "entry: the same when the puck comes from behind, %": per("early", "fresh", 100),
    "power play: places filled of five": per("ppFilled", "pp"),
    "penalty kill: mean distance from its middle, ft": per("pkSize", "pk"),
    "penalty kill: skaters inside the blue line": per("pkIn", "pk"),
  };
}
if (!isMainThread && workerData?.shapes) {
  const { version, set } = workerData.shapes;
  const e = version ? engineFor({ id: current().info.id, version }) : current();
  if (!e) throw Error("Unknown engine " + version);
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  parentPort.on("message", async (seed) => {
    if (seed === null) return parentPort.close();
    const s = structuredClone(setupFor(l, l.schedule[seed % l.schedule.length]));
    s.seed = seed;
    for (const t of s.teams) t.tactics = { ...defaultTactics };
    for (const x of set ? set.split(",") : []) {
      const [k, v] = x.split(":");
      if (!(k in defaultTactics)) throw Error("Unknown tactic " + k);
      s.teams[0].tactics[k] = v;
    }
    const game = await e.open(s);
    parentPort.postMessage(shapes(s, (await game.advance(Infinity)).frames));
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = 12, workers = 6] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const from = Number(flag("from", 7001)),
    parts = [];
  let sent = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(12, workers, games) },
      () =>
        new Promise((ok, no) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { shapes: { version: flag("version"), set: flag("set") } },
          });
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
    console.log(`Engine ${flag("version") ?? current().info.version}, ${games} games`);
    for (const [k, v] of Object.entries(out)) console.log(k.padEnd(56), v);
  }
}
