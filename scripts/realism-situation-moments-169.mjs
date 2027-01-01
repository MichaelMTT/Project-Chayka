// #169, second pass. Exact moments of uneven clubs, late leads, empty nets, overtime and shootouts, described
// from recorded frames and events only. Every one is a whole game from the opening draw.
import { createHash } from "node:crypto";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { digest, setupOf } from "./realism-moments-169.mjs";

export { digest };
const round = (n) => Math.round(n * 10) / 10;
export const setupHash = (setup) =>
  createHash("sha256").update(JSON.stringify(setup)).digest("hex");
const clampRating = (v) => Math.max(40, Math.min(99, v));
const skills = ["skating", "shooting", "passing", "puck", "defence", "physical"];
/** Adds to ratings and keeps the differences inside the club. */
function shift(team, { goaltending = 0, lines, ...by }) {
  const top = new Set([...team.lines.forwards[0], ...team.lines.defence[0]]);
  for (const p of team.players) {
    if (p.position === "G")
      p.ratings.goaltending = clampRating(p.ratings.goaltending + goaltending);
    else {
      const more = lines ? (top.has(p.id) ? lines[0] : lines[1]) : 0;
      for (const k of skills) p.ratings[k] = clampRating(p.ratings[k] + (by[k] ?? 0) + more);
    }
  }
}

export function startOf(m) {
  const s = setupOf("base", m.seed);
  s.teams.forEach((t, i) => {
    shift(t, m.setup.shift[i]);
    if (m.setup.tactics) Object.assign(t.tactics, m.setup.tactics[i]);
  });
  return s;
}

const gather = async (session, step) => {
  const frames = [],
    events = [];
  for (let t = step, done = false; !done; t += step) {
    const b = await session.advance(t);
    frames.push(...b.frames);
    events.push(...b.events);
    done = b.done;
  }
  const report = session.report();
  session.close();
  return { frames, events, report, score: report.score };
};
/** Plays the recording: the setup and the accepted commands at their recorded times. */
export async function replay(engine, m, step = Infinity) {
  const setup = startOf(m),
    log = m.commands.map(({ at, side, command }) => ({ at, side, command }));
  return { setup, log, ...(await gather(await engineFor(engine).open(setup, log), step)) };
}
/** Plays it the way a coach does: runs to each time, sends the command and keeps the receipt. */
export async function coached(engine, m) {
  const setup = startOf(m),
    session = await engineFor(engine).open(setup),
    frames = [],
    events = [],
    receipts = [];
  const take = (b) => {
    frames.push(...b.frames);
    events.push(...b.events);
  };
  for (const c of m.commands) {
    take(await session.advance(c.at));
    receipts.push(await session.send(c.side, c.command));
  }
  take(await session.advance(Infinity));
  const { score } = session.report();
  session.close();
  return { setup, frames, events, receipts, score };
}

const dir = (side, period) => (side ? -1 : 1) * (period % 2 ? 1 : -1);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clubs = (game) => {
  const of = new Map();
  game.setup.teams.forEach((t, i) => t.players.forEach((p) => of.set(p.id, [i, p.position])));
  return of;
};
const index = (game, tick) => {
  const k = game.frames.findIndex((f) => Math.round(f.t * 10) === tick);
  if (k < 0) throw Error(`No frame at tick ${tick}.`);
  return k;
};
/** One frame with the named club attacking towards +x. */
function view(game, f, side) {
  const d = dir(side, f.period),
    of = (game.of ??= clubs(game));
  const people = f.onIce.slice(0, f.activeCount).map((id, k) => ({
    id,
    side: of.get(id)[0],
    goalie: of.get(id)[1] === "G",
    x: f.motion[k * 4] * d,
    y: f.motion[k * 4 + 1] * d,
  }));
  const skaters = people.filter((p) => !p.goalie);
  return {
    puck: { x: f.puck.x * d, y: f.puck.y * d },
    mine: skaters.filter((p) => p.side === side),
    theirs: skaters.filter((p) => p.side !== side),
    goalies: people.filter((p) => p.goalie).map((p) => p.side),
  };
}
const sideOf = (game, id) => (game.of ??= clubs(game)).get(id)[0];
const nearest = (list, at) => Math.round(Math.min(...list.map((p) => apart(p, at))));
const label = (side) => (side ? "away" : "home");
/** Tenths until the club no longer has the puck, or play stops. */
const keeps = (game, k, side) => {
  let n = 0;
  while (game.frames[k + n]?.running && game.frames[k + n].possession === label(side)) n++;
  return n;
};

