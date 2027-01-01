import { classifyReturns } from "./shiftBoundary238.mjs";
import { appendFileSync } from "node:fs";
import { game, setup } from "./deviationPanel238.mjs";
import * as lab from "./vectorLab238.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Revisit the same holdout under an observer. Require its original game hashes.
const expected = readFileSync(process.argv[2], "utf8")
  .trim()
  .split(/\r?\n/)
  .map((r) => JSON.parse(r));
await lab.engine();
const proto = lab.LiveMatch.prototype;
const totals = (v) => v.reduce((a, b) => a + b, 0);
const focus = new Map([
  [0, "stock"],
  [2, "speed-"],
  [3, "acceleration-"],
  [14, "agility-"],
  [22, "acceleration-"],
]);
for (let l = 0; l < 6; l++) {
  const league = createLeague({ ...defaultConfig(), seed: 631 + l });
  for (let j = 0; j < 4; j++) {
    const i = 4 * l + j,
      s = setup(league, i);
    for (const arm of [
      "stock",
      "speed-",
      "speed+",
      "acceleration-",
      "acceleration+",
      "agility-",
      "agility+",
    ]) {
      if (process.argv.includes("--returns") && arm !== focus.get(i)) continue;
      const row = {
        i,
        arm,
        carrier: 0,
        after: 0,
        loose: 0,
        challenges: 0,
        finishes: 0,
        changes: [],
      };
      let source = "loose";
      for (const [method, channel] of [
        ["challenge", "carrier"],
        ["finishCheck", "after"],
      ]) {
        const original = proto[method];
        proto[method] = function (...args) {
          source = channel;
          if (channel === "carrier") row.challenges++;
          else if (
            this.release &&
            this.tick - this.release.at <= 9 &&
            this.release.by.on &&
            this.release.by.down <= this.tick
          )
            row.finishes++;
          try {
            return original.apply(this, args);
          } finally {
            source = "loose";
          }
        };
      }
      const hit = proto.hit;
      proto.hit = function (...args) {
        row[source]++;
        return hit.apply(this, args);
      };
      const { hash, r } = await game(s, arm, (g) => {
        const decisions = Object.values(g.looks);
        row.looks = totals(decisions.map((x) => x.looks));
        row.chosen = totals(decisions.map((x) => x.chosen));
        row.immediate = totals(decisions.map((x) => x.immediate));
        row.attempts = g.rows.length;
        row.shots = g.rows.filter((x) => ["saved", "goal"].includes(x.outcome)).length;
        row.minutes = g.exposure.ticks / 600;
        for (const z of g.shifts)
          for (const id of z.attempts) {
            const a = g.rows.find((x) => x.id === id).release;
            const added = classifyReturns(z, a);
            if (!added.length) continue;
            row.changes.push({
              tick: a.tick,
              period: a.period,
              clock: a.clock,
              counts: z.counts,
              returned: z.returnCounts,
              release: a.counts,
              added,
              boxed: z.penalties,
              shooter: a.shooter,
            });
          }
      });
      for (const k of ["challenge", "finishCheck", "hit"]) delete proto[k];
      assert.equal(hash, expected.find((x) => x.i === i && x.arm === arm).hash);
      assert.equal(row.changes.length, r.changes);
      assert.equal(row.shots, r.shots);
      assert.equal(row.carrier + row.after + row.loose, r.hits);
      if (process.argv[3] && process.argv[3] !== "--returns")
        appendFileSync(process.argv[3], JSON.stringify(row) + String.fromCharCode(10));
      else console.log(JSON.stringify(row));
    }
  }
}
