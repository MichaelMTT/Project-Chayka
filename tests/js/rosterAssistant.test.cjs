// M17: the assistant shows its moves, keeps the better player and leaves regulars off waivers.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["assistant", "core", "create", "lines", "market", "season", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    { quick: (await import("../../scripts/quick.mjs")).quickEngine },
  );
const make = (x, seed = 3) => {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
  for (const p of Object.values(l.players)) if (p.contract) delete p.contract.clause;
  l.date = x.seasonDates(l.season).open;
  l.phase = "Regular season";
  return l;
};
const own = (x, l, test) =>
  x
    .roster(l, l.user)
    .filter(test)
    .sort((a, b) => x.quality(b) - x.quality(a));
const forward = (p) => ["C", "LW", "RW"].includes(p.position);
const veteran = (l, p) => {
  p.birth = `${l.season - 28}-01-01`;
  p.firstDeal = { age: 20, season: l.season - 8 };
  delete p.contract.entry;
};

test("six centres and six wingers are enough forwards", async () => {
  const x = await load(),
    l = make(x);
  const f = own(x, l, forward);
  f.forEach((p, i) => (p.position = i < 6 ? "C" : i % 2 ? "LW" : "RW"));
  f.slice(12).forEach((p) => (p.status = "minors"));
  assert.deepEqual(x.rosterPlan(l).steps, []);
});

test("nobody goes on waivers while a weaker spare player stays", async () => {
  const x = await load(),
    l = make(x);
  const up = x.roster(l, l.user, "minors").filter((p) => p.position !== "G");
  up.slice(0, 5).forEach((p) => (p.status = "club"));
  for (const p of x.roster(l, l.user)) veteran(l, p);
  l.clubs.find((c) => c.id === l.user).lines = null;
  const plan = x.rosterPlan(l);
  const out = plan.steps.filter((s) => s.kind === "waivers").map((s) => l.players[s.playerId]);
  assert.ok(out.length >= 3);
  const spare = x.surplus(x.roster(l, l.user));
  for (const p of out)
    for (const q of spare) if (!out.includes(q)) assert.ok(x.quality(q) >= x.quality(p));
  assert.equal(x.spare(plan.after, l.user), 0);
});

test("a player who needs no waivers goes first, and refusing or keeping one changes the plan", async () => {
  const x = await load(),
    l = make(x);
  const up = x.roster(l, l.user, "minors").filter(forward);
  up.slice(0, 2).forEach((p) => (p.status = "club"));
  const all = x.roster(l, l.user);
  l.clubs.find((c) => c.id === l.user).lines = null;
  for (const p of all) veteran(l, p);
  const young = x.surplus(all)[0];
  young.firstDeal = { age: 19, season: l.season };
  young.contract.entry = true;
  const before = JSON.stringify(l),
    plan = x.rosterPlan(l);
  assert.equal(plan.steps[0].playerId, young.id);
  assert.equal(plan.steps[0].kind, "down");
  assert.equal(JSON.stringify(l), before, "looking at a plan changed the career");
  assert.ok(!x.rosterPlan(l, [young.id]).steps.some((s) => s.playerId === young.id));
  assert.ok(!x.rosterPlan(x.toggleKeep(l, young.id)).steps.some((s) => s.playerId === young.id));
});

test("on its own the assistant puts none of your players on waivers, and stops instead", async () => {
  const x = await load(),
    l = make(x);
  x.roster(l, l.user, "minors")
    .filter(forward)
    .slice(0, 4)
    .forEach((p) => (p.status = "club"));
  for (const p of x.roster(l, l.user)) veteran(l, p);
  assert.ok(x.spare(l, l.user) > 0);
  assert.deepEqual(x.tend(l), []);
  assert.equal(l.waivers.length, 0);
  const next = l.schedule.find((g) => [g.home, g.away].includes(l.user));
  l.date = next.date;
  assert.match((await x.advance(l, x.quick, "phase")).note, /The limit is/);
});

