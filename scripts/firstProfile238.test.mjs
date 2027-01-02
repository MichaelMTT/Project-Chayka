import assert from "node:assert/strict";
import test from "node:test";
import { firstPartyView, profile, reviewedProfile } from "./firstProfile238.mjs";
import { estimateRate } from "./firstRates238.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { catalogue } from "./skillCatalogue.mjs";
const l = createLeague({ ...defaultConfig(), seed: 2388371 });
const pick = () =>
  Object.values(l.players).find(
    (p) => p.position === "C" && p.status === "club" && p.clubId !== l.user && p.contract,
  );
test("stable fictional maturation and assignment, no extrapolation from ambiguous identity", () => {
  const p = pick();
  p.birth = "2008-01-01";
  const a = profile(l, p);
  const other = JSON.parse(JSON.stringify(l));
  other.players[p.id].status = "minors";
  assert.deepEqual(profile(other, other.players[p.id]), a);
  other.date = "2035-02-02";
  const later = profile(other, other.players[p.id]);
  assert.equal(later.style, a.style);
  assert.ok(later.skills["skater.speed"].value > a.skills["skater.speed"].value);
  assert.equal(profile({ ...l, source: { kind: "import" } }, p), null);
  other.players[p.id].real = true;
  assert.equal(profile(other, other.players[p.id]), null);
});
test("club review unlocks only an observed draw range, expires and cannot cross clubs", () => {
  const z = structuredClone(l),
    p = z.players[pick().id];
  z.stats[p.id] = { season: z.season, gp: 20, toi: 20000, fow: 90, fol: 90 };
  const sample = { club: z.user, date: z.date, season: z.season, games: 20, draws: [90, 180] };
  const key = "pro:public:" + z.user;
  z.scouting.proSamples = { [p.id]: sample };
  z.scouting.views = { [p.id]: { [key]: [z.date, z.date, 0, 0, 0, 1, 75, 20] } };
  const v = reviewedProfile(z, p.id);
  assert.deepEqual(
    v.evidence.filter((x) => x.range).map((x) => x.skill),
    ["skater.faceoffs"],
  );
  assert.equal(v.nhlEstimate, null);
  const copy = JSON.parse(JSON.stringify(z));
  copy.players[p.id].ratings = {};
  copy.players[p.id].potential = 99;
  assert.deepEqual(reviewedProfile(copy, p.id), v);
  for (const override of [{ user: "other" }, { date: "2032-05-12" }])
    assert.ok(reviewedProfile({ ...copy, ...override }, p.id).evidence.every((x) => !x.range));
});
test("four categories and league context depend on disclosed assessments alone", () => {
  const view = { viewer: "team", position: "C", player: "one", asOf: "2027-01-03", league: "A" };
  const peers = Array.from({ length: 10 }, (_, i) => ({ ...view, player: String(i) }));
  const rows = [view, ...peers].flatMap((p) =>
    catalogue.entries
      .filter((r) => r.scope === "skater")
      .map((r) => ({
        viewer: view.viewer,
        player: p.player,
        position: "C",
        kind: "scout-range",
        visible: true,
        version: catalogue.version,
        skill: r.id,
        date: view.asOf,
        low: p === view ? 75 : 51,
        high: p === view ? 85 : 70,
      })),
  );
  const v = firstPartyView(view, rows, peers);
  assert.deepEqual(v.nhlEstimate, { low: 75, high: 85 });
  assert.equal(v.leaguePercentile.low, 100);
  const junior = firstPartyView({ ...view, league: "SHL", age: 22 }, rows);
  assert.deepEqual(junior.nhlEstimate, v.nhlEstimate);
  assert.ok(junior.leagueEstimate.low > v.nhlEstimate.low);
  assert.equal(firstPartyView({ ...view, league: "SHL" }, rows).leagueEstimate, null);
  assert.equal(firstPartyView({ ...view, league: "B" }, rows, peers).leaguePercentile, null);
  assert.equal(firstPartyView({ ...view, viewer: "other" }, rows, peers).nhlEstimate, null);
  assert.equal(
    firstPartyView(
      view,
      rows.filter((r) => r.skill !== "skater.passing"),
      peers,
    ).nhlEstimate,
    null,
  );
});
test("rates need credible denominators, consistent years and no numeric skill", () => {
  const row = {
    source: "MoneyPuck.com",
    year: 2024,
    key: "skater.shotVolume",
    n: 80,
    d: 36000,
    group: "F",
  };
  const ref = { key: row.key, group: "F", year: 2024, rate: 6 };
  const e = estimateRate(row, ref, 2);
  assert.equal(e.grade, null);
  assert.equal(e.observed, 8);
  assert.ok(e.predicted > 6 && e.predicted < 8);
  for (const change of [
    { d: 17999 },
    { n: null },
    { source: "prior" },
    { year: 2025 },
    { key: "skater.speed" },
    { group: "G" },
  ])
    assert.equal(estimateRate({ ...row, ...change }, ref, 2), null);
});
