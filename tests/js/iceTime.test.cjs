// M19: what a club asks for, what the bench gives and what the page keeps.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    await import("../../src/renderer/engine/minutes.mts"),
    await import("../../src/renderer/sim/engine/registry.mts"),
    await import("../../src/renderer/sim/franchise/core.mts"),
    await import("../../src/renderer/sim/franchise/create.mts"),
    await import("../../src/renderer/sim/franchise/iceTime.mts"),
    await import("../../scripts/simlab.mjs"),
  );
const more = { evenStrength: "More", powerPlay: "More", penaltyKill: "More" };
const less = { evenStrength: "Less", powerPlay: "Less", penaltyKill: "Less" };
const sum = (list) => list.reduce((a, b) => a + b, 0);

test("without ice time settings a game plays as on 0.14.0", async () => {
  const x = await load();
  const old = x.engineFor({ id: "blue-line-live", version: "0.14.0" });
  const now = x.engineFor({ id: "blue-line-live", version: "0.15.0" });
  for (const n of [5, 300]) {
    const s = x.labGame("league", n);
    const [a, b] = [await old.result(s), await now.result(s)];
    assert.deepEqual([b.events, b.final], [a.events, a.final]);
  }
});
test("minutes one player gets come from the others, and the total stays", async () => {
  const x = await load();
  const { lines } = x.labGame("league", 5).teams[0];
  const star = lines.forwards[0][1],
    grinder = lines.forwards[3][0];
  const plain = x.iceShares(lines, undefined, {}),
    asked = x.iceShares(lines, undefined, { [star]: more, [grinder]: less });
  for (const s of ["even", "powerPlay", "penaltyKill"])
    assert.ok(
      Math.abs(
        sum([...plain.values()].map((v) => v[s])) - sum([...asked.values()].map((v) => v[s])),
      ) < 1e-6,
      s,
    );
  assert.ok(x.minutesOf(asked.get(star)) > x.minutesOf(plain.get(star)) + 2);
  assert.ok(x.minutesOf(asked.get(grinder)) < x.minutesOf(plain.get(grinder)) - 1);
});
test("the bench keeps to the shares and to a player's orders", async () => {
  const x = await load();
  const s = x.labGame("league", 42),
    club = s.teams[0];
  s.rules.injuries = false;
  const star = club.lines.forwards[0][1];
  club.iceTime = { forwards: [34, 28, 22, 16], defence: [40, 34, 26], powerPlay: 70 };
  club.instructions = { [star]: more };
  const goal = x.iceShares(club.lines, club.iceTime, club.instructions),
    toi = new Map([...goal.keys()].map((id) => [id, 0]));
  // Final energy depends on the last shift and intermission recovery before OT.
  // Include the original twelve pairs and check the requested ice time directly too.
  const games = 48;
  let plainSeconds = 0;
  let late = 0,
    usual = 0;
  for (let g = 0; g < games; g++) {
    const plain = structuredClone(s);
    delete plain.teams[0].iceTime;
    plain.teams[0].instructions = {};
    for (const [setup, add] of [
      [s, (v) => (late += v)],
      [plain, (v) => (usual += v)],
    ]) {
      const r = await x.engine().result({ ...setup, seed: 50 + g });
      add(r.final.energy[star]);
      if (setup === plain) plainSeconds += r.final.players[star].toi;
      if (setup === s)
        for (const id of toi.keys()) toi.set(id, toi.get(id) + r.final.players[id].toi);
    }
  }
  const gaps = [...goal].map(([id, v]) => Math.abs(toi.get(id) / games / 60 - x.minutesOf(v)));
  assert.ok(sum(gaps) / gaps.length < 1, `average gap ${sum(gaps) / gaps.length}`);
  assert.ok(toi.get(star) > plainSeconds);
  assert.ok(late < usual, `${late} and ${usual}`);
});
test("one line's new share leaves 100 percent, within the limits", async () => {
  const x = await load();
  for (const to of [0, 12, 25, 31, 38, 90]) {
    const next = x.withShare([29.5, 27, 24, 19.5], 0, to, x.iceLimits.forwards);
    assert.ok(Math.abs(sum(next) - 100) < 0.3, next.join(" "));
    for (const v of next) assert.ok(v >= 12 && v <= 38, next.join(" "));
  }
  for (const to of [0, 40, 90])
    for (const v of x.withShare([37, 33.5, 29.5], 2, to, x.iceLimits.defence))
      assert.ok(v >= 20 && v <= 40);
});
test("the last ten games are kept for the user's skaters only", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });
  const club = x.clubOf(l, l.user),
    own = club.lines.forwards[0][0],
    other = l.clubs.find((c) => c.id !== l.user).lines.forwards[0][0];
  for (let g = 1; g <= 13; g++) x.rememberIce(l, { [own]: { toi: g * 60 }, [other]: { toi: 900 } });
  assert.equal(club.recentIce[own].length, 10);
  assert.equal(club.recentIce[other], undefined);
  const row = x.iceRows(l, club, club.lines).find((r) => r.p.id === own);
  assert.equal(row.actual, 8.5);
  assert.equal(
    x.iceProblem({ forwards: [25, 25, 25, 25], defence: [34, 33, 33], powerPlay: 60 }),
    null,
  );
  assert.ok(x.iceProblem({ forwards: [25, 25], defence: [34, 33, 33], powerPlay: 60 }));
});
