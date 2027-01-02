// Full ordinary eight-club calendar to draft. Both selectors receive each
// identical game setup on the candidate's career path. Sequential inside each
// pair so that diagnostics cannot affect another game.
import assert from "node:assert/strict";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { LiveMatch as Old } from "../src/renderer/engine/live.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { advance, blocker } from "../src/renderer/sim/franchise/season.mts";
import { careerRoute } from "./sprintCareer238.mjs";
import { job, route } from "../trials/sprint238/transport238.mts";
import { digest } from "../src/renderer/sim/engine/digest.mts";
assert.equal(route.info.version, "0.36.0-lab.draw204-9c1b65ecd851b8d9");
let l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 9307001 });
const draw = LiveMatch.prototype.drop,
  choice = LiveMatch.prototype.taker;
let sides = 0,
  qualified = 0,
  changed = 0,
  games = 0,
  same = 0;
const totals = [
  [0, 0, 0],
  [0, 0, 0],
];
LiveMatch.prototype.drop = function () {
  if (this.taker === choice)
    for (const t of this.teams) {
      sides++;
      if (t.ice.some((p) => p.slot === 1 && !p.back && p.sheet.alternate === "C")) qualified++;
      if (choice.call(this, t) !== Old.prototype.taker.call(this, t)) changed++;
    }
  return draw.call(this);
};
let queue = Promise.resolve();
const { runner } = careerRoute(
  () => l,
  "profile",
  (data) =>
    (queue = queue.then(async () => {
      const results = [];
      for (const [i, select] of [Old.prototype.taker, choice].entries()) {
        LiveMatch.prototype.taker = select;
        const result = await job(structuredClone(data));
        results.push(result);
        const r = result.report;
        totals[i][0] += r.score[0] + r.score[1] - Number(r.finish === "SO");
        for (const team of r.final.teams) {
          totals[i][1] += team.shots;
          totals[i][2] += team.pim;
        }
      }
      games++;
      if (digest(results[0].report) === digest(results[1].report)) same++;
      return results[1];
    })),
);
for (let w = 0; w < 52 && l.phase !== "Draft"; w++) {
  assert.ok(!blocker(l), l.date + " " + blocker(l)?.text);
  const next = (await advance(l, runner, "week")).league;
  assert.ok(next.date > l.date);
  l = JSON.parse(JSON.stringify(next));
}
assert.equal(l.phase, "Draft");
console.log({ sides, qualified, changed, games, same, totals, phase: l.phase });
