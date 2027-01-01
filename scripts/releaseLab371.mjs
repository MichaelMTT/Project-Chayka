import { sample, reconcile } from "./exposure371.mjs";
// Lab only. No runtime registration, viewer projection or changes to the 0.35 tape.
import { AsyncLocalStorage } from "node:async_hooks";
import { registerHooks } from "node:module";
import { LiveMatch as Baseline } from "../src/renderer/engine/live.mts";
import { netView, goalChance } from "../src/renderer/engine/rules.mts";
import { liveEngine as stock } from "../src/renderer/sim/engine/liveEngine.mts";
import { routes, syntheticProbe } from "./skillMechanisms.mjs";

export const labVersion = "0.36.0-lab.release.1";
const scope = new AsyncLocalStorage();
const inputs = ["skater.shotVolume", "skater.blocking"];
// One player, one opportunity kind, one synthetic effective-point perturbation.
// No substitution of a measured statistic, role label, category score or overall.
export function skillInput(setup, input) {
  if (input === null) return null;
  if (!input || input.version !== 1 || Object.keys(input).sort().join() !== "change,player,version")
    throw Error("Invalid skill envelope");
  const { change, player } = input;
  const players = setup.teams.flatMap((t) => t.players).filter((p) => p.id === player);
  const route = routes.find((r) => r.id === change?.id);
  if (
    players.length !== 1 ||
    players[0].position === "G" ||
    !inputs.includes(route?.id) ||
    !syntheticProbe(change, route) ||
    Math.abs(change.delta) > 10
  )
    throw Error("Unsupported synthetic intervention");
  return Object.freeze({ player, id: change.id, delta: change.delta });
}

// Fixed at release. Remove the defending coach from lift and use raw pressure
// before Power. Keep rink side, strength and raw geometry. No fitted coefficients.
export function neutral(x) {
  if (!x.keeper) return null;
  const lift =
    (x.counts[0] === x.counts[1] ? 0.18 : 0.62) +
    (x.advantage > 0 ? 0.02 : x.counts[x.side] < x.counts[1 - x.side] ? -0.1 : 0) +
    (x.side === 0 ? 0.035 : -0.035);
  return goalChance({ ...x, lift, edge: -5.5 });
}

export function totals(rows) {
  const result = {
    attempts: rows.length,
    blocked: 0,
    emptyUnblocked: 0,
    guardedUnblocked: 0,
    missed: 0,
    saved: 0,
    goals: 0,
    neutralXg: 0,
    tapeXg: 0,
  };
  for (const row of rows) {
    if (row.outcome === "blocked") result.blocked++;
    else if (!row.release.keeper) result.emptyUnblocked++;
    else {
      if (
        !["missed", "saved", "goal"].includes(row.outcome) ||
        !Number.isFinite(row.neutralXg) ||
        !Number.isFinite(row.tapeXg)
      )
        throw Error("Incomplete guarded attempt");
      result.guardedUnblocked++;
      result[row.outcome === "goal" ? "goals" : row.outcome]++;
      result.neutralXg += row.neutralXg;
      result.tapeXg += row.tapeXg;
    }
  }
  return result;
}

// Limit a synthetic delta to one read at one decision in the pinned engine.
// Restore the original method before any downstream read, even on early exits.
function perturb(lab, p, key, decide) {
  const old = p.r;
  const own = Object.hasOwn(p, "r");
  const restore = () => {
    if (own) p.r = old;
    else delete p.r;
  };
  p.r = function (k) {
    const value = old.call(this, k);
    if (k !== key) return value;
    restore();
    lab.opportunities++;
    return value + lab.input.delta;
  };
  try {
    return decide();
  } finally {
    restore();
  }
}

