import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { artFrom, localTeams, looksFor } from "../src/renderer/sim/franchise/art.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { expiringContracts, roster } from "../src/renderer/sim/franchise/core.mts";
import { payroll } from "../src/renderer/sim/franchise/market.mts";
import { openingExtensions } from "../src/renderer/sim/franchise/openingExtensions2026.mts";

const art = artFrom(
  Object.fromEntries(
    ["clubs", "teams", "nations", "players", "ratings", "coaches"].map((k) => [
      k,
      readFileSync("Chayka Assets/data/" + k + ".csv", "utf8"),
    ]),
  ),
);
const teams = localTeams(art, looksFor(art, 32));
assert.ok(teams?.every((t) => t.current?.length));
const l = createLeague({ ...defaultConfig(), seed: 26 }, undefined, teams);
const players = Object.values(l.players).filter((p) => p.clubId);
const baseline = JSON.parse(
  readFileSync(new URL("../docs/validation/M33-before.json", import.meta.url)),
);
assert.equal(baseline.length, 89);
const restored = new Set();
for (const [club, name, birth, status, hit, old, years] of baseline) {
  const p = players.find(
    (q) =>
      q.name === name &&
      q.birth === birth &&
      q.clubId === l.clubs.find((c) => c.short === club)?.id,
  );
  assert.ok(p, name);
  assert.notEqual(hit, old);
  assert.deepEqual([p.status, p.contract.salary, p.contract.years], [status, hit, years], name);
  restored.add(p.id);
}
assert.equal(restored.size, 89);
assert.equal(players.filter((p) => p.contract.next).length, openingExtensions.length);
const excluded = l.clubs.map((club) => {
  const previous = roster(l, club.id).filter((p) => p.contract?.years === 1).length;
  const expiring = expiringContracts(l, club.id);
  if (club.short === "BOS") assert.deepEqual([previous, expiring], [9, 7]);
  return previous - expiring;
});
assert.equal(excluded.filter(Boolean).length, 22);
assert.equal(
  excluded.reduce((total, count) => total + count, 0),
  33,
);

const rows = l.clubs.map((c) => {
  const own = players.filter((p) => p.clubId === c.id);
  const { used, openingAdjustment, space, floorShortfall } = payroll(l, c.id);
  assert.ok(space >= 0 && !floorShortfall, c.short);
  for (const p of own)
    if (p.contract.openingHit) assert.equal(p.contract.salary, p.contract.openingHit, p.name);
  return {
    club: c.short,
    matched: own.filter((p) => p.contract.openingHit).length,
    estimated: own.filter((p) => !p.contract.openingHit).length,
    restored: own.filter((p) => restored.has(p.id)).length,
    extensions: own.filter((p) => p.contract.next).length,
    openingAdjustment,
    used,
  };
});
assert.equal(rows.length, 32);
console.table(rows);
if (process.argv.includes("--players"))
  for (const p of players)
    console.log(
      JSON.stringify([p.name, p.contract.salary, p.contract.years, p.contract.next?.years ?? 0]),
    );
