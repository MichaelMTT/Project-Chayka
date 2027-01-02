import assert from "node:assert/strict";
import test from "node:test";
import { linkedSkills, clubView } from "./linkedSkills238.mjs";
import { compile } from "./sprintSkills238.mts";
import { defaultConfig, createLeague } from "../src/renderer/sim/franchise/create.mts";
function fixture(position = "C") {
  const l = createLeague({
    ...defaultConfig(),
    seed: 2388311,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
  });
  const p = Object.values(l.players).find(
    (p) => p.clubId === l.user && p.status === "club" && p.contract && p.position === position,
  );
  p.real = true;
  const row = {
    group: "F",
    source: "MoneyPuck.com",
    year: 2025,
    seconds: 24000,
    identity: p.name + "|" + p.birth,
    percentile: 0.9,
    legacyPercentile: 0.4,
  };
  return { l, p, row };
}
test("legacy skill bands carry provenance, never a second boost", () => {
  const { l, p, row } = fixture();
  const run = (record) => {
    const skills = linkedSkills(l, p, new Map([[p.id, record]]));
    const read = compile(
      { teams: [{ players: [p] }] },
      { version: 3, players: [{ player: p.id, skills }] },
    );
    return Object.keys(skills).filter((k) => read(p.id, k) !== undefined);
  };
  assert.deepEqual(run(row), ["skater.shotVolume"]);
  for (const change of [
    { identity: "other" },
    { year: 2026 },
    { group: "D" },
    { seconds: 17999 },
    { source: "legacy" },
    { legacyPercentile: NaN },
    { percentile: 1.01 },
  ])
    assert.deepEqual(run({ ...row, ...change }), []);
  assert.equal(linkedSkills(l, p)["skater.faceoffs"].kind, "legacy-prior");
  assert.equal(linkedSkills(l, p)["skater.composure"].kind, "unknown");
  p.estimatedBirth = true;
  assert.deepEqual(run(row), []);
  delete p.estimatedBirth;
  l.date = "2027-07-01";
  assert.deepEqual(run(row), []);
});
test("viewer is scoped to the signed club and never reconstructs a vector", () => {
  const { l, p } = fixture();
  const own = clubView(l, p.id);
  assert.equal(own.categories.Intangibles, null);
  assert.ok(own.roles.some((r) => r.fit));
  assert.ok(own.evidence.every((r) => ["Legacy prior", "Unknown"].includes(r.label)));
  l.user = l.clubs.find((c) => c.id !== p.clubId).id;
  const prior = clubView(l, p.id);
  Object.defineProperty(p, "ratings", {
    get() {
      throw Error("opponent ratings");
    },
  });
  assert.deepEqual(clubView(l, p.id), prior);
  assert.ok(prior.roles.every((r) => r.fit === null));
});
test("goalie technical gaps and position boundaries stay explicit", () => {
  const { l, p } = fixture("G");
  const g = linkedSkills(l, p);
  assert.equal(g["goalie.puckHandling"].kind, "unknown");
  assert.equal(g["goalie.glove"].kind, "legacy-prior");
  assert.equal(g["goalie.stopping"].kind, "unknown");
  assert.ok(!("skater.shotVolume" in g));
  const bad = { kind: "volume-model", value: 54, low: 29, high: 79 };
  assert.throws(() =>
    compile(
      { teams: [{ players: [p] }] },
      { version: 3, players: [{ player: p.id, skills: { "goalie.glove": bad } }] },
    ),
  );
});
test("fictional role ranges are reproducible, scoped, and do not become signed evidence", () => {
  const { l, p } = fixture();
  delete p.real;
  const before = JSON.stringify(l),
    v = clubView(l, p.id);
  assert.equal(v.source, "Fictional model");
  assert.equal(v.categories.Intangibles, null);
  assert.ok(v.roles.some((r) => r.fit && r.fit.low < r.fit.high));
  assert.deepEqual(clubView(JSON.parse(before), p.id), v);
  assert.equal(JSON.stringify(l), before);
  p.contract = null;
  p.status = "rights";
  const outside = clubView(l, p.id);
  assert.ok(outside.roles.every((r) => !r.fit));
  assert.ok(outside.evidence.every((r) => !r.range));
});
