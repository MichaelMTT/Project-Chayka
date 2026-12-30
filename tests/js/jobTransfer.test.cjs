const test = require("node:test"),
  assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "jobTransfer",
        "employment",
        "season",
        "storage",
        "core",
        "managers",
        "create",
        "look",
        "careerIdentity",
        "office",
        "offerReview",
        "clubHistory",
        "market",
      ].map((n) => import(root + n + ".mts")),
    )),
  );
  const l = x.newCareer(
    x.managedBy(
      x.createLeague({ ...x.defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 12 }),
      { id: crypto.randomUUID(), name: "Jamie Kent", age: 40, look: x.presets[0].look },
    ),
  );
  const a = l.user,
    [b, c] = l.clubs.map((c) => c.id).filter((id) => id !== a);
  function summer(l, to) {
    const mine = l.user;
    l.phase = "Free agency";
    l.date = x.addDays(x.seasonDates(l.season).camp, -1);
    l.schedule = [];
    l.affiliate.schedule = [];
    l.series = [];
    l.affiliate.series = [];
    const table = [mine, ...l.clubs.map((c) => c.id).filter((c) => c !== mine && c !== to), to];
    const standings = table.map((clubId, i) => ({
      clubId,
      gp: 28,
      w: 21 - i * 2,
      l: 7 + i * 2,
      otl: 0,
      gf: 70,
      ga: 70,
      pts: 42 - i * 4,
    }));
    l.history.unshift({
      year: l.season,
      standings,
      champion: mine,
      runnerUp: table[1],
      best: { clubId: mine, pts: 42 },
      awards: [],
      series: [
        { round: 1, clubs: [mine, table[2]], wins: [4, 1] },
        { round: 1, clubs: [table[1], table[3]], wins: [4, 2] },
        { round: 2, clubs: [mine, table[1]], wins: [4, 2] },
      ],
    });
    x.clubOf(l, to).plan = "Rebuilding";
    l.offers = [];
    l.office ??= x.officeOf(l);
    l.waivers = [];
  }
  summer(l, b);
  return { l, x, a, b, c, summer };
}
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("an owner invites a finalist once at the camp boundary, with no job selection from the caller", async () => {
  const { l, x, a, b, c } = await fixture();
  const before = JSON.stringify(l);
  const invited = x.issueInvitation(l);
  assert.equal(JSON.stringify(l), before);
  const { offer } = invited.employment;
  assert.equal(offer.clubId, b);
  assert.equal(x.issueInvitation(invited), invited);
  assert.deepEqual(
    x.issueInvitation({ ...l, office: { ...l.office, trust: 0, price: 9 } }).employment.offer,
    offer,
  );
  assert.equal(x.issueInvitation({ ...l, gm: undefined }).employment, undefined);
  assert.equal(x.issueInvitation({ ...l, date: x.addDays(l.date, -1) }).employment, undefined);
  assert.equal(x.issueInvitation({ ...l, scenario: { id: "fixture" } }).employment, undefined);
  assert.equal(x.issueInvitation({ ...l, phase: "Regular season" }).employment, undefined);
  assert.throws(() => x.acceptInvitation(l, offer.id));
  assert.throws(() => x.acceptInvitation(invited, c));
  const refused = x.declineInvitation(reopen(x, invited), offer.id);
  assert.equal(refused.user, a);
  assert.equal(x.issueInvitation(refused), refused);
  assert.throws(() => x.acceptInvitation(refused, offer.id));
  const forged = structuredClone(invited);
  forged.employment.offer.clubId = c;
  assert.throws(() => reopen(x, forged), /employment/);
  assert.throws(() => x.acceptInvitation(forged, offer.id));
  assert.throws(() => x.acceptInvitation({ ...invited, date: x.addDays(l.date, 1) }, offer.id));
});
test("binding decisions block transfer without touching the source or losing an obligation", async () => {
  const { l, x, a } = await fixture();
  const n = x.issueInvitation(l),
    id = n.employment.offer.id;
  for (const key of ["bids", "offers", "waivers", "hearings", "sheets"]) {
    const pending = { ...n, [key]: [{}] };
    const before = structuredClone(pending);
    assert.throws(() => x.acceptInvitation(pending, id), /Resolve/);
    assert.deepEqual(pending, before);
  }
  const p = x.roster(n, a)[0];
  p.promise = { clubId: a, season: n.season, kind: "playoffs", log: [] };
  assert.throws(() => x.acceptInvitation(n, id), /promises/);
  assert.equal(n.user, a);
  assert.ok(p.promise);
});
test("A to B to A across camp, reload and fresh permission boundaries", async () => {
  const { l, x, a, b, c, summer } = await fixture();
  const clubs = [a, c];
  x.swap(l, {
    id: "fixture",
    date: l.date,
    clubs,
    players: clubs.map((club) => [x.roster(l, club).find((p) => p.position !== "G").id]),
    picks: [[], []],
  });
  l.pastTrades[0].note = "A only";
  const record = x.careerTradeHistory(l);
  const player = x.roster(l, a)[0];
  const agents = await import(root + "agents.mts");
  l.agents = [{ date: l.date, clubId: a, kind: "kept", playerId: player.id, name: player.name }];
  const agent = agents.agentFor(l, player);
  assert.ok(agents.viewOf(l, agent).why.length);
  l.scouting.list = [player.id];
  l.scouting.secondOpinionScout = {
    clubId: a,
    scoutId: l.staff.find((s) => s.clubId === a && s.role === "Scout").id,
  };
  l.assistant = { keep: [player.id], called: [] };
  l.block = [player.id];
  x.clubOf(l, a).workload = "own";
  x.clubOf(l, a).goalieRest = true;
  l.office.trust = 74;
  l.pastOffers = { [player.id]: [{ date: l.date, salary: 900000, years: 1, answer: "counter" }] };
  l.news = [{ date: l.date, kind: "Club", id: 123, title: "A only", body: "Private file" }];
  const invited = x.issueInvitation(l),
    first = invited.employment.offer;
  const before = structuredClone(invited);
  const signed = l.staff
    .filter((s) => s.clubId === b)
    .map((s) => [s.id, s.salary, s.years, s.role]);
  const { careerSnapshot, isCareerSnapshot } = await import(root + "careerMetrics.mts");
  const original = careerSnapshot(invited);
  const accept = x.reviewInvitation(invited);
  assert.throws(() => accept(reopen(x, invited)), /current owner/);
  const next = accept(invited);
  assert.deepEqual(invited, before);
  assert.equal(next.user, b);
  assert.deepEqual(x.acceptInvitation(invited, first.id), next);
  assert.deepEqual(x.careerTradeHistory(next), record);
  assert.deepEqual(x.clubTradeReports(next), []);
  assert.equal(agents.viewOf(next, agent).why.length, 0);
  assert.equal(next.gm.id, l.gm.id);
  assert.equal(next.phase, "Training camp");
  assert.deepEqual(next.history, l.history);
  assert.equal(next.office.trust, 60);
  assert.equal(next.scouting.secondOpinionScout, undefined);
  assert.deepEqual(next.scouting.list, []);
  assert.deepEqual(next.assistant, { keep: [], called: [], off: true });
  assert.deepEqual(next.block, []);
  assert.equal(next.pastOffers, undefined);
  assert.ok(!next.news.some((n) => n.title === "A only"));
  assert.equal(x.clubOf(next, a).goalieRest, undefined);
  assert.ok(!x.holdsPost(next, next.employment.jobs, first.scope, a));
  for (const [id, pay, years, role] of signed) {
    const staff = next.staff.find((s) => s.id === id);
    assert.deepEqual([staff.clubId, staff.salary, staff.years, staff.role], [b, pay, years, role]);
  }
  const saved = reopen(x, next);
  const board = careerSnapshot(saved, original);
  assert.ok(isCareerSnapshot(board));
  assert.equal(board.seasons[1].clubId, a);
  assert.equal(board.seasons[1].champion, true);
  assert.equal(board.seasons[0].clubId, b);
  assert.throws(() => x.acceptInvitation(saved, first.id));
  summer(saved, a);
  saved.office.trust = 37;
  const back = x.issueInvitation(saved);
  const second = back.employment.offer;
  const again = reopen(x, x.acceptInvitation(back, second.id));
  assert.equal(again.user, a);
  const returned = careerSnapshot(again, board);
  assert.ok(isCareerSnapshot(returned));
  assert.deepEqual(
    returned.seasons.map((s) => [s.clubId, s.champion]),
    [
      [a, false],
      [b, true],
      [a, true],
    ],
  );
  assert.ok(!x.holdsPost(again, invited.employment.jobs, first.scope, a));
  assert.deepEqual(x.privateTradeReports(again, invited.employment.jobs, first.scope), []);
  assert.throws(() => accept(again), /current owner/);
  assert.equal(again.office.trust, 74);
  assert.equal(again.employment.files[0].office.trust, 37);
  assert.equal(x.clubTradeReports(again)[0].note, "A only");
  assert.deepEqual(x.privateTradeReports(again, again.employment.jobs, first.scope), []);
  assert.ok(agents.viewOf(again, agent).why.length);
  assert.ok(again.pastOffers[player.id]);
  assert.equal(again.assistant.off, true);
  assert.ok(!x.holdsPost(again, again.employment.jobs, first.scope, a));
  assert.ok(!x.holdsPost(again, again.employment.jobs, second.scope, b));
  assert.deepEqual(
    again.employment.jobs.appointments.map((j) => j.clubId),
    [a, b, a],
  );
  assert.equal(again.employment.jobs.appointments[2].date, again.date);
  assert.equal(
    x.holdsPost(again, again.employment.jobs, x.jobScope(again, again.employment.jobs), a),
    true,
  );
  const broken = structuredClone(again);
  broken.employment.starts[2] = broken.employment.starts[1];
  assert.throws(() => reopen(x, broken), /employment/);
});