test("a hurt player comes back to the same spot after others filled in", async () => {
  const x = await load(),
    l = make(x);
  const club = l.clubs.find((c) => c.id === l.user);
  club.lines = x.repairLines(l, club).lines;
  const saved = structuredClone(club.lines),
    star = l.players[saved.forwards[0][1]];
  for (const p of own(x, l, forward).slice(0, 4))
    p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  star.injury ??= { description: "Knee", until: x.addDays(l.date, 30) };
  const steps = x.tend(l);
  assert.ok(steps.some((s) => s.kind === "recall" || s.kind === "sign"));
  assert.notEqual(x.repairLines(l, club).lines.forwards[0][1], star.id);
  for (const p of Object.values(l.players)) p.injury = null;
  assert.deepEqual(club.lines, saved);
  assert.deepEqual(x.repairLines(l, club).lines, saved);
});

test("whole seasons in one go never put a regular on waivers", async () => {
  const x = await load();
  for (const seed of [11, 12, 13]) {
    let l = make(x, seed);
    const top = new Set(x.roster(l, l.user).map((p) => p.id));
    for (const p of x.surplus(x.roster(l, l.user))) top.delete(p.id);
    const r = await x.advance(l, x.quick, "phase", (now) => {
      for (const w of now.waivers)
        if (w.clubId === now.user) assert.ok(!top.has(w.playerId), "a regular was waived");
    });
    assert.ok(r.league.phase === "Playoffs" || r.note, "it stopped without a reason");
  }
});

test("what the assistant was told is saved, optional, and refused when damaged", async () => {
  const x = await load(),
    l = make(x),
    p = x.roster(l, l.user)[0];
  assert.doesNotThrow(() => x.checkLeague(structuredClone(l)));
  const kept = x.letAssistantRun(x.toggleKeep(l, p.id), false);
  assert.deepEqual(x.checkLeague(structuredClone(kept)).assistant, {
    keep: [p.id],
    called: [],
    off: true,
  });
  assert.equal(x.letAssistantRun(kept, true).assistant.off, undefined);
  assert.throws(() => x.checkLeague({ ...structuredClone(l), assistant: { keep: 1 } }), /damaged/);
});

/** Forwards the affiliate can send up, all free of waivers, with the best one planned to stay down */
const planned = async (x, l) => {
  const { savePlan } = await import(f + "plans.mts");
  const farm = own2(x, l);
  for (const p of farm) {
    p.position = "LW";
    p.birth = `${l.season - 20}-01-01`;
    p.firstDeal = { age: 19, season: l.season };
    p.contract.entry = true;
  }
  return { n: savePlan(l, farm[0].id, { where: "minors" }, "Balanced"), id: farm[0].id };
};
const own2 = (x, l) =>
  x
    .roster(l, l.user, "minors")
    .filter(forward)
    .sort((a, b) => x.quality(b) - x.quality(a));
const hurt = (x, l, n) => {
  const out = own(x, l, (p) => ["LW", "RW"].includes(p.position)).slice(0, n);
  for (const p of out) p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  return out;
};

test("a player planned for the affiliate comes up last and goes back first", async () => {
  const x = await load();
  const { n, id } = await planned(x, make(x));
  hurt(x, n, 5);
  assert.ok(x.shortText(n).includes("forwards who can play"));
  const others = structuredClone(n),
    steps = x.tend(others);
  assert.ok(steps.some((s) => s.kind === "recall"));
  assert.ok(!steps.some((s) => s.playerId === id), "called up against the plan");
  assert.equal(x.shortText(others), "");

  // Nobody else is left, so the player comes up, and goes back when the others are healthy.
  const alone = structuredClone(n);
  for (const p of own2(x, alone))
    if (p.id !== id) p.injury = { description: "Knee", until: x.addDays(n.date, 30) };
  assert.ok(x.tend(alone).some((s) => s.kind === "recall" && s.playerId === id));
  for (const p of x.roster(alone, alone.user)) p.injury = null;
  const back = x.tend(alone);
  assert.ok(back.some((s) => s.kind === "down" && s.playerId === id && /plan/.test(s.reason)));
  assert.equal(alone.players[id].status, "minors");
  assert.deepEqual(x.tend(alone), [], "it moves the player back and forth");
});

