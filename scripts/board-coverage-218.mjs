// node scripts/board-coverage-218.mjs [games] [--windows]. Counts decisions or paired follow-up frames.
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { LiveMatch as Prior } from "../src/renderer/sim/engine/frozen/live-0.25.0/live.mts";
import { defendSpot as before } from "../src/renderer/sim/engine/frozen/live-0.25.0/shape.mts";
import { LiveMatch } from "../src/renderer/engine/live.mts";
import { defendSpot } from "../src/renderer/engine/shape.mts";
const league = createLeague({ ...defaultConfig(), seed: 100 });
const games = Number(process.argv[2] ?? 4);
if (!Number.isInteger(games) || games < 1 || games > league.schedule.length)
  throw Error("Choose a positive number of games within the schedule.");
function measure(game, t, totals) {
  const d = game.dir(t.i),
    foe = game.teams[1 - t.i],
    carrier = game.holder,
    px = game.puck.x * d,
    py = game.puck.y * d;
  const near = (x, y, r) => t.ice.some((p) => Math.hypot(p.x * d - x, p.y * d - y) < r);
  const net = near(-83, 0, 10),
    slot = near(-70, 0, 13);
  totals.net += Number(net);
  // The two circles overlap. One skater cannot fill both assignments.
  totals.both += Number(
    net &&
      slot &&
      t.ice.some(
        (p) =>
          Math.hypot(p.x * d + 83, p.y) < 10 &&
          t.ice.some((q) => q !== p && Math.hypot(q.x * d + 70, q.y) < 13),
      ),
  );
  totals.slot += Number(slot);
  totals.pressure += Number(near(px, py, 9));
  totals.free += Number(
    foe.ice.some(
      (q) =>
        q !== carrier &&
        q.x * d < -66 &&
        q.x * d > -88 &&
        Math.abs(q.y) < 14 &&
        !near(q.x * d, q.y * d, 9),
    ),
  );
}
// Replay the first missed assignment in each baseline game from identical state.
// Count at most 1.5 seconds of running play per example, stopping at the whistle.
function follow(input, { tick, side }, Engine, totals) {
  const previous = new Prior(structuredClone(input), false);
  previous.run(tick - 1, () => {});
  const match =
    Engine === Prior ? previous : Object.assign(new Engine(previous.setup, false), previous);
  totals.games++;
  for (let k = tick; k < tick + 15; k++) {
    match.run(k, () => {});
    if (match.done || match.phase !== "play") break;
    totals.frames++;
    measure(match, match.teams[side], totals);
  }
}
const engines = [Prior, LiveMatch];
const windows = process.argv.includes("--windows");
const samples = engines.map(() => ({
  games: 0,
  frames: 0,
  net: 0,
  slot: 0,
  both: 0,
  pressure: 0,
  free: 0,
}));
for (const Engine of windows ? [Prior] : engines) {
  const totals = {
    decisions: 0,
    emptyNet: 0,
    oldNet: 0,
    oldSlot: 0,
    newNet: 0,
    newSlot: 0,
    duplicate: 0,
    net: 0,
    both: 0,
    slot: 0,
    pressure: 0,
    free: 0,
  };
  for (let seed = 7001; seed < 7001 + games; seed++) {
    const input = structuredClone(setupFor(league, league.schedule[seed % league.schedule.length]));
    input.seed = seed;
    for (const team of input.teams) team.tactics = { ...defaultTactics };
    let first;
    const game = new Engine(structuredClone(input), false);
    const think = game.think;
    game.think = function () {
      think.call(this);
      const carrier = this.holder;
      if (!carrier) return;
      const foe = this.teams[carrier.i],
        t = this.teams[1 - carrier.i],
        d = this.dir(t.i);
      const px = this.puck.x * d,
        py = this.puck.y * d;
      if (
        t.attacking ||
        t.count !== 5 ||
        foe.count !== 5 ||
        px >= -60 ||
        Math.abs(py) <= 20 ||
        !t.first ||
        !t.second
      )
        return;
      if (t.pulled || foe.pulled) {
        totals.emptyNet++;
        return;
      }
      totals.decisions++;
      const read = {
        px,
        py,
        side: t.play,
        zone: -1,
        count: 5,
        edge: 0,
        plan: t.plan,
        tactics: t.tactics,
        chaser: t.first.slot,
        second: t.second.slot,
      };
      const free = t.ice.filter((p) => p !== t.first && p !== t.second);
      // Score both assignments against this exact decision before games diverge.
      let missed = false;
      for (const [key, fn] of [
        ["old", before],
        ["new", defendSpot],
      ]) {
        const spots = free.map((p) => fn(p.slot, read));
        const net = spots.some(([x, y]) => x === -83 && Math.abs(y) === 2),
          slot = spots.some(([x]) => x === -71);
        if (!net) totals[key + "Net"]++;
        if (!slot) totals[key + "Slot"]++;
        if (fn === before) missed = !net || !slot;
        if (key === "new" && new Set(spots.map(String)).size !== spots.length) totals.duplicate++;
      }
      if (windows && missed) first ??= { tick: this.tick, side: t.i };
      measure(this, t, totals);
    };
    if (windows) {
      while (!first && !game.done) game.run(game.tick + 30, () => {});
      if (first) engines.forEach((e, i) => follow(input, first, e, samples[i]));
    } else game.run(Infinity, () => {});
  }
  if (windows) console.log("first miss, 0.25 then current", samples);
  else console.log(Engine === Prior ? "0.25.0" : "current", totals);
}
