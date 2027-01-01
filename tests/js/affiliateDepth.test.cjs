const test = require("node:test");
const assert = require("node:assert/strict");
const load = (file) => require("../../src/renderer/sim/franchise/" + file + ".mts");
const { affiliateSetup, fileAffiliate, isTryout, throughAffiliate, tryouts, viewOf } =
  load("affiliate");
const { createLeague, defaultConfig, makePlayer } = load("create");
const { available, clubOf, roster } = load("core");
const { repairLines, setLines } = load("lines");
const { checkLeague } = load("storage");

function career() {
  const l = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 279,
    injuries: false,
  });
  for (const p of roster(l, l.user, "minors"))
    Object.assign(p, { status: "free", clubId: null, contract: null });
  return l;
}
function add(l, position, count, onlyAhl = false) {
  return Array.from({ length: count }, () => {
    const p = makePlayer(l, position, 63, 23, l.date);
    l.players[p.id] = p;
    return Object.assign(
      p,
      onlyAhl
        ? {
            status: "affiliate",
            ahlDeal: { clubId: l.user, salary: 80000, through: l.season },
          }
        : {
            status: "minors",
            clubId: l.user,
            contract: { salary: l.config.minimum, years: 1, entry: false },
          },
    );
  });
}
const activeTryouts = (l) =>
  roster(viewOf(l), l.user)
    .filter((p) => isTryout(p.id))
    .map(({ id, position }) => [Number(id.slice(id.lastIndexOf("-") + 1)), position]);

test("Affiliate tryouts cover the largest natural gaps within existing group shortages", () => {
  const l = career();
  add(l, "C", 5);
  add(l, "LW", 4);
  add(l, "RW", 1, true);
  add(l, "LD", 4);
  add(l, "RD", 1);
  add(l, "G", 1);
  const [suspended] = add(l, "G", 1, true);
  suspended.suspension = { reason: "Test suspension", games: 1 };
  const saved = structuredClone(l);
  assert.deepEqual(activeTryouts(l), [
    [3, "RW"],
    [6, "RW"],
    [14, "RD"],
    [19, "G"],
  ]);
  assert.deepEqual(activeTryouts(checkLeague(JSON.parse(JSON.stringify(l)))), activeTryouts(l));
  assert.deepEqual(l, saved);
  const v = viewOf(l);
  assert.equal(roster(v, l.user).filter((p) => available(v, p)).length, 20);
  assert.equal(v.players[suspended.id].clubId, l.user);
  assert.equal(available(v, v.players[suspended.id]), false);
});

test("Ties use original camp order and complete groups get no positional extras", () => {
  const l = career();
  add(l, "C", 3);
  add(l, "LW", 1);
  add(l, "LW", 1, true);
  add(l, "RW", 5);
  add(l, "RD", 6);
  add(l, "G", 2);
  assert.deepEqual(activeTryouts(l), [
    [1, "C"],
    [2, "LW"],
  ]);
  add(l, "RW", 2);
  assert.deepEqual(activeTryouts(l), []);
});

test("An old bench repairs around retired tryouts and previous game identities survive reload", async () => {
  const { quickEngine } = await import("../../scripts/quick.mjs");
  let l = career();
  const first = l.affiliate.schedule.find((g) => [g.home, g.away].includes(l.user));
  const prior = affiliateSetup(l, first);
  const oldId = tryouts(l, l.user)[0].id;
  l = throughAffiliate(l, (farm) => setLines(farm, repairLines(farm, clubOf(farm, l.user)).lines));
  const report = await quickEngine.result(prior);
  fileAffiliate(
    l,
    first,
    {
      ...report,
      stars: [oldId, ...report.stars.filter((id) => id !== oldId)].slice(0, 3),
    },
    prior,
  );
  assert.ok(first.result.stars.includes(oldId));
  assert.ok(l.affiliate.benches[l.user].lines.forwards.flat().includes(oldId));
  add(l, "C", 6);
  add(l, "LW", 4);
  add(l, "LD", 3);
  add(l, "RD", 3);
  add(l, "G", 2);
  const restored = checkLeague(JSON.parse(JSON.stringify(l)));
  const next = restored.affiliate.schedule.find(
    (g) => !g.result && [g.home, g.away].includes(l.user),
  );
  const v = viewOf(restored);
  const team = affiliateSetup(restored, next, v).teams.find((t) => t.clubId === l.user);
  assert.deepEqual(activeTryouts(restored), [
    [3, "RW"],
    [6, "RW"],
  ]);
  assert.equal(team.players.length, 20);
  assert.equal(new Set(team.players.map((p) => p.id)).size, 20);
  assert.ok(!team.players.some((p) => p.id === oldId));
  assert.equal(v.players[oldId].status, "free");
  assert.equal(v.players[oldId].name, tryouts(l, l.user)[0].name);
  assert.ok(
    restored.affiliate.schedule.find((g) => g.id === first.id).result.stars.includes(oldId),
  );
  assert.ok(!Object.keys(restored.players).some(isTryout));
  assert.ok(!Object.keys(restored.affiliate.stats).some(isTryout));
});