test("the calendar says who is missing, and a long run ends with a roster that can play", async () => {
  const x = await load(),
    l = make(x);
  const first = l.schedule.find((g) => [g.home, g.away].includes(l.user));
  l.date = first.date;
  for (const p of own(x, l, (p) => p.position === "G").slice(1))
    p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  assert.match(x.blocker(l).text, /^You are short of goalies who can play\./);
  for (const seed of [4, 5]) {
    let n = make(x, seed);
    for (let i = 0; i < 4; i++) {
      n = (await x.advance(n, x.quick, "week")).league;
      assert.equal(x.shortText(n) && x.userGame(n) ? x.shortText(n) : "", "");
    }
  }
});

test("a trade request ends with the contract", async () => {
  const x = await load(),
    l = make(x);
  l.phase = "Draft";
  l.date = x.addDays(`${l.season + 1}-07-01`, -1);
  const all = Object.values(l.players).filter((p) => p.contract);
  for (const p of all) {
    p.birth = `${l.season - 30}-01-01`;
    p.contract.years = 1;
    delete p.contract.next;
    p.request = { date: l.date, reason: "The club is losing" };
  }
  const { league: n } = await x.advance(l, x.quick, "day");
  assert.equal(n.phase, "Free agency");
  const free = all.map((p) => n.players[p.id]).filter((p) => p?.status === "free");
  assert.ok(free.length > 20);
  assert.ok(free.every((p) => !p.request));
});

test("a star on defence stays there, and crosses over only when forwards run out", async () => {
  const x = await load(),
    l = make(x),
    club = l.clubs.find((c) => c.id === l.user);
  const back = (p) => p.position.endsWith("D");
  const star = own(x, l, back).sort((a, b) => x.overall(b) - x.overall(a))[0];
  for (const k of Object.keys(star.ratings)) star.ratings[k] = 99;
  const ready = () => own(x, l, (p) => x.available(l, p));
  const places = (lines) => ({
    front: lines.forwards.flat().filter((id) => back(l.players[id])),
    behind: lines.defence.flat().filter((id) => !back(l.players[id])),
  });
  // The weakest wingers are bad enough that the old rule moved the star up.
  const wings = own(x, l, (p) => ["LW", "RW"].includes(p.position));
  for (const p of wings.slice(0, 4)) for (const k of Object.keys(p.ratings)) p.ratings[k] = 60;
  let lines = x.autoLines(ready());
  assert.deepEqual(places(lines), { front: [], behind: [] });
  assert.ok(lines.defence[0].includes(star.id));

  // A spare defenseman does not take a spot in saved lines while a forward sits out.
  club.lines = lines;
  const spareD = own(x, l, back).find((p) => !lines.defence.flat().includes(p.id));
  assert.ok(spareD);
  for (const k of Object.keys(spareD.ratings)) spareD.ratings[k] = 95;
  const out = l.players[lines.forwards[3][0]];
  out.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  assert.ok(ready().some((p) => forward(p) && !lines.forwards.flat().includes(p.id)));
  assert.deepEqual(places(x.repairLines(l, club).lines).front, []);

  // With eleven forwards one defenseman moves up, and it is not one of the best six.
  club.lines = null;
  const f = ready().filter(forward);
  for (const p of f.slice(11)) p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  lines = x.autoLines(ready());
  assert.equal(places(lines).front.length, 1);
  assert.ok(lines.forwards[3].includes(places(lines).front[0]));
  assert.ok(lines.defence[0].includes(star.id));
});

test("other clubs mend old lines with a defenseman at forward, and the user's stay", async () => {
  const x = await load(),
    l = make(x);
  const swap = (club) => {
    const lines = x.autoLines(x.roster(l, club.id).filter((p) => x.available(l, p)));
    const [f, d] = [lines.forwards[3][2], lines.defence[0][0]];
    club.lines = JSON.parse(
      JSON.stringify(lines).replaceAll(`"${f}"`, '"?"').replaceAll(`"${d}"`, `"${f}"`),
    );
    club.lines = JSON.parse(JSON.stringify(club.lines).replaceAll('"?"', `"${d}"`));
    return d;
  };
  const foe = l.clubs.find((c) => c.id !== l.user),
    own = l.clubs.find((c) => c.id === l.user);
  const theirs = swap(foe),
    ours = swap(own);
  const mended = x.repairLines(l, foe).lines;
  assert.ok(!mended.forwards.flat().includes(theirs));
  assert.ok(mended.defence.flat().includes(theirs));
  assert.equal(x.repairLines(l, own).lines.forwards[3][2], ours);
});

