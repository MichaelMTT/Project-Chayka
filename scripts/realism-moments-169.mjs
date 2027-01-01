// #169. Standalone reader for the synthetic 0.35.0 baseline. No fixture writer.
import { createHash } from "node:crypto";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import replayLineup from "../tests/js/replayLineup.cjs";
const base = {
  forecheck: "1-2-2",
  neutralZone: "1-2-2 trap",
  coverage: "Zone",
  offence: "Cycle",
  breakout: "Controlled",
  entry: "Balanced",
  shooting: "Balanced",
  powerPlay: "1-3-1",
  penaltyKill: "Box",
};
export function setupOf(name, seed) {
  if (name !== "base") throw Error("Unexpected #169 scenario");
  const setup = replayLineup(seed);
  setup.rules = { playoff: false, injuries: false };
  for (const t of setup.teams) t.tactics = { ...t.tactics, ...base };
  return setup;
}
const round = (n) => Math.round(n * 10) / 10;
const dir = (side, period) => (side ? -1 : 1) * (period % 2 ? 1 : -1);

/** Plays the fixture's game. `step` seconds at a time watches it, and leaving it out plays it through. */
export async function replay(engine, moment, step = Infinity) {
  const setup = setupOf(moment.scenario, moment.seed),
    session = await engineFor(engine).open(setup),
    frames = [],
    events = [];
  for (let t = step, done = false; !done; t += step) {
    const b = await session.advance(t);
    frames.push(...b.frames);
    events.push(...b.events);
    done = b.done;
  }
  const report = session.report();
  session.close();
  return { setup, frames, events, score: report.score, report };
}
export function digest({ frames, events, score }) {
  const h = createHash("sha256");
  for (const f of frames) {
    h.update(`${f.t} ${f.period} ${f.clock} ${f.carrier} ${f.onIce} ${f.puck.x} ${f.puck.y}`);
    h.update(new Uint8Array(f.motion.buffer, f.motion.byteOffset, f.motion.byteLength));
  }
  return h.update(JSON.stringify([events, score])).digest("hex");
}
/** Skaters of one frame, in feet from centre with the named club attacking towards +x. */
function view(game, frame, side) {
  const d = dir(side, frame.period),
    of = new Map(game.setup.teams.flatMap((t, i) => t.players.map((p) => [p.id, [i, p.position]])));
  const all = frame.onIce.slice(0, frame.activeCount).map((id, k) => ({
    id,
    side: of.get(id)[0],
    goalie: of.get(id)[1] === "G",
    x: frame.motion[k * 4] * d,
    y: frame.motion[k * 4 + 1] * d,
  }));
  const skaters = all.filter((p) => !p.goalie);
  return {
    puck: { x: frame.puck.x * d, y: frame.puck.y * d },
    mine: skaters.filter((p) => p.side === side),
    theirs: skaters.filter((p) => p.side !== side),
  };
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sideOf = (game, id) => game.setup.teams.findIndex((t) => t.players.some((p) => p.id === id));

/** What the recording shows. Each answer is a plain fact to compare, not a judgement. */
export const observe = {
  entry(game, m) {
    const f = game.frames.find((q) => Math.round(q.t * 10) === m.tick),
      v = view(game, f, sideOf(game, m.player));
    return {
      carrier: f.carrier,
      skaters: [v.mine.length, v.theirs.length],
      defendersGoalSide: v.theirs.filter((p) => p.x > v.puck.x - 3).length,
      nearestDefenderBehind: round(v.puck.x - Math.max(...v.theirs.map((p) => p.x))),
    };
  },
  shift(game, m) {
    // Counts only time on the clock, back from the moment the skater leaves.
    let played = 0;
    const last = game.frames.findIndex((q) => Math.round(q.t * 10) === m.tick);
    for (let k = last - 1; k >= 0; k--) {
      const f = game.frames[k];
      if (!f.onIce.slice(0, f.activeCount).includes(m.player)) break;
      if (f.running) played++;
    }
    return { secondsPlayed: Math.round(played / 10) };
  },
  change(game, m) {
    const k = game.frames.findIndex((q) => Math.round(q.t * 10) === m.tick),
      [was, now] = [game.frames[k - 1], game.frames[k]],
      side = sideOf(game, m.player),
      on = (f) => f.onIce.slice(0, f.activeCount).includes(m.player);
    return {
      leaves: on(was) && !on(now),
      puckInOwnZone: round(view(game, now, side).puck.x),
      possession: now.possession === (side ? "away" : "home") ? "own" : "other",
    };
  },
  killer(game, m) {
    const side = sideOf(game, m.player),
      from = game.frames.findIndex((q) => Math.round(q.t * 10) === m.tick);
    let held = 0,
      still = 0;
    const first = view(game, game.frames[from + 100], side);
    for (const f of game.frames.slice(from)) {
      const v = view(game, f, side);
      if (!f.running || v.puck.x < 25 || v.mine.length >= v.theirs.length) break;
      if (f.carrier && sideOf(game, f.carrier) !== side) break;
      held++;
      const partners = first.mine.filter((p) => p.x < 25);
      if (
        held > 100 &&
        partners.length &&
        partners.every((p) => v.mine.some((q) => q.id === p.id && apart(p, q) < 6))
      )
        still++;
    }
    return {
      secondsInTheirZone: Math.round(held / 10),
      secondsPartnersStand: Math.round(still / 10),
    };
  },
  slot(game, m) {
    const side = sideOf(game, m.player);
    let k = game.frames.findIndex((q) => Math.round(q.t * 10) === m.tick),
      free = 0;
    for (; k >= 0; k--) {
      const v = view(game, game.frames[k], side),
        p = v.mine.find((q) => q.id === m.player);
      if (!p || p.x < 62 || p.x > 88 || Math.abs(p.y) >= 16) break;
      if (Math.min(...v.theirs.map((q) => apart(p, q))) <= 10) break;
      free++;
    }
    return { secondsFreeInTheSlot: round(free / 10) };
  },
  pass(game, m) {
    const f = game.frames.find((q) => Math.round(q.t * 10) === m.tick - 1),
      v = view(game, f, sideOf(game, m.player)),
      [from, to] = [m.player, m.other].map((id) => v.mine.find((p) => p.id === id)),
      e = game.events.find(
        (q) => q.type === "pass" && q.player === m.player && q.t * 10 >= m.tick - 1,
      );
    return {
      outcome: e?.outcome,
      feet: Math.round(apart(from, to)),
      nearestToPasser: Math.round(Math.min(...v.theirs.map((q) => apart(q, from)))),
      nearestToReceiver: Math.round(Math.min(...v.theirs.map((q) => apart(q, to)))),
    };
  },
  overtime(game, m) {
    const f = game.frames.find((q) => Math.round(q.t * 10) === m.tick),
      v = view(game, f, sideOf(game, m.player));
    return {
      skaters: [v.mine.length, v.theirs.length],
      carrier: f.carrier,
      puckLeavesOwnZone: round(v.puck.x),
      nearestOpponent: Math.round(Math.min(...v.theirs.map((q) => apart(q, v.puck)))),
    };
  },
};
