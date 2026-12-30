// #198: report trade prices without advancing a career or running a draft lottery.
import assert from "node:assert/strict";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { judge, pickValue, standing } from "../src/renderer/sim/franchise/market.mts";
import { turns } from "../src/renderer/sim/franchise/scouting.mts";
import { combinations } from "../src/renderer/sim/franchise/postseason.mts";
import { addCondition, termChoices } from "../src/renderer/sim/franchise/conditions.mts";
import { lockedPicks } from "../src/renderer/sim/franchise/draftInventory.mts";

const l = createLeague({ ...defaultConfig(), seed: 198 });
const ids = l.clubs.map((c) => c.id);
const first = (id, wait = 0) =>
  l.picks.find((k) => k.original === id && k.year === l.season + 1 + wait && k.round === 1);
const price = (id, wait = 0) => pickValue(l, first(id, wait), null);
const rng = l.rng;
const failures = [];
const check = (value, message) => {
  if (!value) failures.push(message);
};
const start = price(ids[0]);
l.clubs.reverse();
console.log("Same opening pick before/after reversing club storage", start, price(ids[0]));
check(Math.abs(start - price(ids[0])) < 1e-8, "Opening value depends on club storage order");
l.clubs.reverse();
const total = combinations.reduce((a, b) => a + b);
assert.equal(total, 1000);
console.log(
  "Full eligible field, last club draw share and probability of #1",
  combinations[0] / total,
  (combinations[0] + combinations.slice(11).reduce((a, b) => a + b)) / total,
);
l.phase = "Regular season";
// Controlled results. Every club plays once per cycle against a different opponent.
l.schedule = [];
let earlyGap;
for (let gp = 1; gp <= l.config.games; gp++) {
  const ring = ids.slice(1),
    n = gp % ring.length;
  const order = [ids[0], ...ring.slice(n), ...ring.slice(0, n)];
  for (let i = 0; i < ids.length / 2; i++) {
    const home = order[i],
      away = order.at(-1 - i);
    l.schedule.push({
      home,
      away,
      result: { score: ids.indexOf(home) < ids.indexOf(away) ? [1, 3] : [3, 1], finish: "REG" },
    });
  }
  if ([4, 42, 80, 84].includes(gp)) {
    const bottom = price(ids[0]),
      top = price(ids.at(-1));
    const gap = bottom - top;
    if (gp === 4) earlyGap = gap;
    check(
      gap > 0 && (gp === 4 || gap > earlyGap),
      "Expected a larger gap as records settle at " + gp,
    );
    check(price(ids[0], 1) - price(ids.at(-1), 1) < gap, "Future picks retain too much certainty");

    console.log(
      "GP, bottom, top, bottom next year, top next year",
      gp,
      price(ids[0]),
      price(ids.at(-1)),
      price(ids[0], 1),
      price(ids.at(-1), 1),
    );
  }
}
const field = standing(l);
const [third, second, , , winner] = field;
const k = first(winner),
  later = first(winner, 1);
const terms = termChoices(l, k, winner, third, []).find((t) => t.kind === "lottery");
assert.ok(terms);
addCondition(l, k, terms, winner, third);
assert.ok(lockedPicks(l).has(k.id) && lockedPicks(l).has(later.id));
l.conditions.pop();
const before = price(winner);
assert.equal(pickValue(l, { ...k, owner: third }, null), before);
l.phase = "Draft";
l.date = "2027-06-25";
l.draft = {
  order: [winner, second, third, ...field.filter((id) => ![winner, second, third].includes(id))],
  made: [],
};
assert.equal(turns(l)[0].pickId, k.id);
console.log(
  "Fifth seed before draw, known #1, #3, #32",
  before,
  price(winner),
  price(third),
  price(field.at(-1)),
);
check(
  price(winner) > before && price(winner) > price(third),
  "Known #1 lacks a premium over its pre-draw price and #3",
);
for (const user of [third, field.at(-1)]) {
  l.user = user;
  const verdict = judge(l, {
    clubs: [third, winner],
    players: [[], []],
    picks: [[first(third).id], [k.id]],
  });
  assert.deepEqual(verdict.problems, []);
  check(!verdict.ok, (user === third ? "User" : "CPU") + " can acquire #1 for #3");
  console.log(user === third ? "User" : "CPU", "#3 for #1", verdict.ok, verdict.problems);
}
assert.equal(l.rng, rng);

console.log("Open valuation checks", failures);
if (process.argv.includes("--verify")) assert.deepEqual(failures, []);