test("#195 Best lines reserves capable centres before filling the wings", async () => {
  const x = await load(),
    l = make(x, 195),
    club = x.clubOf(l, l.user),
    front = x.roster(l, l.user).filter(forward);
  front.forEach((p, i) => {
    p.position = i < 4 ? "C" : i % 2 ? "RW" : "LW";
    delete p.alternate;
    for (const k of Object.keys(p.ratings)) p.ratings[k] = i === 0 ? 81 : i === 4 ? 95 : 74;
    p.ratings.faceoffs = i === 0 ? 90 : i === 4 ? 30 : i < 4 ? 81 : 52;
  });
  const [centre, second, third, fourth, wing] = front;
  assert.ok(x.overall(wing) > x.overall(centre));
  assert.ok(x.fit(wing, "C") > x.fit(centre, "C"), "raw position overall favors the winger");
  const check = () => {
    const lines = x.bestLines(l, club);
    assert.deepEqual(x.lineProblems(l, l.user, lines), []);
    assert.equal(lines.forwards[0][0], wing.id);
    assert.deepEqual(
      lines.forwards.map((line) => line[1]),
      [centre.id, second.id, third.id, fourth.id],
    );
  };
  check();
  centre.position = "RW";
  centre.alternate = "C";
  check();
  // The next centre is also a better winger than the depth players. Keep him for line two.
  for (const k of Object.keys(second.ratings)) second.ratings[k] = 79;
  check();
  // Even a listed centre needs some ability on the draw.
  wing.alternate = "C";
  check();
});

test("#195 Best lines reconsiders a recovered centre after reload and leaves manual choices alone", async () => {
  const x = await load(),
    l = make(x, 195);
  const club = (n) => x.clubOf(n, n.user);
  const reopen = (n) => x.checkLeague(JSON.parse(JSON.stringify(n)));
  const lineup = (n) => {
    const { lines, players } = x.sheetFor(n, club(n));
    assert.equal(players.length, 20);
    assert.equal(new Set(players.map((p) => p.id)).size, 20);
    assert.deepEqual(x.lineProblems(n, n.user, lines), []);
    return lines;
  };
  const first = x.bestLines(l, club(l)).forwards[0][1];
  l.players[first].injury = { description: "Knee", until: x.addDays(l.date, 1) };
  const auto = reopen(x.setLines(l, null));
  const cover = lineup(auto);
  assert.ok(!cover.forwards.flat().includes(first));
  assert.equal(club(x.rosterPlan(auto).after).lines, null);
  const clubs = [l.user, l.clubs.find((c) => c.id !== l.user).id];
  const picks = clubs.map((id) => [l.picks.find((pick) => pick.owner === id).id]);
  const traded = x.trade(
    auto,
    { id: "picks", date: l.date, clubs, picks, players: [[], []] },
    false,
  );
  assert.equal(club(traded).lines, null);
  const manual = structuredClone(cover);
  manual.forwards[0].reverse();
  const saved = reopen(x.setLines(auto, manual));
  assert.deepEqual(lineup(saved), manual);
  const ids = (n) => x.roster(n, n.user).map((p) => p.id);
  for (const n of [auto, saved]) {
    const next = reopen((await x.advance(n, x.quick, "day")).league);
    assert.equal(next.players[first].injury, null);
    assert.deepEqual(ids(next), ids(l));
    if (n === auto) assert.equal(lineup(next).forwards[0][1], first);
    else assert.deepEqual(lineup(next), manual);
  }
});

