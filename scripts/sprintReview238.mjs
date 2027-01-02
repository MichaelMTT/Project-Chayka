import assert from "node:assert/strict";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { sprintEvidence } from "./sprintEvidence238.mts";
import { careerRoute } from "./sprintCareer238.mjs";
import { reader, route, playback } from "../trials/sprint238/transport238.mts";
import { restore } from "../trials/sprint238/transportCodec238.mjs";

const l = createLeague({ ...defaultConfig(), seed: 2388127, clubs: 8, playoffClubs: 4, games: 28 });
const g = l.schedule.find((g) => [g.home, g.away].includes(l.user));
assert.ok(g);
const raw = setupFor(l, g);
const other = raw.teams.find((t) => t.clubId !== l.user).players[0].id;
l.players[other].real = true;
const { runner, save } = careerRoute(() => l, "cohort");
const report = await runner.result(raw);
const file = await restore(JSON.parse(JSON.stringify(await save(l, g, raw, report))));
assert.equal(await reader(file), route);
assert.equal((await playback(file)).setup.lab, undefined);
assert.ok(
  Object.values(file.setup.lab.vector.players.find((p) => p.player === other).skills).every(
    (x) => x.kind === "unknown",
  ),
);
assert.equal(sprintEvidence(l, other), null);
const game = { setup: raw, report, date: g.date };
l.date = g.date;
const views = raw.teams
  .find((t) => t.clubId === l.user)
  .players.map((p) => sprintEvidence(l, p.id, [], [game]))
  .filter(Boolean);
const scope = new Set();
for (const v of views) {
  assert.equal(Object.keys(v.scouting.categories).length, 4);
  assert.ok(v.scouting.roles.every((r) => r.fit === null));
  assert.ok(v.scouting.evidence.every((r) => r.label === "Unknown"));
  if (v.benchmark.games) scope.add(v.benchmark.key);
}
assert.equal(scope.size, 2);
console.log({
  views: views.length,
  primary: views.reduce((n, v) => n + (v.benchmark.primary ?? 0), 0),
  goalies: views.filter((v) => v.benchmark.shots).map((v) => v.benchmark),
});
l.source.kind = "import";
const neutral = await runner.result(raw);
const migrated = await restore(await save(l, g, raw, neutral));
assert.ok(
  migrated.setup.lab.vector.players.every((p) =>
    Object.values(p.skills).every((x) => x.kind === "unknown"),
  ),
);
