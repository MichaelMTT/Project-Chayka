// Synthetic only. Observe the stock target after a new decision and the
// subsequent route. No interception of random numbers, positions or orders.
import { LiveMatch } from "../src/renderer/engine/live.mts";
import { digest } from "./realism-moments-169.mjs";
import assert from "node:assert/strict";
export class Trace extends LiveMatch {
  episodes = [];
  observedRoutes = new Map();
  endRoute(g, reason) {
    const e = this.observedRoutes.get(g);
    if (!e) return;
    this.episodes.push({
      ...e,
      reason,
      ticks: this.tick - e.start + Number(reason === "arrived" || reason === "stoppage"),
    });
    this.observedRoutes.delete(g);
  }
  tend(t, d) {
    super.tend(t, d);
    const g = t.goalie,
      e = this.observedRoutes.get(g);
    if (e && Math.abs(g.ty - e.target) > 0.75) this.endRoute(g, "retargeted");
    if (
      this.observedRoutes.has(g) ||
      this.clock < 0 ||
      g.down > this.tick ||
      Math.abs(g.x + 86 * d) > 5 ||
      Math.abs(g.y) > 4 ||
      Math.abs(g.ty - g.y) < 2 ||
      g.ty * g.y >= 0
    )
      return;
    const shot = this.flight?.kind === "shot" && this.flight.by.i !== t.i && !this.flight.blocker;
    this.observedRoutes.set(g, {
      start: this.tick,
      target: g.ty,
      side: t.i,
      period: this.period,
      shot,
      initial: Math.abs(g.ty - g.y),
      peak: 0,
    });
  }
  skate() {
    for (const [g, e] of this.observedRoutes) {
      const t = this.teams[g.i];
      if (
        this.clock < 0 ||
        t.pulled ||
        g !== t.goalie ||
        g.down > this.tick ||
        this.period !== e.period
      )
        this.endRoute(g, "unavailable");
    }
    super.skate();
    for (const [g, e] of this.observedRoutes) {
      e.peak = Math.max(e.peak, Math.abs(g.vy));
      if (Math.abs(e.target - g.y) <= 0.5) this.endRoute(g, "arrived");
    }
  }
  step() {
    super.step();
    if (this.phase !== "play" || this.done)
      for (const g of this.observedRoutes.keys()) this.endRoute(g, "stoppage");
  }
}
export function trace(s) {
  const game = new Trace(structuredClone(s), true);
  game.run(Infinity, () => {});
  assert.equal(game.observedRoutes.size, 0);
  const packet = (m) => digest({ ...m.take(), score: m.teams.map((t) => t.score) });
  const clean = new LiveMatch(structuredClone(s), true);
  clean.run(Infinity, () => {});
  assert.equal(packet(game), packet(clean));
  return game.episodes;
}