// Seed 3 used to lose p24 on the day after the three emergency recalls returned.
const reopen155 = (l) => JSON.parse(JSON.stringify(l));
function recovered(x) {
  const l = make(x);
  const active = x.roster(l, l.user);
  for (const p of [...active, ...x.roster(l, l.user, "minors")]) veteran(l, p);
  l.players.p24.contract.salary = l.config.minimum;
  const other = l.clubs.find((c) => c.id !== l.user);
  x.roster(l, other.id).find((p) => p.position !== "G").status = "minors";
  const weak = x.roster(l, other.id).find((p) => p.position === "C");
  for (const k of Object.keys(weak.ratings)) weak.ratings[k] = 45;
  const injuries = active.filter(forward).slice(0, 5);
  for (const p of injuries) p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  assert.match(x.shortText(l), /short/);
  assert.deepEqual(
    x.tend(l).map((s) => s.playerId),
    ["p24", "p25", "p27"],
  );
  assert.equal(x.shortText(l), "");
  for (const p of injuries) p.injury = null;
  l.date = l.schedule.find((g) => [g.home, g.away].includes(l.user)).date;
  return x.checkLeague(reopen155(l));
}
test("#155 automatic injury cover never grants waiver consent, even after reload", async () => {
  const x = await load(),
    l = recovered(x);
  for (const [n, target] of [
    [l, "week"],
    [l, "day"],
    [l, "month"],
    [l, "phase"],
    [x.letAssistantRun(l, false), "week"],
    [x.toggleKeep(l, "p24"), "week"],
  ]) {
    const { league, note } = await x.advance(x.checkLeague(reopen155(n)), x.quick, target);
    assert.equal(league.date, l.date);
    assert.equal(league.players.p24.clubId, l.user);
    assert.deepEqual(league.waivers, []);
    assert.equal(x.spare(league, l.user), 3);
    assert.equal(x.blocker(league).page, "Roster");
    assert.match(note, /limit is 23.*waivers.*claim.*Ask the assistant/i);
    assert.equal(note.includes(l.players.p24.name), !n.assistant.keep.includes("p24"));
    assert.deepEqual(league.assistant, n.assistant);
  }
});
test("#155 a waiver plan requires current, named, one-time approval", async () => {
  const x = await load(),
    l = recovered(x);
  const plan = x.rosterPlan(l),
    wire = plan.steps.filter((s) => s.kind === "waivers").map((s) => s.playerId);
  assert.equal(wire.length, 3);
  assert.deepEqual(l.waivers, []);
  assert.ok(!x.rosterPlan(l, ["p24"]).steps.some((s) => s.playerId === "p24"));
  const keep = x.checkLeague(reopen155(x.toggleKeep(l, "p24")));
  assert.ok(!x.rosterPlan(keep).steps.some((s) => s.playerId === "p24"));
  for (const ids of [[], wire.slice(1)])
    assert.throws(() => x.applyRosterPlan(l, [], plan, ids), /review/i);
  assert.throws(() => x.applyRosterPlan(keep, [], plan, wire), /review/i);
  const changed = structuredClone(l);
  changed.players.p24.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  assert.throws(() => x.applyRosterPlan(changed, [], plan, wire), /review/i);
  const n = x.checkLeague(reopen155(x.applyRosterPlan(l, [], plan, wire)));
  assert.deepEqual(
    n.waivers.map((w) => w.playerId),
    wire,
  );
  assert.equal(x.spare(n, l.user), 0);
  assert.deepEqual(x.tend(n), []);
  assert.throws(() => x.applyRosterPlan(n, [], plan, wire), /review/i);
  assert.equal(n.waivers.length, 3);
  assert.match(x.stepsText(n, plan.steps), /waivers/);
  assert.doesNotMatch(x.stepsText(n, plan.steps), /sent down/);
  assert.equal((await x.advance(n, x.quick, "week")).league.players.p24.clubId, "har");
});
test("#155 an exempt return goes through before the remaining waiver decision", async () => {
  const x = await load(),
    l = recovered(x),
    p = l.players.p24;
  p.birth = l.season - 20 + "-01-01";
  p.firstDeal = { age: 19, season: l.season };
  p.contract.entry = true;
  assert.deepEqual(x.tend(x.letAssistantRun(structuredClone(l), false)), []);
  const { league, note } = await x.advance(l, x.quick, "week");
  assert.equal(league.players.p24.status, "minors");
  assert.equal(x.spare(league, l.user), 2);
  assert.deepEqual(league.waivers, []);
  assert.match(note, /sent down Evan Desrosiers.*waivers/);
});

