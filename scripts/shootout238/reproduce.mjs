// The current candidate (draw204), before any change. node scripts/shootout238/reproduce.mjs
import assert from "node:assert/strict";
import { LiveMatch } from "../../candidates/draw204/live.mts";
import { load, merge, rates, setups, shootout, tally } from "./lab.mjs";

const cases = [...setups(9510001, 9510006)];
const words = (r) => r.tries.map((e) => e.outcome).join();
const base = cases.map((c) => shootout(LiveMatch, load(c.setup, c.seed), { trace: true }));
console.log("shootouts", base.length, rates(merge(base.map((r) => tally(r.tries)))));

// The result exists on the release tick, before the puck or keeper has answered it.
let releases = 0;
for (const r of base)
  r.path.forEach((f, i) => {
    if (f.step !== 2 || r.path[i - 1].step !== 1) return;
    releases++;
    const last = r.path.findLast((x) => x.attempt === f.attempt && x.step === 2);
    assert.equal(last.goal, f.goal);
    assert.equal(f.goal, r.tries[f.attempt].outcome === "goal");
  });
console.log(
  "decided on the release tick",
  releases,
  "of",
  merge(base.map((r) => tally(r.tries))).attempts,
);

const compare = (name, change) => {
  let outcomes = 0,
    paths = 0;
  cases.forEach((c, i) => {
    const r = shootout(LiveMatch, ...change(c));
    outcomes += words(r) !== words(base[i]);
    const at = (x) => JSON.stringify(x.tries.map((e) => [e.outcome, e.x, e.y, e.to]));
    paths += at(r) !== at(base[i]);
  });
  console.log(name, { pairs: cases.length, outcomes, releasesOrTargets: paths });
  return outcomes;
};
const skater =
  "wristAccuracy wristPower snapAccuracy snapPower puckControl speed acceleration agility composure";
const goalie = "positioning tracking lateralSpeed glove blocker lowCoverage recovery";
for (const [list, isGoalie] of [
  [skater, false],
  [goalie, true],
])
  for (const k of list.split(" "))
    for (const value of [25, 75])
      compare(`${isGoalie ? "goalie" : "skater"}.${k}=${value}`, (c) => [
        load(c.setup, c.seed, {
          grades: [0, 1].map((side) => ({ side, goalie: isGoalie, keys: { [k]: value } })),
        }),
      ]);
// Keepers who cannot move, standing at the post, still get the same result.
const frozen = (c) => [
  load(c.setup, c.seed),
  {
    tweak(m) {
      const push = m.push;
      m.push = function (p, ...rest) {
        if (p.goalie) Object.assign(p, { y: 30, vx: 0, vy: 0 });
        else push.call(this, p, ...rest);
      };
    },
  },
];
assert.equal(compare("keeper 30 ft out of the net", frozen), 0);
for (const [key, isGoalie] of [
  ["shooting", false],
  ["goaltending", true],
])
  compare("control, legacy " + key + " 95", (c) => [
    load(c.setup, c.seed, { ratings: [{ side: 0, goalie: isGoalie, key, value: 95 }] }),
  ]);
