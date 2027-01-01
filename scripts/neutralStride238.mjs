// Synthetic one-tick intervention on stock 0.35 push. Input top is already
// adjusted for energy, equipment and puck carriage. No rating conversion,
// engine registration, collisions, fatigue, RNG or replay changes.
import { DT, LiveMatch } from "../src/renderer/engine/live.mts";

function push(state, tick, top, grip) {
  const p = { ...state };
  LiveMatch.prototype.push.call({ tick }, p, top, grip);
  return p;
}

// One normalized sensitivity axis at a time. Bounds are experimental.
// Return stock verbatim outside the tested straight/turn opportunities.
export function strideStep(state, { tick, top, grip }, probe) {
  const stock = push(state, tick, top, grip);
  if (probe == null) return stock;
  const { skill, delta } = probe;
  if (
    !["skater.speed", "skater.acceleration", "skater.agility"].includes(skill) ||
    !Number.isFinite(delta) ||
    Math.abs(delta) > 1 ||
    Object.keys(probe).sort().join() !== "delta,skill"
  )
    throw Error("Expected a single normalized skating intervention");
  if (delta === 0) return stock;
  const { x, y, vx, vy, tx, ty, effort } = state;
  const dx = tx - x,
    dy = ty - y;
  const distance = Math.hypot(dx, dy);
  const speed = Math.hypot(vx, vy);
  const cap = top * effort;
  // Stay in open ice. Abstain for braking, tiny corrections, goalies,
  // collisions with the rink boundary or disabled skaters.
  if (
    state.goalie ||
    state.down > tick ||
    Math.abs(x) > 60 ||
    Math.abs(y) > 30 ||
    speed > 40 ||
    !(top > 0 && top <= 40 && grip > 0 && grip <= 40 && effort > 0 && effort <= 1) ||
    distance * 1.9 < cap * 1.05 ||
    distance < 0.4
  )
    return stock;
  const cross = vx * dy - vy * dx;
  const dot = vx * dx + vy * dy;
  const straight = speed === 0 || (dot > 0 && Math.abs(cross) <= 1e-10 * speed * distance);
  if (straight && skill === "skater.speed" && speed >= 0.85 * cap && speed <= 1.05 * cap)
    return push(state, tick, top * (1 + 0.05 * delta), grip);
  if (straight && skill === "skater.acceleration" && speed < 0.85 * cap)
    return push(state, tick, top, grip * (1 + 0.1 * delta));
  if (skill !== "skater.agility" || speed < 6 || Math.abs(cross) < 0.25 * speed * distance)
    return stock;
  // A grip change alone also changes braking. Keep the trial heading but
  // restore stock speed, so the change only redirects this tick's motion.
  const turn = push(state, tick, top, grip * (1 + 0.1 * delta));
  if (turn.vx === stock.vx && turn.vy === stock.vy) return stock;
  const ratio = Math.hypot(stock.vx, stock.vy) / Math.hypot(turn.vx, turn.vy);
  const nextX = turn.vx * ratio,
    nextY = turn.vy * ratio;
  return { ...stock, vx: nextX, vy: nextY, x: x + nextX * DT, y: y + nextY * DT };
}