export function instrument(Base) {
  return class extends Base {
    #flights = new WeakMap();
    #resolving;
    constructor(setup, tracking, lab = scope.getStore()) {
      super(setup, tracking);
      this.lab = lab;
    }
    skate() {
      super.skate();
      if (this.phase === "play" && this.lab.shifts) sample(this, this.lab.shifts);
    }
    join(t, p, slot, bench) {
      super.join(t, p, slot, bench);
      // The home box runs after home TOI and before away TOI in 0.35.
      if (!bench && this.phase === "play" && this.lab.shifts) {
        const s = this.lab.shifts.at(-1);
        if (s.endTick !== this.tick + 1) throw Error("Penalty return outside play");
        s.returnCounts = this.teams.map((u) => u.count);
      }
    }
    look(p, t, press) {
      const { input } = this.lab;
      if (
        this.lab.looks &&
        (this.teams[1 - p.i].pulled || netView(p, this.dir(p.i)).distance <= 68)
      ) {
        const count = (this.lab.looks[p.id] ??= {
          looks: 0,
          immediate: 0,
          feeds: 0,
          late: 0,
          chosen: 0,
        });
        count.looks++;
      }
      this.inLook = true;
      const decide = () => super.look(p, t, press);
      const result =
        input?.id === "skater.shotVolume" && input.player === p.id
          ? perturb(this.lab, p, "shooting", decide)
          : decide();
      this.inLook = false;
      return result;
    }
    shoot(p, ...args) {
      const before = this.lab.attempts;
      const result = super.shoot(p, ...args);
      if (this.inLook && this.lab.looks) {
        const c = this.lab.looks[p.id];
        c.chosen++;
        if (this.lab.attempts > before) c.immediate++;
        else if (this.flight?.kind === "pass" && this.flight.tip) c.feeds++;
        else if (this.flight === null && !this.holder) c.late++;
        else throw Error("Unknown shot decision");
      }
      return result;
    }
    fire(p, t, type, pressure, view, breakaway) {
      const foe = this.teams[1 - p.i];
      const release = Object.freeze({
        at: this.time,
        tick: this.tick,
        clock: this.clock,
        period: this.period,
        side: p.i,
        shooter: p.id,
        keeper: foe.pulled ? null : foe.goalie.id,
        groups: Object.freeze(this.teams.map((u) => Object.freeze(u.ice.map((z) => z.id)))),
        goalies: Object.freeze(this.teams.map((u) => (u.pulled ? null : u.goalie.id))),
        counts: Object.freeze(this.teams.map((u) => u.count)),
        advantage: this.upBy(t),
        strength: this.strength(),
        score: Object.freeze(this.teams.map((u) => u.score)),
        x: this.puck.x,
        y: this.puck.y,
        ...view,
        type,
        pressure,
        breakaway,
        rebound: this.tick < this.rebound,
      });
      const { input } = this.lab;
      const defender =
        input?.id === "skater.blocking" && foe.ice.find((q) => q.id === input.player);
      const decide = () => super.fire(p, t, type, pressure, view, breakaway);
      if (defender) perturb(this.lab, defender, "defence", decide);
      else decide();
      const a = this.flight;
      if (a?.kind === "shot" && a.start === this.tick) {
        this.#flights.set(a, release);
        this.lab.attempts++;
      }
    }
    flyShot(a) {
      this.#resolving = a;
      try {
        super.flyShot(a);
      } finally {
        this.#resolving = undefined;
      }
    }
    emit(type, p, ...rest) {
      const id = this.nextId;
      super.emit(type, p, ...rest);
      if (type !== "shot" && type !== "goal") return;
      const a = this.#resolving,
        release = this.#flights.get(a),
        e = this.events.at(-1);
      if (
        !release ||
        e.id !== id ||
        release.shooter !== e.player ||
        release.x !== e.x ||
        release.y !== e.y ||
        release.type !== e.shotType ||
        release.keeper !== (a.keeper?.id ?? null) ||
        !release.groups[release.side].includes(p.id)
      )
        throw Error("Unmatched release");
      this.lab.rows.push(
        Object.freeze({
          id,
          release,
          resolvedAt: e.t,
          outcome: a.outcome,
          tapeXg: e.xg,
          neutralXg: a.blocker ? null : neutral(release),
        }),
      );
      this.#flights.delete(a);
    }
  };
}
export const LiveMatch = instrument(Baseline);
// Use the real receipt and command replay path with a private, query-keyed module.
async function adapter() {
  if (stock.info.version !== "0.35.0") throw Error("Re-pin release observer to 0.35.0");
  const wrapper = new URL("../src/renderer/sim/engine/liveEngine.mts?lab371", import.meta.url).href;
  const hook = registerHooks({
    resolve(s, c, next) {
      if (c.parentURL === wrapper && s === "../../engine/live.mts")
        return { url: import.meta.url, shortCircuit: true };
      return next(s, c);
    },
  });
  try {
    const { liveEngine } = await import(wrapper);
    if (liveEngine.info === stock.info) throw Error("Shared production adapter");
    Object.assign(liveEngine.info, { version: labVersion, preview: true });
    return liveEngine;
  } finally {
    hook.deregister();
  }
}
let ready;
export async function observeGame(setup, tape = [], change = null) {
  const engine = await (ready ??= adapter());
  return runSession(engine, setup, tape, change);
}
export async function runSession(engine, setup, tape, change, extras = {}) {
  const lab = {
    ...extras,
    looks: Object.create(null),
    shifts: [],
    rows: [],
    attempts: 0,
    opportunities: 0,
    input: skillInput(setup, change),
  };
  const session = await scope.run(lab, () => engine.open(setup, tape));
  try {
    const b = await session.advance(Infinity),
      report = session.report();
    if (
      lab.rows.length !== lab.attempts ||
      new Set(lab.rows.map((r) => r.id)).size !== lab.attempts
    )
      throw Error("Unresolved or duplicate flight");
    const exposure = reconcile(lab.shifts, lab.rows, report, setup.rules.playoff);
    const { lookup, ...evidence } = lab;
    return { ...b, exposure, report, score: report.score, ...evidence };
  } finally {
    session.close();
  }
}
