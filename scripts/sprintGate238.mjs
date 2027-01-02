import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { synthetic, takeReads, keys } from "./sprintSkills238.mts";
import { catalogue } from "./skillCatalogue.mjs";
import { route, prepare, seal, reader } from "../trials/sprint238/transport238.mts";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { digest, setupOf } from "./realism-moments-169.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
const stock = engine();
assert.equal(stock.info.version, "0.35.0");
assert.equal(engineFor(route.info), undefined);
assert.deepEqual([...keys].sort(), catalogue.entries.map((x) => x.id).sort());
const totals = (r) =>
  ["goals", "shots", "entries", "hits", "pim", "attempts"].map((k) =>
    k === "goals"
      ? r.score[0] + r.score[1] - Number(r.finish === "SO")
      : r.final.teams.reduce((a, t) => a + t[k], 0),
  );
const seed = route.info.version.includes("combined")
  ? 8583201
  : process.argv.includes("--fresh")
    ? 23899231
    : 23899001;
let count = 0;
for (const name of ["moments", "situations"]) {
  const items = JSON.parse(readFileSync("tests/fixtures/realism/169-" + name + ".json")).moments;
  for (const m of items) {
    const s = name === "moments" ? setupOf(m.scenario, m.seed) : startOf(m);
    const log = (m.commands ?? []).map(({ at, side, command }) => ({ at, side, command }));
    const input = prepare(s, synthetic(s, { seed, arm: count % 2 ? "neutral" : "unknown" }));
    const session = await route.open(input, log);
    const a = await session.advance(17.3),
      b = await session.advance(Infinity);
    const r = session.report();
    session.close();
    assert.equal(
      digest({
        frames: a.frames.concat(b.frames),
        events: a.events.concat(b.events),
        score: r.score,
      }),
      m.digest,
    );
    assert.deepEqual(await route.result(input, log), {
      ...r,
      events: r.events.filter((e) => e.type !== "pass"),
    });
    count++;
  }
}
console.log({ count, version: route.info.version });
assert.equal(count, 33);
if (!process.argv.includes("--fingerprints-only")) {
  takeReads();
  const rows = [],
    setups = [];
  for (let i = 0; i < 8; i++) {
    const l = createLeague({ ...defaultConfig(), seed: seed + i });
    for (let j = 0; j < 6; j++) {
      const g = l.schedule[(i * 17 + j * 11) % l.schedule.length];
      const s = setupFor(l, g);
      s.seed = seed + 100 + i * 6 + j;
      s.rules.playoff = j === 5;
      if (j === 0) setups.push(s);
      const read = prepare(s, synthetic(s, { seed, arm: "cohort" }));
      const a = await stock.result(s, []),
        b = await route.result(read, []);
      if (j === 0) {
        const file = await seal(l, g, read, [], b);
        assert.equal(await reader(JSON.parse(JSON.stringify(file))), route);
      }
      rows.push({ league: i, stock: totals(a), lab: totals(b) });
    }
  }
  const calls = takeReads();
  console.log(JSON.stringify({ calls, rows }));
  const hash = (r) =>
    createHash("sha256")
      .update(JSON.stringify({ ...r, engine: null }))
      .digest("hex");
  const variants = {};
  for (const s of setups.slice(0, 3)) {
    const ref = hash(await stock.result(s));
    for (const key of Object.keys(calls)) {
      const out = (variants[key] ??= { reads: 0, games: 0 });
      for (const direction of [-1, 1]) {
        const r = await route.result(
          prepare(s, synthetic(s, { seed, key, direction, arm: "single" })),
        );
        const changed = Object.entries(takeReads()).filter(([, row]) => row.changed);
        assert.ok(changed.every(([id]) => id === key));
        out.reads += changed[0]?.[1].changed ?? 0;
        out.games += Number(ref !== hash(r));
      }
    }
  }
  console.log(JSON.stringify({ variants }));
}
