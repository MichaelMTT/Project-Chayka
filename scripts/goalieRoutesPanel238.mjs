import { trace } from "./goalieRoutes238.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setup } from "./deviationPanel238.mjs";
const routes = [];
for (let l = 0; l < 4; l++) {
  const league = createLeague({ ...defaultConfig(), seed: 1521 + l });
  for (let j = 0; j < 4; j++) {
    const i = l * 4 + j,
      s = setup(league, i);
    s.seed = 756000 + i;
    routes.push(...trace(s));
  }
}
for (const shot of [true, false]) {
  const group = routes.filter((r) => r.shot === shot);
  const times = group
    .filter((r) => r.reason === "arrived")
    .map((r) => r.ticks)
    .sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      shot,
      n: group.length,
      reasons: group.reduce((a, r) => {
        a[r.reason] = (a[r.reason] ?? 0) + 1;
        return a;
      }, {}),
      median: times[Math.floor(times.length / 2)] ?? null,
      peak: group.reduce((x, e) => Math.max(x, e.peak), 0),
    }),
  );
}
