// How suddenly saves change with distance. Codex's 21 by 9 targets, moved out 0.02 ft at a time.
// node scripts/close238/jump.mjs        Works on the engine that was built last.
import { pathToFileURL } from "node:url";
import { route } from "../../trials/sprint238/transport238.mts";
import { shot, stage } from "./stage.mjs";

export function count(m, out, o = {}) {
  let n = 0;
  for (let i = -10; i <= 10; i++)
    for (let j = 0; j < 9; j++)
      n += +shot(m, { out, target: i * 0.285, height: 0.1 + 0.475 * j, ...o }).saved;
  return n;
}
/** Largest change between neighbours from 6 to 60 ft, and the places where it is over 3 of 189 */
export function sweep(m, o, step = 0.02) {
  let last,
    worst = { change: 0 };
  const jumps = [];
  for (let k = 0; k * step <= 54; k++) {
    const out = 6 + k * step,
      n = count(m, out, o),
      change = last === undefined ? 0 : n - last;
    if (Math.abs(change) > Math.abs(worst.change)) worst = { out: +out.toFixed(2), change };
    if (Math.abs(change) > 3) jumps.push(out.toFixed(2) + ":" + change);
    last = n;
  }
  return { worst, jumps };
}
/** The gate: 4,000 spread targets, the largest change as a share of them */
export function spread(m, o, step = 0.02, points = 4000) {
  let last,
    worst = { share: 0 };
  for (let k = 0; k * step <= 54; k++) {
    const out = 6 + k * step;
    let n = 0;
    for (let i = 1; i <= points; i++)
      n += +shot(m, {
        out,
        target: (((i * 0.7548776662466927) % 1) - 0.5) * 5.7,
        height: 0.1 + ((i * 0.5698402909980532) % 1) * 3.8,
        ...o,
      }).saved;
    const share = last === undefined ? 0 : Math.abs(n - last) / points;
    if (share > worst.share) worst = { out: +out.toFixed(2), share };
    last = n;
  }
  return worst;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(route.info.version);
  const m = stage();
  for (const end of [0, 1])
    for (const screened of [false, true]) {
      console.log({
        end,
        screened,
        14.69: count(m, 14.69, { end, screened }),
        14.71: count(m, 14.71, { end, screened }),
      });
      console.log("  ", JSON.stringify(sweep(m, { end, screened })));
    }
  for (const end of [0, 1])
    for (const cover of [0, 0.5, 1])
      console.log(
        "4,000 targets",
        { end, cover },
        spread(m, { end, cover, screened: cover > 0.5 }, 0.02),
      );
  if (route.info.version.includes("reach.4-")) {
    // One cause at a time: posture read from `out`, flight time in ticks held or changed.
    const plane = m.plane.bind(m);
    for (const screened of [false, true]) {
      const at = (out, ticks) => {
        m.plane = (a, g) => plane({ ...a, end: ticks }, g);
        return count(m, out, { screened });
      };
      console.log({
        screened,
        "block, 1 tick": at(14.69, 1),
        "stand, 1 tick": at(14.71, 1),
        "block, 2 ticks": at(14.69, 2),
        "stand, 2 ticks": at(14.71, 2),
      });
    }
  }
}
