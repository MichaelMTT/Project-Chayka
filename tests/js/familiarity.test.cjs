const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "core",
        "plans",
        "lines",
        "lineupPresets",
        "positions",
        "storage",
        "familiarity",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  );
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
const club = (x, l) => x.clubOf(l, l.user);
const fixture = (x) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 56,
    seed: 5,
    injuries: true,
  });
  const p = x.roster(l, l.user).find((p) => p.position === "LW" && x.canPlan(l, p));
  delete p.alternate;
  const n = x.savePlan(l, p.id, { where: "club", target: 18 }, undefined, { learning: "C" });
  return { l: n, id: p.id };
};

test("#204 old positions and private training stay separate from draft grades and eligibility", async () => {
  const x = await load(),
    { l, id } = fixture(x),
    p = l.players[id];
  for (const [games, tier] of [
    [0, "Unfamiliar"],
    [9, "Unfamiliar"],
    [10, "Learning"],
    [29, "Learning"],
    [30, "Practised"],
    [39, "Practised"],
  ]) {
    p.plan.learning.games = games;
    const n = reopen(x, l),
      q = n.players[id],
      before = JSON.stringify(n);
    const result = x.familiarity(n, q);
    assert.deepEqual(result.positions, [{ slot: "LW", tier: "Natural" }]);
    assert.deepEqual(result.training, {
      slot: "C",
      games,
      tier,
      remaining: 40 - games,
      now: x.fit(q, "C"),
      qualified: x.overallAs(q.ratings, "C"),
    });
    assert.ok(result.training.qualified >= result.training.now);
    assert.equal(x.atPosition(q, "C"), false);
    assert.equal(JSON.stringify(n), before);
  }
  for (const [position, slot] of [
    ["LW", "RW"],
    ["LD", "RD"],
  ]) {
    const q = { ...p, position, plan: { ...p.plan, learning: { slot, games: 10 } } };
    const { training } = x.familiarity(l, q);
    assert.ok(training.now <= training.qualified);
  }
  const hidden = new Proxy(p, {
    get(t, k) {
      if (["ratings", "potential", "abilities"].includes(k)) throw Error("private " + k);
      return t[k];
    },
  });
  assert.equal(x.familiarity({ ...l, user: "other" }, hidden).training, null);
  assert.equal(
    x.familiarity(l, {
      ...p,
      status: "pool",
      get ratings() {
        throw Error("draft ratings");
      },
    }).training,
    null,
  );
  const legacy = x.endPlan(l, id);
  legacy.players[id].alternate = "C";
  const restored = reopen(x, legacy);
  assert.deepEqual(x.familiarity(restored, restored.players[id]), {
    positions: [
      { slot: "LW", tier: "Natural" },
      { slot: "C", tier: "Alternate" },
    ],
    training: null,
  });
  const g = x.roster(l, l.user).find((p) => p.position === "G");
  assert.deepEqual(x.familiarity(l, g), {
    positions: [{ slot: "G", tier: "Natural" }],
    training: null,
  });
});

test("#204 a locked learner keeps credit through injury cover, presets and the 40th game", async () => {
  const x = await load(),
    { l, id } = fixture(x);
  const start = x.setLineLock(x.setLines(l, null), { unit: "forwards", row: 0, slot: 1 }, id);
  const late = structuredClone(start);
  late.players[id].plan.learning.games = 39;
  const g = late.schedule.find((g) => g.home === late.user || g.away === late.user);
  const sheet = (n) => x.sheetFor(n, club(x, n)).lines;
  assert.deepEqual(sheet(start), sheet(late));
  assert.deepEqual(x.bestLines(start, club(x, start)), x.bestLines(late, club(x, late)));
  assert.deepEqual(x.repairLines(start, club(x, start)), x.repairLines(late, club(x, late)));
  const snapshot = JSON.parse(JSON.stringify(x.setupFor(late, g)));
  const learner = snapshot.teams.flatMap((t) => t.players).find((p) => p.id === id);
  assert.deepEqual(learner.familiarity, { slot: "C", tier: 2 });
  delete learner.familiarity;
  assert.deepEqual(snapshot, JSON.parse(JSON.stringify(x.setupFor(start, g))));
  for (const name of x.lineupPresets) {
    const v = x.previewPreset(late, name);
    assert.deepEqual(v.lines, x.previewPreset(start, name).lines);
    assert.equal(v.lines.forwards[0][1], id);
    const hurt = structuredClone(late);
    hurt.date = g.date;
    hurt.players[id].injury = { description: "Knee", until: x.addDays(g.date, 4) };
    const covered = x.previewPreset(hurt, name);
    assert.equal(covered.locks[0].reason, "Injured");
    assert.throws(() => x.applyPreset(hurt, v), /Review/);
    const n = reopen(x, x.applyPreset(hurt, covered)),
      p = n.players[id];
    const cover = sheet(n).forwards[0][1];
    assert.notEqual(cover, id);
    assert.equal(x.familiarity(n, n.players[cover]).training, null);
    const watch = (toi) =>
      x.watchPlans(
        n,
        "club",
        g,
        { final: { players: { [id]: { toi } }, goalies: [] }, injuries: [] },
        x.setupFor(n, g),
      );
    watch(0);
    assert.equal(x.familiarity(n, p).training.games, 39);
    p.injury = null;
    assert.equal(sheet(n).forwards[0][1], id);
    const expected = x.familiarity(n, p).training.qualified;
    watch(900);
    const saved = reopen(x, n),
      q = saved.players[id];
    assert.equal(q.position, "LW");
    assert.equal(q.alternate, "C");
    assert.equal(x.familiarity(saved, q).training, null);
    assert.equal(x.fit(q, "C"), expected);
    assert.deepEqual(q.ratings, l.players[id].ratings);
    assert.equal(x.overall(q), x.overall(l.players[id]));
    assert.equal(
      saved.news.filter((letter) => letter.title === q.name + " can now play C").length,
      1,
    );
    assert.equal(club(x, saved).lineLocks[0].playerId, id);
    assert.equal(sheet(saved).forwards[0][1], id);
    assert.equal(saved.rng, l.rng);
  }
});

