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