test("#155 an active NHL role blocks automatic assignment even with a waiver exemption", async () => {
  const x = await load(),
    l = recovered(x),
    p = l.players.p24;
  p.birth = l.season - 20 + "-01-01";
  p.firstDeal = { age: 19, season: l.season };
  p.contract.entry = true;
  p.promise = { kind: "line", clubId: l.user, season: l.season, log: [] };
  const n = x.checkLeague(reopen155(l));
  assert.deepEqual(x.tend(n), []);
  assert.equal(n.players[p.id].status, "club");
  assert.ok(!x.rosterPlan(n).steps.some((step) => step.playerId === p.id));
  assert.deepEqual(n.players[p.id].promise, p.promise);
});
test("an exempt healthy scratch outside quality surplus can avoid waivers without breaking lines", async () => {
  const x = await load(),
    l = make(x),
    c = x.clubOf(l, l.user);
  const f = x.roster(l, l.user, "minors").find(forward);
  f.status = "club";
  const active = x.roster(l, l.user);
  l.config.roster = active.length - 1;
  l.config.floor = 0;
  l.config.cap = 200000000;
  for (const p of active) veteran(l, p);
  const top = own(x, l, (p) => forward(p) && p.position !== "C")[0];
  top.firstDeal = { season: l.season, age: 18 };
  top.contract.entry = true;
  top.birth = l.season - 19 + "-01-01";
  c.lines = x.autoLines(active.filter((p) => p !== top));
  assert.ok(c.lines);
  assert.ok(!x.surplus(active).includes(top));
  assert.ok(!x.needsWaivers(l, top));
  assert.ok(!x.rosterPlan(l, [top.id]).steps.some((s) => s.playerId === top.id));
  const kept = x.toggleKeep(structuredClone(l), top.id);
  assert.deepEqual(x.tend(kept), []);
  const nearFloor = structuredClone(l);
  nearFloor.config.floor = x.payroll(l, l.user).used;
  assert.deepEqual(x.tend(nearFloor), []);
  const lines = structuredClone(c.lines);
  assert.deepEqual(
    x.tend(l).map((s) => [s.kind, s.playerId]),
    [["down", top.id]],
  );
  assert.equal(top.status, "minors");
  assert.deepEqual(c.lines, lines);
  assert.equal(l.waivers.length, 0);
  assert.deepEqual(x.tend(l), []);
});
test("at the roster limit a legal injury cover does not trigger a recall and waiver cycle", async () => {
  const x = await load(),
    l = make(x),
    c = x.clubOf(l, l.user);
  const forwards = own(x, l, forward);
  for (const p of forwards.slice(12)) p.status = "minors";
  const defenders = x.roster(l, l.user, "minors").filter((p) => p.position.endsWith("D"));
  for (const p of defenders.slice(0, 2)) p.status = "club";
  c.lines = x.autoLines(x.roster(l, l.user));
  const out = forwards.slice(0, 12).find((p) => p.position !== "C");
  out.injury = { description: "Ankle", until: x.addDays(l.date, 2) };
  l.config.roster = x.payroll(l, l.user).count;
  assert.ok(x.shortText(l));
  assert.ok(x.repairLines(l, c).lines);
  assert.deepEqual(x.tend(l), []);
  assert.equal(l.waivers.length, 0);
});
test("automatic injury cover for the last spot prefers a reversible assignment", async () => {
  const x = await load(),
    l = make(x);
  const all = own(x, l, forward);
  for (const p of all.slice(12)) p.status = "minors";
  const farm = own2(x, l);
  for (const p of farm) veteran(l, p);
  const safe = farm.at(-1);
  safe.firstDeal = { age: 18, season: l.season };
  safe.contract.entry = true;
  safe.birth = l.season - 19 + "-01-01";
  assert.ok(x.quality(farm[0]) - x.quality(safe) > 2);
  l.config.roster = x.roster(l, l.user).length + 1;
  l.config.cap = 200000000;
  hurt(x, l, 1);
  const capped = structuredClone(l);
  capped.config.cap = x.payroll(capped, capped.user).used;
  assert.deepEqual(x.tend(capped), []);
  assert.ok(!x.rosterPlan(l, [safe.id]).steps.some((s) => s.playerId === safe.id));
  assert.equal(x.tend(l)[0]?.playerId, safe.id);
  const healed = JSON.parse(JSON.stringify(l));
  for (const p of Object.values(healed.players)) delete p.injury;
  // A roster slot must be freed on the return date.
  healed.config.roster = x.payroll(healed, healed.user).count - 1;
  const steps = x.tend(healed);
  assert.equal(healed.waivers.length, 0);
  assert.ok(steps.some((s) => s.kind === "down" && s.playerId === safe.id));
  assert.equal(l.waivers.length, 0);
});