test("#204 live attributes recover in bounded steps and never increase an unrelated skill", async () => {
  const x = await load(),
    { l, id } = fixture(x),
    p = l.players[id],
    before = structuredClone(p.ratings);
  const { roleRatings } = await import("../../src/renderer/engine/systems.mts");
  const { trainingRole } = await import("../../src/renderer/sim/franchise/lines.mts");
  for (const [slot, index, skill] of [
    ["C", 1, "faceoffs"],
    ["RW", 2, "shooting"],
  ]) {
    p.plan.learning.slot = slot;
    let last = 0;
    for (const games of [0, 10, 30, 40]) {
      p.plan.learning.games = games;
      const data = {
        ...p,
        familiarity: trainingRole(p),
        alternate: games === 40 ? slot : undefined,
      };
      const applied = roleRatings(data, index);
      assert.ok(applied[skill] > last && applied[skill] <= before[skill]);
      assert.equal(applied.skating, before.skating);
      assert.equal(applied.physical, before.physical);
      assert.equal(roleRatings(data, 3).defence, before.defence * 0.92);
      last = applied[skill];
    }
    assert.equal(last, before[skill]);
  }
  assert.deepEqual(p.ratings, before);
});
test("#204 completion reports only recorded even-strength slot time without changing credit", async () => {
  const x = await load(),
    { l, id } = fixture(x);
  const start = x.setLineLock(x.setLines(l, null), { unit: "forwards", row: 0, slot: 1 }, id);
  const g = start.schedule.find((g) => g.home === start.user || g.away === start.user);
  start.date = g.date;
  start.players[id].plan.learning.games = 39;
  function finish(slotTime) {
    const n = structuredClone(start);
    x.watchPlans(
      n,
      "club",
      g,
      { slotTime, final: { players: { [id]: { toi: 900 } }, goalies: [] }, injuries: [] },
      x.setupFor(n, g),
    );
    assert.equal(n.players[id].alternate, "C");
    const saved = reopen(x, n);
    const letter = saved.news.find((m) => m.title === saved.players[id].name + " can now play C");
    const body = letter.body;
    letter.body = "";
    return { body, saved };
  }
  const old = finish(undefined);
  assert.equal(old.body, "They learned C in 40 regular-season games.");
  for (const [seconds, shown] of [
    [743.2, "12:23.2"],
    [0, "0:00.0"],
  ]) {
    const row = {
      even: [800 - seconds, seconds, 0, 0, 0, 0, 0],
      pp: [0, 100, 0, 0, 0, 0, 0],
      pk: Array(7).fill(0),
    };
    const current = finish({ version: 1, players: { [id]: row } });
    assert.ok(current.body.includes(shown + " in the C slot at even strength."));
    assert.deepEqual(current.saved, old.saved);
  }
});

test("#204 the saved training target reaches the live centre and progresses with actual game sheets", async () => {
  const x = await load();
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { liveEngine } = await import("../../src/renderer/sim/engine/liveEngine.mts");
  const { l, id } = fixture(x);
  let n = x.setLineLock(x.setLines(l, null), { unit: "forwards", row: 0, slot: 1 }, id);
  n.config.injuries = false;
  const ratings = structuredClone(n.players[id].ratings);
  const games = n.schedule.filter((g) => g.home === n.user || g.away === n.user);
  let last = 0;
  for (let i = 0; i <= 40; i++) {
    const g = games[i],
      side = g.home === n.user ? 0 : 1;
    const setup = x.setupFor(n, g);
    assert.equal(setup.teams[side].lines.forwards[0][1], id);
    const p = n.players[id];
    if ([0, 10, 30, 40].includes(i)) {
      const match = new LiveMatch(structuredClone(setup), true);
      match.run(1, () => {});
      const q = match.teams[side].ice.find((s) => s.id === id);
      assert.equal(q.slot, 1);
      const ratio = q.effective.faceoffs / q.sheet.ratings.faceoffs;
      assert.ok(ratio > last && ratio <= 1);
      assert.equal(
        x.fit(p, "C"),
        x.overallAs(
          {
            ...p.ratings,
            faceoffs: p.ratings.faceoffs * ratio,
            passing: p.ratings.passing * ratio,
            puck: p.ratings.puck * ratio,
            defence: p.ratings.defence * ratio,
          },
          "C",
        ),
      );
      last = ratio;
    }
    if (i === 40) break;
    const report = await liveEngine.result(setup);
    assert.ok(report.final.players[id].toi > 0);
    x.watchPlans(n, "club", g, report, setup);
    if (i === 19) n = reopen(x, n);
    if (i < 39) assert.equal(n.players[id].plan.learning.games, i + 1);
  }
  assert.equal(last, 1);
  assert.equal(n.players[id].alternate, "C");
  assert.deepEqual(n.players[id].ratings, ratings);
});
