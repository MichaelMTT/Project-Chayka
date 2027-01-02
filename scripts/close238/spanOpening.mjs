import assert from "node:assert/strict";
import { games } from "./play.mjs";
import {
  route,
  prepare,
  seal,
  reader,
  playback,
  binding,
} from "../../trials/sprint238/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { digest } from "../../src/renderer/sim/engine/digest.mts";
const seed = 9287001;
const { l, setup } = games(seed, 1).next().value;
const input = prepare(setup, synthetic(setup, { seed, arm: "neutral" }));
const live = await route.open(input, []);
const first = await live.advance(0);
const lines = structuredClone(setup.teams[1].lines);
const [one, two] = lines.forwards;
[one[0], two[0]] = [two[0], one[0]];
const log = [];
for (const command of [
  { type: "lines", lines },
  { type: "tactics", tactics: {} },
]) {
  const { status, at, side } = await live.send("away", command);
  assert.equal(status, "accepted");
  assert.equal(at, 0);
  log.push({ at, side, command });
}
await live.advance(60);
const later = await live.send("home", { type: "timeout" });
assert.equal(later.status, "accepted");
log.push({ at: later.at, side: later.side, command: later.command });
await live.advance(Infinity);
const report = live.report();
live.close();
const file = JSON.parse(JSON.stringify(await seal(l, l.schedule[0], input, log, report)));
const scripted = await route.result(input, log);
assert.notEqual(digest(scripted), file.digest);
const ordinary = await seal(l, l.schedule[0], input, log, scripted);
assert.equal(await reader(ordinary), route);
const view = await playback(file);
assert.ok(!("lab" in view.setup));
const session = await view.engine.open(view.setup, view.log);
assert.deepEqual((await session.advance(0)).frames, first.frames);
await session.advance(Infinity);
assert.equal(digest(session.report()), file.digest);
await assert.rejects(session.send("home", { type: "timeout" }));
session.close();
const { binding: stamp, ...wrong } = file;
wrong.digest = "1:0000000000000000";
await assert.rejects(reader({ ...wrong, binding: await binding(wrong) }));
console.log(route.info.version, file.digest, digest(scripted), log.length);
