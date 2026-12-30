const test = require("node:test"),
  assert = require("node:assert/strict");
const x = {};
test.before(async () =>
  Object.assign(
    x,
    ...(await Promise.all(
      [
        "core",
        "create",
        "lines",
        "plans",
        "staffMarket",
        "staffBadges",
        "office",
        "specialities",
        "storage",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  ),
);
function make() {
  return x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
}
function worker(l, role, want = true) {
  const staff = l.staff.find((s) => s.clubId === l.user && s.role === role);
  for (let i = 1; i <= 1000; i++) {
    staff.id = "badge" + i;
    if (Boolean(x.staffBadge(l, staff)) === want) return staff;
  }
  throw Error("No badge fixture");
}
test("badge identity is stable through save validation with no stored side effects", () => {
  const l = make(),
    before = structuredClone(l);
  const a = l.staff.map((s) => x.staffBadge(l, s));
  const copy = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(
    copy.staff.map((s) => x.staffBadge(copy, s)),
    a,
  );
  assert.deepEqual(l, before);
  for (const role of ["Trainer", "Scout", "Head coach"])
    assert.equal(
      x.staffBadge(
        l,
        l.staff.find((s) => s.role === role),
      ),
      null,
    );
  const s = worker(l, "Assistant coach");
  assert.equal(x.staffBadge(l, s, "Head coach"), null);
  assert.equal(x.staffBadge(l, { ...s, role: "Head coach" }, "Assistant coach").key, "shift");
  const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(
    x.staffBadge(l, s),
    x.staffBadge(
      restored,
      restored.staff.find((t) => t.id === s.id),
    ),
  );
});
test("one-in-six design remains uncommon across 6000 deterministic identities", () => {
  const l = make(),
    s = worker(l, "Goalie coach");
  let n = 0;
  for (let i = 0; i < 6000; i++) n += Number(!!x.staffBadge(l, { ...s, id: "s" + i }));
  assert.ok(n > 880 && n < 1120, n);
});
test("offers use actual vacancy, term, salary and owner limits with no extra budget or bonus", () => {
  const l = make(),
    s = worker(l, "Assistant coach"),
    before = x.specialOf(l, s);
  const candidate = { ...s, id: s.id, clubId: null, years: 0 };
  l.staff = l.staff.filter((t) => t !== s);
  l.staff.push(candidate);
  const terms = { role: s.role, salary: 250000, years: 1 };
  const check = () => x.badgeOffer(l, candidate, terms);
  const a = check();
  assert.equal(a.blocked, x.hindered(l, candidate, terms));
  assert.equal(
    a.remaining,
    x.staffBudget(l) -
      l.staff.filter((t) => t.clubId === l.user).reduce((n, t) => n + t.salary, 0) -
      terms.salary,
  );
  assert.equal(x.badgeReview(l, candidate.id), null);
  l.staff.push({ ...s, id: "incumbent" });
  assert.match(check().blocked, /release/i);
  l.staff.pop();
  terms.salary = 100000000;
  assert.ok(check().remaining < 0);
  assert.match(check().blocked, /owner/i);
  terms.salary = 249999;
  assert.match(check().blocked, /250/);
  terms.salary = 250000;
  terms.years = 6;
  assert.ok(check().blocked);
  assert.deepEqual(x.specialOf(l, candidate), before);
});
function shift() {
  let l = make();
  const club = x.clubOf(l, l.user);
  club.lines = x.bestLines(l, club);
  const id = club.lines.forwards[2].find((id) => x.canPlan(l, l.players[id]));
  l = x.savePlan(l, id, { where: "club", target: 18 });
  const coach = worker(l, "Assistant coach");
  const game = l.schedule.find((g) => g.home === l.user || g.away === l.user);
  for (let i = 1; i <= 10; i++) {
    l.date = x.addDays(l.date, 1);
    if (i === 10) assert.equal(x.badgeReview(l, coach.id), null);
    x.watchPlans(l, "club", game, {
      final: { players: { [id]: { toi: 720 } }, goalies: ["a", "b"] },
      injuries: [],
    });
  }
  return { l, id, coach, club: x.clubOf(l, l.user) };
}
test("Shift Review uses completed plans and legal ice estimates and requires a staffed specialist", () => {
  const { l, id, coach, club } = shift(),
    before = structuredClone(l);
  const r = x.badgeReview(l, coach.id);
  assert.equal(r?.key, "shift");
  assert.equal(r.player, id);
  assert.equal(r.observed, 12);
  assert.equal(r.played, 10);
  assert.ok(
    r.after > r.before && r.toShare > r.fromShare && r.toShare <= 38 && r.largestCost.minutes > 0,
  );
  assert.deepEqual(l, before);
  const ordinary = worker(l, coach.role, false);
  assert.equal(x.badgeReview(l, ordinary.id), null);
  worker(l, coach.role);
  club.instructions[id] = { evenStrength: "More" };
  assert.equal(x.badgeReview(l, coach.id), null);
  delete club.instructions[id];
  l.players[id].plan.target = 19;
  assert.equal(x.badgeReview(l, coach.id), null);
});
test("no review for an affiliate, an invalid lineup, an expired post or competing development plans", () => {
  const { l, id, coach, club } = shift();
  const review = () => x.badgeReview(l, coach.id);
  l.level = "AHL";
  assert.equal(review(), null);
  delete l.level;
  l.players[id].suspension = 1;
  assert.equal(review(), null);
  delete l.players[id].suspension;
  const donor = review().largestCost.player;
  l.players[donor].plan = { ...l.players[id].plan, last: undefined };
  assert.equal(review(), null);
  delete l.players[donor].plan;
  coach.years = 0;
  assert.equal(review(), null);
});
function rest() {
  const l = make(),
    club = x.clubOf(l, l.user);
  club.lines = x.bestLines(l, club);
  const [first, second] = club.lines.goalies,
    coach = worker(l, "Goalie coach");
  const next = {
    home: l.user,
    away: l.clubs.find((c) => c.id !== l.user).id,
    date: l.date,
    id: "upcoming",
  };
  l.schedule = [
    ...Array.from({ length: 6 }, (_, i) => ({
      ...next,
      date: x.addDays(l.date, -11 + i * 2),
      id: "played" + i,
      result: { goalies: [first, "away"] },
    })),
    next,
  ];
  return { l, club, coach, next, first, second };
}
test("Rest Window explains the real rotation and two-week strain without changing starts", () => {
  const { l, coach, next, first, second } = rest(),
    before = structuredClone(l);
  const r = x.badgeReview(l, coach.id);
  assert.equal(r.key, "rest");
  assert.deepEqual(r.prior, { player: first, starts: 6, strain: 2 });
  assert.deepEqual(r.rested, { player: second, starts: 0, strain: 0 });
  assert.equal(x.goalieFor(l, l.user, next).id, second);
  assert.deepEqual(l, before);
  const ordinary = worker(l, coach.role, false);
  assert.equal(x.badgeReview(l, ordinary.id), null);
  assert.equal(x.goalieFor(l, l.user, next).id, second);
});
test("manual choice, missing history, no back-to-back, unavailable goalie and vacancy veto Rest Window", () => {
  const { l, coach, club, next, first, second } = rest();
  const absent = () => assert.equal(x.badgeReview(l, coach.id), null);
  club.start = { game: next.id, id: first };
  absent();
  delete club.start;
  club.workload = "own";
  absent();
  delete club.workload;
  const previous = l.schedule.at(-2);
  previous.date = x.addDays(l.date, -2);
  absent();
  previous.date = x.addDays(l.date, -1);
  delete previous.result.goalies;
  absent();
  previous.result.goalies = [first, "away"];
  l.waivers.push({ playerId: second });
  absent();
  l.waivers.pop();
  l.players[second].injury = { until: x.addDays(l.date, 3) };
  absent();
  delete l.players[second].injury;
  coach.clubId = null;
  absent();
});
test("Front Office shows service to the employer and the asking cost to a prospective employer", async () => {
  const { createServer } = await import("vite");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const server = await createServer({
    root: require("node:path").join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { StaffPage } = await server.ssrLoadModule("/src/renderer/sim/pages/StaffPage.tsx");
    const { StaffAdvice } = await server.ssrLoadModule("/src/renderer/sim/pages/StaffAdvice.tsx");
    for (const [role, title] of [
      ["Goalie coach", "Rest Window"],
      ["Assistant coach", "Shift Review"],
    ]) {
      const l = make(),
        s = worker(l, role);
      l.staff = l.staff.filter((v) => v.clubId);
      const page = () => renderToStaticMarkup(createElement(StaffPage, { l }));
      assert.ok(page().includes(title));
      s.clubId = null;
      const html = page();
      assert.ok(html.includes(title + " for "));
      assert.ok(html.includes("per season"));
      const terms = { role, salary: 10000000, years: 2 };
      const negotiation = renderToStaticMarkup(createElement(StaffAdvice, { l, s, terms }));
      assert.match(negotiation, /2 years/);
      assert.ok(negotiation.includes(x.money(terms.salary)));
      assert.ok(negotiation.includes(x.money(Math.abs(x.badgeOffer(l, s, terms).remaining))));
    }
  } finally {
    await server.close();
  }
});