export const observe = {
  openNet(game, m) {
    const side = sideOf(game, m.player),
      k = index(game, m.tick),
      v = view(game, game.frames[k], side),
      held = keeps(game, k, side),
      until = game.frames[k + held - 1].t + 0.1;
    return {
      carrier: game.frames[k].carrier,
      otherNetEmpty: !v.goalies.includes(1 - side),
      feetToNet: Math.round(apart(v.puck, { x: 89, y: 0 })),
      nearestOpponent: nearest(v.theirs, v.puck),
      shotBeforeLosingIt: game.events.some(
        (e) =>
          (e.type === "shot" || e.type === "goal") &&
          e.side === label(side) &&
          e.t >= m.tick / 10 &&
          e.t <= until + 1,
      ),
      secondsKept: round(held / 10),
    };
  },
  overLine(game, m) {
    const k = index(game, m.tick),
      [was, now] = [game.frames[k - 1], game.frames[k]],
      end = Math.sign(now.puck.x),
      u = (89 - was.puck.x * end) / ((now.puck.x - was.puck.x) * end);
    // The club that defends this end.
    const owner = dir(0, now.period) * end < 0 ? 0 : 1;
    const goals = (e) => e.type === "goal" && Math.abs(e.t - now.t) < 3;
    return {
      netEmpty: !view(game, now, owner).goalies.includes(owner),
      crossesFeetFromMiddle: round(Math.abs(was.puck.y + (now.puck.y - was.puck.y) * u)),
      speed: Math.round(apart(was.puck, now.puck) * 10),
      goalGiven: game.events.some(goals),
    };
  },
  delayed(game, m) {
    const e = game.events.find((q) => q.type === "penalty" && q.t * 10 >= m.tick - 1),
      guilty = e.side === "home" ? 0 : 1,
      end = index(game, Math.round(e.t * 10));
    let k = end - 1;
    const other = 1 - guilty;
    const carried = (f) => f.carrier && sideOf(game, f.carrier) === guilty;
    while (k > 0 && game.frames[k].running && !carried(game.frames[k])) k--;
    const span = game.frames.slice(k + 1, end);
    return {
      infraction: e.infraction,
      guiltyClub: e.side,
      secondsWithoutTheGuiltyClubCarrying: round(span.length / 10),
      secondsWithSixSkaters: round(
        span.filter((f) => view(game, f, other).mine.length > 5).length / 10,
      ),
      goalieStaysIn: span.every((f) => view(game, f, other).goalies.includes(other)),
    };
  },
  playsBack(game, m) {
    const side = sideOf(game, m.player),
      f = game.frames[index(game, m.tick) - 1],
      v = view(game, f, side),
      [from, to] = [m.player, m.other].map((id) => v.mine.find((p) => p.id === id)),
      score = game.events.filter((e) => e.t <= f.t).at(-1).score;
    return {
      goalsDown: score[1 - side] - score[side],
      secondsLeft: round(f.clock),
      puckX: Math.round(v.puck.x),
      feetBack: Math.round(from.x - to.x),
      nearestToPasser: nearest(v.theirs, from),
      ownNetEmpty: !v.goalies.includes(side),
    };
  },
  goalieIn(game, m) {
    const k = index(game, m.tick),
      f = game.frames[k],
      v = view(game, f, m.side),
      score = game.events.filter((e) => e.t <= f.t).at(-1).score;
    const last = game.frames
      .slice(0, k + 1)
      .filter((q) => q.period === 3 && q.clock <= 72 && q.running);
    const own = last.filter((q) => q.carrier && sideOf(game, q.carrier) === m.side);
    return {
      goalsDown: score[1 - m.side] - score[m.side],
      secondsLeft: round(f.clock),
      goalieOnTheIce: v.goalies.includes(m.side),
      secondsCarriedSinceSeventyTwo: round(own.length / 10),
      ofThoseOverHisOwnLine: round(
        own.filter((q) => view(game, q, m.side).puck.x > -25).length / 10,
      ),
    };
  },
  givesAway(game, m) {
    const side = sideOf(game, m.player),
      k = index(game, m.tick),
      v = view(game, game.frames[k - 1], side);
    let n = 0;
    while (
      game.frames[k + n]?.running &&
      !(game.frames[k + n].carrier && sideOf(game, game.frames[k + n].carrier) !== side) &&
      !(game.frames[k + n].carrier && n > 0)
    )
      n++;
    const next = game.frames[k + n]?.carrier;
    return {
      skaters: [v.mine.length, v.theirs.length],
      puckX: Math.round(v.puck.x),
      nearestOpponent: nearest(v.theirs, v.puck),
      dumped: game.events.some(
        (e) => e.player === m.player && e.outcome === "dumped" && Math.abs(e.t * 10 - m.tick) < 2,
      ),
      nextCarrier: next ? (sideOf(game, next) === side ? "own" : "other") : "none",
    };
  },
  boxShooter(game, m) {
    const call = game.events.filter((e) => e.type === "penalty" && e.player === m.player).at(-1),
      first = game.events.find((e) => e.type === "shootout" && e.player === m.player);
    return {
      infraction: call.infraction,
      secondsLeftToServe: round(call.minutes * 60 - call.clock),
      calledInPeriod: call.period,
      shootsAnyway: !!first,
      outcome: first.outcome,
    };
  },
  shootout(game) {
    const all = game.events.filter((e) => e.type === "shootout");
    return {
      attempts: all.length,
      goals: all.filter((e) => e.outcome === "goal").length,
      saved: all.filter((e) => e.outcome === "saved").length,
      missed: all.filter((e) => e.outcome === "missed").length,
      order: all.map((e) => e.player),
    };
  },
  rush(game, m) {
    const side = sideOf(game, m.player),
      f = game.frames[index(game, m.tick)],
      v = view(game, f, side),
      skating = (id) =>
        game.setup.teams.flatMap((t) => t.players).find((p) => p.id === id).ratings.skating;
    return {
      carrier: f.carrier,
      carrierSkating: skating(m.player),
      defenders: v.theirs.length,
      defendersGoalSide: v.theirs.filter((p) => p.x > v.puck.x - 3).length,
      nearestDefenderBehind: round(v.puck.x - Math.max(...v.theirs.map((p) => p.x))),
      fastestDefender: Math.max(...v.theirs.map((p) => skating(p.id))),
    };
  },
  stillEmpty(game, m) {
    const pulled = m.commands.find((c) => c.command.type === "empty-net"),
      side = pulled.side === "home" ? 0 : 1,
      tie = game.events.find(
        (e) => e.type === "goal" && e.t > pulled.at && e.score[0] === e.score[1],
      ),
      over = game.frames.filter((f) => f.period === 4 && f.running),
      empty = over.filter((f) => !view(game, f, side).goalies.includes(side));
    return {
      pulledWithSecondsLeft: round(pulled.clock),
      tiedWithSecondsLeft: tie ? round(tie.clock) : null,
      overtimeSeconds: round(over.length / 10),
      overtimeSecondsWithTheNetEmpty: round(empty.length / 10),
      overtimeGoal: game.events.find((e) => e.type === "goal" && e.period === 4)?.side ?? null,
    };
  },
  commands(game, m) {
    const from = m.commands[0].at,
      late = game.events.filter((e) => e.t >= from && e.period === 3),
      side = m.commands[0].side;
    return {
      attemptsAfter: late.filter((e) => (e.type === "shot" || e.type === "goal") && e.side === side)
        .length,
      dumpsAfter: late.filter((e) => e.outcome === "dumped" && e.side === side).length,
      timeouts: late.filter((e) => e.type === "timeout").length,
      goalieChanges: late.filter((e) => e.type === "goalie-change").length,
    };
  },
};
/** The events around a moment, without routine passes. */
export function excerpt(game, m) {
  const whole = m.kind === "shootout" || m.kind === "boxShooter";
  return game.events
    .filter((e) => (whole ? e.period > 4 : Math.abs(e.t - m.tick / 10) <= 12))
    .filter((e) => e.type !== "pass" || e.player === m.player)
    .map(({ t, period, clock, type, side, player, other, outcome, score }) =>
      JSON.parse(JSON.stringify({ t, period, clock, type, side, player, other, outcome, score })),
    );
}
