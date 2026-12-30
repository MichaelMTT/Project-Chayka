const test = require("node:test");
const assert = require("node:assert/strict");
async function fixture(seed = 149) {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      "core create scouting draftRoom scoutViews mocks storage"
        .split(" ")
        .map((key) => import("../../src/renderer/sim/franchise/" + key + ".mts")),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
  const pool = x.prospects(l),
    other = l.clubs.find((c) => c.id !== l.user);
  return { x, l, pool, other };
}
test("media projections are independent of scouts, private reports and staff shortlists", async () => {
  const { x, l, pool } = await fixture(156);
  const rank = (quality) => {
    for (const s of x.scoutsOf(l)) s.rating = quality;
    return x.mockRound(l, "Media", "Midseason");
  };
  const weak = rank(40);
  l.scouting.list = [pool.at(-1).id];
  assert.deepEqual(rank(90), weak);
  for (const p of pool) x.watch(l, p, "test", 90, 90);
  assert.deepEqual(rank(60), weak);
  for (const p of Object.values(l.players))
    if (p.status !== "pool")
      Object.defineProperty(p, "potential", {
        get() {
          throw Error("private roster projection");
        },
      });
  assert.deepEqual(rank(55), weak);
});
test("club priority breaks close calls for C, D or G according to confidence and direction", async () => {
  const { x, l } = await fixture();
  const club = x.clubOf(l, l.user);
  for (const spot of ["C", "D", "G"]) {
    const need = { spot, level: "Thin", now: 1, place: 8, clubs: 8, why: [] };
    const gain = (plan, confidence, covered = []) => {
      club.plan = plan;
      return x.draftPriorities(l, l.user, [need], covered)(spot, confidence);
    };
    assert.ok(gain("Rebuilding", "High") > gain("Contending", "High"));
    assert.ok(gain("Rebuilding", "High") > gain("Rebuilding", "Low"));
    assert.ok(gain("Rebuilding", "High") <= 1.5);
    assert.equal(gain("Rebuilding", "High", [spot]), 0);
    need.now = 8;
    need.level = "Deep";
    need.place = 1;
    assert.ok(gain("Contending", "High") > gain("Rebuilding", "High"));
  }
});
test("staff board, traded pick and auto choice use the owner, preserve the list and defer to a manual pick", async () => {
  const { x, l, pool, other } = await fixture();
  l.draft = {
    order: [other.id, ...l.clubs.filter((c) => c.id !== other.id).map((c) => c.id)],
    made: [],
  };
  const pick = l.picks.find(
    (k) => k.original === other.id && k.year === l.season + 1 && k.round === 1,
  );
  pick.owner = l.user;
  const defender = pool.find((p) => x.group(p.position) === "D"),
    wing = pool.find((p) => x.group(p.position) === "W");
  for (const p of Object.values(l.players))
    if (p.clubId === l.user && x.group(p.position) === "D") p.clubId = other.id;
  l.scouting.views = {};
  for (const p of pool) {
    const [now, peak] = p === defender ? [75, 93] : p === wing ? [76, 93] : [48, 54];
    l.scouting.views[p.id] = { s: [l.date, l.date, now, peak, 0, 3, 90, 100] };
    l.scouting.knowledge[p.id] = 100;
  }
  const show = () => x.mockRound(l, "Staff", "Draft")[0];
  const rng = l.rng;
  assert.equal(x.clubBoard(l)[0].id, defender.id);
  assert.deepEqual(show(), [other.id, l.user, defender.id, 1]);
  assert.equal(x.runDraft(l, true).draft.made[0].playerId, defender.id);
  assert.equal(x.draftPlayer(l, wing.id).draft.made[0].playerId, wing.id);
  assert.equal(x.runDraft(l).draft.made.length, 0);
  l.scouting.list = [wing.id];
  assert.equal(show()[2], wing.id);
  assert.equal(x.runDraft(l, true).draft.made[0].playerId, wing.id);
  l.scouting.list = [];
  l.scouting.views[wing.id].s[2] = 90;
  assert.equal(x.clubBoard(l)[0].id, wing.id);
  assert.equal(show()[2], wing.id);
  assert.equal(l.rng, rng);
  assert.deepEqual(l.draft.made, []);
});
function acquired(l, owner) {
  l.draft = {
    order: [l.user, ...l.clubs.filter((c) => c.id !== l.user).map((c) => c.id)],
    made: [],
  };
  l.picks.find((k) => k.original === l.user && k.year === l.season + 1 && k.round === 1).owner =
    owner;
}
test("same near-tied class, a missing centre, defender or goalie changes the acquiring club's actual pick", async () => {
  const { x, l, other } = await fixture();
  acquired(l, other.id);
  other.plan = "Contending";
  const choices = { C: "p434", D: "p422", G: "p410" };
  // Real generated CPU grades after the existing goalie discount are all within 0.06.
  // Give our own observers three equally strong grades, without telling them CPU grades.
  l.scouting.views = {};
  for (const p of x.prospects(l)) {
    if (!Object.values(choices).includes(p.id)) {
      p.status = "free";
      continue;
    }
    const offset = p.position === "G" ? 3 : 0;
    l.scouting.views[p.id] = { s: [l.date, l.date, 72 + offset, 84 + offset, 0, 3, 90, 100] };
    l.scouting.knowledge[p.id] = 100;
  }
  for (const [spot, id] of Object.entries(choices)) {
    const n = structuredClone(l);
    for (const p of Object.values(n.players))
      if (p.clubId === other.id && x.group(p.position) === spot) p.clubId = n.user;
    const snapshot = JSON.stringify(n);
    assert.deepEqual(x.mockRound(n, "Staff", "Draft")[0], [l.user, other.id, id, 1]);
    const picked = x.nextPick(n),
      first = picked.draft.made[0];
    assert.equal(first.clubId, other.id);
    assert.equal(first.playerId, id);
    assert.equal(picked.rng, n.rng);
    assert.equal(JSON.stringify(n), snapshot);
    assert.equal(x.nextPick(x.checkLeague(JSON.parse(snapshot))).draft.made[0].playerId, id);
    n.scouting.list = [id];
    for (const v of Object.values(n.scouting.views)) v.s[3] = 40;
    assert.equal(x.nextPick(n).draft.made[0].playerId, id);
  }
});
test("the same CPU roster needs a future defender, direction only tips a close grade", async () => {
  const { x, l, other } = await fixture();
  acquired(l, other.id);
  for (const p of x.prospects(l)) if (!["p412", "p401"].includes(p.id)) p.status = "free";
  const hole = x
    .needs(l, "Media")
    .get(other.id)
    .find((n) => n.spot === "D");
  assert.equal(hole.level, "Thin");
  assert.equal(hole.now, 5);
  const choice = (plan) => {
    other.plan = plan;
    return x.nextPick(l).draft.made[0].playerId;
  };
  assert.equal(choice("Contending"), "p401");
  assert.equal(choice("Rebuilding"), "p412");
});
