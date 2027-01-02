import assert from "node:assert/strict";
import { games } from "./close238/play.mjs";
import { careerRoute } from "./sprintCareer238.mjs";
import { MatchController } from "../src/renderer/sim/match/controller.mts";
import { restore } from "../trials/sprint238/transportCodec238.mjs";
import { playback } from "../trials/sprint238/transport238.mts";
import { digest } from "../src/renderer/sim/engine/digest.mts";
const before = process.argv.includes("--before");
for (const [seed, first, second, a, b] of [
  [20405, 6, 11, { type: "empty-net", pulled: true }, { type: "empty-net", pulled: false }],
  [
    20406,
    4,
    69,
    { type: "next-unit", request: { unit: "forwards", index: 1 } },
    { type: "timeout" },
  ],
]) {
  const { l, setup } = games(seed, 1).next().value;
  const { runner, save } = careerRoute(() => l, "profile");
  if (!before) {
    const prefix = [{ at: 2, side: "home", command: a }];
    const session = await runner.open(setup, prefix);
    prefix.length = 0;
    await session.advance(2);
    await assert.rejects(session.send("home", b), /history/);
    await session.advance(2.1);
    assert.equal((await session.send("home", b)).status, "accepted");
    session.close();
  }
  const c = await MatchController.open(runner, setup, { speed: 1, autoReplay: false });
  async function to(seconds) {
    c.play(true);
    for (let i = 0; i < 4000; i++) {
      c.tick(0.1);
      if (c.front.clock <= 1200 - seconds && c.front.clock > 0) {
        c.play(false);
        return;
      }
      if (i % 10 === 0) await new Promise((r) => setTimeout(r, 1));
    }
    throw Error("clock " + JSON.stringify(c.front));
  }
  await to(first);
  const r = await c.send("home", a);
  assert.equal(r.status, "accepted");
  await to(second);
  console.log(seed, c.front, c.log, c.ahead);
  if (before) {
    await assert.rejects(c.send("home", b), /Read-only scripted session/);
    c.close();
    continue;
  }
  assert.equal((await c.send("home", b)).status, "accepted");
  assert.equal((await c.send("home", { type: "goalie", playerId: "missing" })).status, "rejected");
  const extra = { type: "tactics", tactics: { entry: "Dump and chase" } };
  assert.equal((await c.send("home", extra)).status, "accepted");
  assert.deepEqual(
    c.log.map((v) => v.command),
    [a, b, extra],
  );
  assert.equal(c.log[1].at, c.log[2].at);
  await c.advanceTo("end");
  const file = await restore(
    JSON.parse(JSON.stringify(await save(l, l.schedule[0], setup, c.report))),
  );
  assert.deepEqual(file.log, c.log);
  const v = await playback(file);
  const s = await v.engine.open(v.setup, v.log);
  await assert.rejects(s.send("home", a), /Read-only recording/);
  await s.advance(Infinity);
  assert.equal(digest(s.report()), digest(c.report));
  s.close();
  c.close();
  console.log("verified", file.digest);
}
