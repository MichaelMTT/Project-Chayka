// J32: mock drafts by the media and the user's staff, kept as they were written.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "draftRoom",
        "lines",
        "mocks",
        "scouting",
        "season",
        "storage",
        "upgrade",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 5) => {
  const l = x.createLeague({ ...x.defaultConfig(), seed });
  l.scouting.views = {};
  return l;
};
const scout = (x, l, days) => {
  for (let i = 0; i < days; i++) {
    l.date = x.addDays(l.date, 1);
    x.scoutDay(l);
  }
};
const at = (x, l, stage) => {
  l.date = x.mockDays(l.season)[stage];
  return x.writeMocks(l);
};

test("a mock fills the first round once, with the clubs that own the picks", async () => {
  const x = await load(),
    l = league(x);
  scout(x, l, 40);
  const pick = l.picks.find(
    (k) => k.year === l.season + 1 && k.round === 1 && k.original !== l.user,
  );
  pick.owner = l.user;
  for (const by of x.mockers) {
    const round = x.mockRound(l, by);
    assert.equal(round.length, l.clubs.length);
    assert.equal(new Set(round.map((k) => k[2])).size, round.length);
    assert.ok(round.every((k) => l.players[k[2]].status === "pool"));
    assert.equal(round.find((k) => k[0] === pick.original)[1], l.user);
  }
});

test("mocks know neither true ratings behind the staff's reports nor other clubs' boards", async () => {
  const x = await load(),
    l = league(x);
  scout(x, l, 200);
  // Only prospects somebody watched: about the others the public always talks.
  for (const p of x.prospects(l)) if (!l.scouting.views[p.id]) p.status = "free";
  const staff = JSON.stringify(x.mockRound(l, "Staff")),
    before = JSON.stringify(l);
  x.mockRound(l, "Media");
  assert.equal(JSON.stringify(l), before);
  for (const p of x.prospects(l)) p.potential = 99;
  assert.equal(JSON.stringify(x.mockRound(l, "Staff")), staff);
});

test("the staff give the user the first name on the shortlist, the media do not know it", async () => {
  const x = await load(),
    l = league(x);
  scout(x, l, 60);
  const media = JSON.stringify(x.mockRound(l, "Media"));
  const last = x.prospects(l).sort((a, b) => x.report(l, a).rank - x.report(l, b).rank)[0];
  l.scouting.list = [last.id];
  const mine = x.mockRound(l, "Staff").find((k) => k[1] === l.user);
  assert.equal(mine[2], last.id);
  assert.equal(JSON.stringify(x.mockRound(l, "Media")), media);
});

test("versions are written on their day, once, and never change", async () => {
  const x = await load(),
    l = league(x);
  assert.equal(x.writeMocks(l), false);
  scout(x, l, 60);
  const rng = l.rng;
  assert.equal(at(x, l, "Midseason"), true);
  assert.equal(at(x, l, "Midseason"), false);
  assert.equal(l.rng, rng);
  const first = JSON.stringify(l.scouting.mocks);
  scout(x, l, 60);
  for (const k of l.picks) if (k.round === 1) k.owner = l.user;
  assert.equal(at(x, l, "Deadline"), true);
  assert.equal(JSON.stringify(l.scouting.mocks.slice(0, 2)), first);
  assert.deepEqual(
    l.scouting.mocks.map((m) => m.by + m.stage),
    ["MediaMidseason", "StaffMidseason", "MediaDeadline", "StaffDeadline"],
  );
  // The new owner counts in the new version only.
  assert.ok(l.scouting.mocks[2].picks.every((k) => k[1] === l.user));
});

test("a club without any report gets a mock from the media only", async () => {
  const x = await load(),
    l = league(x);
  l.scouting.knowledge = {};
  at(x, l, "Midseason");
  assert.deepEqual(
    l.scouting.mocks.map((m) => m.by),
    ["Media"],
  );
});

test("the last version is written before the first pick, and is compared with the draft", async () => {
  const x = await load();
  let l = league(x);
  scout(x, l, 200);
  l.phase = "Draft";
  l.date = x.mockDays(l.season).Draft;
  x.openDraft(l);
  assert.equal(x.writeMocks(l), true);
  const [m] = l.scouting.mocks;
  assert.deepEqual(
    m.picks.map((k) => k[0]),
    l.draft.order,
  );
  assert.equal(x.outcome(l, m), null);
  const kept = JSON.stringify(l.scouting.mocks);
  l = x.runDraft(l, true);
  assert.equal(JSON.stringify(l.scouting.mocks), kept);
  const o = x.outcome(l, l.scouting.mocks[0]);
  const round = l.draft.made.slice(0, l.clubs.length);
  assert.equal(o.first, m.picks.filter((k) => round.some((r) => r.playerId === k[2])).length);
  assert.equal(
    o.club,
    m.picks.filter((k) => round.some((r) => r.playerId === k[2] && r.clubId === k[1])).length,
  );
  // Nobody writes one after the first pick.
  delete l.scouting.mocks;
  assert.equal(x.writeMocks(l), false);
});

test("careers without mocks open, sound mocks open and damaged ones are refused", async () => {
  const x = await load(),
    l = league(x);
  assert.equal(l.scouting.mocks, undefined);
  x.checkLeague(structuredClone(l));
  scout(x, l, 60);
  at(x, l, "Midseason");
  x.checkLeague(structuredClone(l));
  assert.deepEqual(x.upgrade(structuredClone(l)), l);
  const damage = [
    (m) => (m[0].by = "Fans"),
    (m) => (m[0].stage = "Summer"),
    (m) => (m[0].date = "2090-01-01"),
    (m) => m.push(m[0]),
    (m) => (m[0].picks[0][1] = "nobody"),
    (m) => (m[0].picks[0][3] = 2),
    (m) => (m[0].picks[1][2] = m[0].picks[0][2]),
    (m) => (m[0].picks = null),
    (m) => (m[0] = null),
  ];
  for (const change of damage) {
    const n = structuredClone(l);
    change(n.scouting.mocks);
    assert.throws(() => x.checkLeague(n), /mock draft is damaged/, change.toString());
  }
});

test("a season writes three versions, tells the user, and clears them with the next class", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 5,
  });
  const year = l.season;
  let kept;
  for (let i = 0; i < 100 && l.season === year; i++) {
    l = (await x.advance(l, quickEngine, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft && x.onClock(l)) {
      x.checkLeague(structuredClone(l));
      kept = JSON.stringify(l.scouting.mocks);
      l = x.runDraft(l, true);
    } else if (x.blocker(l)) l = x.assistantRoster(l);
    if (l.phase === "Free agency") {
      // Still there in the summer, unchanged, with the real draft beside them.
      assert.equal(JSON.stringify(l.scouting.mocks), kept);
      assert.ok(x.outcome(l, l.scouting.mocks[0]));
      x.checkLeague(structuredClone(l));
    }
  }
  assert.equal(JSON.parse(kept).length, 6);
  assert.equal(l.news.filter((n) => n.title === "New mock drafts").length, 3);
  assert.equal(l.season, year + 1);
  assert.equal(l.scouting.mocks, undefined);
});
