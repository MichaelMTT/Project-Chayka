import assert from "node:assert/strict";
import { isDeepStrictEqual as equal } from "node:util";
import { route, prepare, seal, reader } from "../trials/sprint238/transport238.mts";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { games } from "./close238/play.mjs";
import { catalogue } from "./skillCatalogue.mjs";
import { synthetic, takeReads, keys, benchOnly } from "./sprintSkills238.mts";
assert.equal(engine().info.version, "0.35.0");
assert.equal(engineFor(route.info), undefined);
const draw = process.argv.includes("--draw204");
const span = process.argv.includes("--span");
const cue6 = process.argv.includes("--cue6");
assert.equal(
  route.info.version,
  draw
    ? "0.36.0-lab.draw204-9c1b65ecd851b8d9"
    : span
      ? "0.36.0-lab.span8-533291db50f32d0c"
      : cue6
        ? "0.36.0-lab.cue6-3caf5c5c0802b265"
        : "0.36.0-lab.joint5-ba1cdc12d142a624",
);
assert.deepEqual([...keys].sort(), catalogue.entries.map((x) => x.id).sort());
const rows = {};
let same = 0;
const base = draw ? 9353001 : span ? 9285001 : cue6 ? 9144001 : 9134001;
for (let seed = base; seed < base + 3; seed++) {
  const { l, setup } = games(seed, 1).next().value;
  const input = (arm, key, direction) =>
    prepare(setup, synthetic(setup, { seed, arm, key, direction }));
  const baseline = input("neutral");
  const ref = await route.result(baseline, []);
  assert.deepEqual(ref, await route.result(input("unknown"), []));
  if (equal({ ...ref, engine: null }, { ...(await engine().result(setup, [])), engine: null }))
    same++;
  const file = await seal(l, l.schedule[0], baseline, [], ref);
  assert.equal(await reader(JSON.parse(JSON.stringify(file))), route);
  takeReads();
  for (const k of keys) {
    const row = (rows[k] ??= { reads: 0, changed: 0 });
    for (const sign of [-1, 1]) {
      const r = await route.result(input("single", k, sign), []);
      const calls = takeReads();
      assert.ok(Object.entries(calls).every(([id, c]) => id === k || !c.changed));
      row.reads += calls[k]?.changed ?? 0;
      row.changed += Number(!equal(ref, r));
      if (benchOnly.has(k)) assert.deepEqual(r, ref);
    }
  }
}
console.log(JSON.stringify({ same, rows, offIce: [...benchOnly] }));
