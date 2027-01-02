// What the stock formula expects of a shot that is on net: p / (p + (1 - p)(1 - w)).
import { goalChance } from "../../src/renderer/engine/rules.mts";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function needed(m, a, press, view, rebound) {
  const p = a.by,
    g = a.keeper,
    { type, breakaway } = a,
    c = { ...view, type, rebound, breakaway, lift: m.lift(p) };
  const odds = goalChance({
    ...c,
    pressure: press * (1 - p.a("power") * 0.03),
    edge:
      p.r("shooting") -
      g.r("goaltending") +
      m.gift(p, type, rebound) -
      g.a("reflex") * 0.35 -
      (type === "One-timer" ? g.a("cross") * 1.1 : 0),
  });
  const wide = clamp(
    0.285 +
      view.distance * 0.0022 +
      press * 0.09 -
      (p.r("shooting") - 75) * 0.003 +
      (type === "Tip" ? 0.12 : 0),
    0.12,
    0.55,
  );
  return odds / (odds + (1 - odds) * (1 - wide));
}
