// Shared: the games of one league, for the stock engine and for the lab engine.
import { route, prepare } from "../../trials/sprint238/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { profile } from "../firstProfile238.mjs";
import { createLeague, defaultConfig } from "../../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../../src/renderer/sim/franchise/lines.mts";
import { engine } from "../../src/renderer/sim/engine/registry.mts";

export { route };
export function* games(seed, count = 4) {
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
  for (const g of l.schedule.slice(0, count)) yield { l, setup: setupFor(l, g) };
}
/** arm: stock, unknown (no grades), neutral (all 50) or profile (Codex's generated grades) */
export async function play({ l, setup }, seed, arm) {
  if (arm === "stock") return engine().result(setup, []);
  const v = synthetic(setup, { seed, arm: arm === "profile" ? "unknown" : arm });
  if (arm === "profile")
    for (const p of v.players) p.skills = profile(l, l.players[p.player]).skills;
  return route.result(prepare(setup, v), []);
}
