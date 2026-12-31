const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["advice", "briefing", "core", "counsel", "create", "lines", "projections", "promises"].map(
        (n) => import(`../../src/renderer/sim/franchise/${n}.mts`),
      ),
    )),
  );
const league = (x, seed = 5) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
const rate = (p, n) => {
  for (const key of Object.keys(p.ratings)) p.ratings[key] = n;
};
const foe = (l) => l.clubs.find((c) => c.id !== l.user).id;
const item = (l, id, p) => ({
  id,
  until: l.date,
  reason: "",
  name: id,
  about: { kind: "page", page: "Roster" },
  button: "Open roster",
  playerId: p?.id,
});
const question = (l, q) => ({ id: q.kind, until: l.date, reason: "", question: q });
const deal = (l, incoming, outgoing) => ({
  id: "trade",
  date: l.date,
  clubs: [foe(l), l.user],
  players: [incoming, outgoing],
  picks: [[], []],
});
const trade = (x, l, d) =>
  x.counsel(l, question(l, { kind: "offer", id: d.id, players: d.players[1], deal: d }))[0];

test("trades can improve the lineup, weaken it or leave it about the same in either direction", async () => {
  const x = await load();
  const l = league(x);
  const out = x.roster(l, l.user).find((p) => p.position === "C");
  const into = x.roster(l, foe(l)).find((p) => p.position === "C");
  rate(out, 86);
  const d = deal(l, [into.id], [out.id]);
  for (const [rating, verdict, wording] of [
    [98, true, /improves/],
    [48, false, /weaker/],
    [86, undefined, /about the same/],
  ]) {
    rate(into, rating);
    const view = trade(x, l, d);
    assert.equal(view.role, "Head coach");
    assert.equal(view.yes, verdict);
    assert.match(view.text, wording);
    assert.ok(view.text.includes(`${into.name} would`));
    assert.ok(view.text.includes(`${out.name} plays on line`));
    assert.deepEqual(
      trade(x, l, { ...d, clubs: [l.user, foe(l)], players: [d.players[1], d.players[0]] }),
      view,
    );
  }
});

test("picks and unsigned prospects do not change the lineup, and a hurt goalie is judged fit", async () => {
  const x = await load();
  const l = league(x);
  const picks = deal(l, [], []);
  picks.picks[0].push(l.picks[0].id);
  assert.deepEqual(
    [trade(x, l, picks).yes, trade(x, l, picks).text],
    [undefined, "This trade does not change your lineup."],
  );
  const prospect = x.roster(l, foe(l), "minors")[0];
  Object.assign(prospect, { status: "rights", contract: null });
  assert.match(trade(x, l, deal(l, [prospect.id], [])).text, /does not change your lineup/);
  const out = x.roster(l, l.user).find((p) => p.position === "G");
  const into = x.roster(l, foe(l)).find((p) => p.position === "G");
  rate(out, 85);
  rate(into, 99);
  const d = deal(l, [into.id], [out.id]);
  const fit = trade(x, l, d);
  into.injury = { until: x.addDays(l.date, 40), days: 40, description: "Broken hand" };
  const before = structuredClone(l);
  const hurt = trade(x, l, d);
  assert.deepEqual(l, before);
  assert.equal(fit.yes, true);
  assert.ok(fit.text.includes(`${into.name} would start.`));
  assert.deepEqual(hurt, { ...fit, text: `${fit.text} ${into.name} is hurt.` });
  assert.ok(!hurt.text.includes(into.injury.until));
});

test("J29.1 compares fit lineups and gives no verdict when the club is already short", async () => {
  const x = await load();
  const l = league(x);
  const club = x.clubOf(l, l.user);
  const [out] = x.roster(l, l.user).filter((p) => p.position === "C");
  const [absent, goalie] = x.roster(l, l.user).filter((p) => p.position === "G");
  const into = x.roster(l, foe(l)).find((p) => p.position === "C");
  rate(out, 85);
  rate(into, 99);
  into.birth = `${+l.date.slice(0, 4) - 20}-01-01`;
  const d = deal(l, [into.id], [out.id]);
  const decision = item(l, "contracts", into);
  const fit = [x.counsel(l, decision), trade(x, l, d)];
  assert.equal(fit[1].yes, true);
  for (const absence of [
    { injury: { until: x.addDays(l.date, 40), days: 40, description: "Broken hand" } },
    { suspension: { games: 2 } },
  ]) {
    Object.assign(absent, { injury: null, suspension: null }, absence);
    assert.equal(x.bestLines(l, club), null);
    const before = structuredClone(l);
    assert.deepEqual([x.counsel(l, decision), trade(x, l, d).yes], [fit[0], fit[1].yes]);
    const short = trade(x, l, deal(l, [], [goalie.id]));
    assert.equal(short.yes, false);
    assert.match(short.text, /trade leaves you short of players for a full lineup/i);
    assert.deepEqual(l, before);
  }
  absent.status = "minors";
  const replacement = x.roster(l, foe(l)).find((p) => p.position === "G");
  const hard = "You do not have enough players for a full lineup, so this is hard to judge.";
  for (const view of [
    ...x.counsel(l, item(l, "contracts", replacement)),
    ...x.counsel(l, decision),
    trade(x, l, deal(l, [replacement.id], [])),
  ]) {
    assert.equal(view.yes, undefined);
    assert.ok(view.text.includes(hard));
  }
});

test("J29.5 describes the departing player's actual spot while scoring the best lineup", async () => {
  const x = await load();
  const l = league(x);
  const club = x.clubOf(l, l.user);
  const into = x.roster(l, foe(l)).find((p) => p.position === "C");
  rate(into, 99);
  const best = x.bestLines(l, club);
  const [id] = best.forwards[0];
  const out = l.players[id];
  const d = deal(l, [into.id], [id]);
  const expected = trade(x, l, d).yes;
  assert.equal(expected, true);
  club.lines = structuredClone(best);
  [club.lines.forwards[0], club.lines.forwards[3]] = [
    club.lines.forwards[3],
    club.lines.forwards[0],
  ];
  assert.equal(x.lineupSpot(x.repairLines(l, club).lines, id).row, 3);
  assert.equal(trade(x, l, d).yes, expected);
  assert.ok(trade(x, l, d).text.includes(`${out.name} plays on line 4.`));
  out.suspension = { games: 2 };
  assert.equal(x.lineupSpot(x.repairLines(l, club).lines, id), undefined);
  assert.equal(trade(x, l, d).yes, expected);
  assert.ok(trade(x, l, d).text.includes(`${out.name} sits out.`));
});

test("coach and scout cover contract decisions, discuss one player and can disagree", async () => {
  const x = await load();
  const l = league(x);
  const [p, other] = x.roster(l, l.user, "minors");
  rate(p, 55);
  rate(other, 45);
  p.birth = `${+l.date.slice(0, 4) - 20}-01-01`;
  p.potential = 99;
  const [low, high] = x.projections(l)(p).range;
  const cases = [
    ...["sheet", "award"].map((kind) => question(l, { kind, id: kind, players: [other.id, p.id] })),
    ...["contracts", "restricted", `bid-${p.id}`].map((id) => item(l, id, p)),
  ];
  for (const decision of cases) {
    const views = x.counsel(l, decision);
    assert.deepEqual(
      views.map((a) => [a.role, a.yes]),
      [
        ["Head coach", false],
        ["Scout", true],
      ],
    );
    assert.ok(views.every((a) => a.text.includes(p.name) && !a.text.includes(other.name)));
    assert.ok(views[1].text.startsWith(`${p.name}: ${low}–${high}, `));
    assert.ok(views[1].text.endsWith("Expected to make your lineup in time."));
  }
  p.potential = 55;
  assert.ok(x.counsel(l, cases[0])[1].text.endsWith("Unlikely to make your lineup in time."));
  rate(p, 99);
  p.suspension = { games: 2 };
  const [coach] = x.counsel(l, cases[0]);
  assert.equal(coach.yes, true);
  assert.ok(coach.text.includes(`${p.name} would`));
  assert.match(coach.text, /plays there without them/);
  assert.ok(coach.text.endsWith(`${p.name} is suspended.`));
  p.birth = `${+l.date.slice(0, 4) - 25}-01-01`;
  assert.deepEqual(
    x.counsel(l, cases[0]).map((a) => a.role),
    ["Head coach"],
  );
});

test("draft rights go to the scout and promises go to the right coach", async () => {
  const x = await load();
  const l = league(x);
  const pick = x.roster(l, l.user, "minors")[0];
  Object.assign(pick, { status: "rights", contract: null, drafted: { clubId: l.user } });
  assert.deepEqual(
    x.counsel(l, item(l, "rights", pick)).map((a) => a.role),
    ["Scout"],
  );
  for (const [position, kind, role] of [
    ["G", "starts", "Goalie coach"],
    ["C", "line", "Assistant coach"],
  ]) {
    const p = x.roster(l, l.user).find((p) => p.position === position);
    p.promise = { kind, clubId: l.user, season: l.season, warned: x.addDays(l.date, -20), log: [] };
    const { items, overflow } = x.briefing(l);
    const decision = [...items, ...overflow].find((a) => a.id === `promise-${p.id}`);
    const [view] = x.counsel(l, decision);
    assert.equal(view.role, role);
    assert.equal(view.yes, undefined);
    assert.equal(view.text, x.promiseHelp(p.promise));
    assert.notEqual(decision.reason, view.text);
  }
  assert.deepEqual(x.counsel(l, item(l, "deadline")), []);
});

test("vacant posts are shown and the scout quotes the estimate on the player's card", async () => {
  const x = await load();
  const l = league(x);
  const p = x.roster(l, l.user, "minors")[0];
  p.birth = `${+l.date.slice(0, 4) - 21}-01-01`;
  delete l.scouting.peaks;
  delete l.scouting.drafted;
  const decision = item(l, "restricted", p);
  const before = structuredClone(l);
  const views = x.counsel(l, decision);
  assert.deepEqual(l, before);
  assert.equal(l.rng, before.rng);
  assert.equal(views.length, 2);
  // The card shows projections(l)(p). The opinion may use nothing about the future beyond that.
  for (const potential of [45, 80, 99]) {
    l.players[p.id].potential = potential;
    const { range, confidence } = x.projections(l)(l.players[p.id]);
    const [low, high] = range;
    const shown = low === high ? `${low}` : `${low}–${high}`;
    const said = confidence ? `, ${confidence.toLowerCase()} confidence` : "";
    assert.ok(x.counsel(l, decision)[1].text.startsWith(`${p.name}: ${shown}${said}. `));
  }
  l.staff = l.staff.filter((s) => s.clubId !== l.user);
  assert.deepEqual(x.counsel(l, decision), [
    { role: "Head coach", text: "" },
    { role: "Scout", text: "" },
  ]);
});

test("recall advice keeps the Part 1 results for 36 affiliate players across three seeds", async () => {
  const x = await load();
  for (const [seed, expected] of [
    [5, "4c7ad41113be2c81448c5187a582c009bcb3108c09082804fad525cc2b455caf"],
    [17, "f16292334ae107c43c7d2965926d0c429bcf7498a6632dc2a526bdd78818e66a"],
    [42, "676a0ff4c8a8e4739862f2a68a6820b21f0e5e189fd8027402153ef53ac5dd4e"],
  ]) {
    let l = league(x, seed);
    if (seed === 17) {
      // The new default dresses Schaefer at RD. Check the real advice before
      // restoring the original pairs, which used two lefties on the right.
      const club = x.clubOf(l, l.user);
      assert.deepEqual(x.bestLines(l, club).defence[2], ["p15", "p18"]);
      const defenders = x.roster(l, l.user, "minors").filter((p) => p.position.endsWith("D"));
      assert.equal(defenders.length, 4);
      for (const p of defenders)
        assert.match(x.recallAdvice(l, p.id)[0].why, /Shane Schaefer \(76\)/);
      const pairs = [
        ["p13", "p17"],
        ["p14", "p15"],
        ["p16", "p23"],
      ];
      // Use the ordinary lock path to preserve the original six on defence.
      l = x.setLines(l, null);
      for (const [row, pair] of pairs.entries())
        for (const [slot, id] of pair.entries())
          l = x.setLineLock(l, { unit: "defence", row, slot }, id);
      assert.deepEqual(x.bestLines(l, x.clubOf(l, l.user)).defence, pairs);
    }
    const views = x.roster(l, l.user, "minors").map((p) => x.recallAdvice(l, p.id));
    assert.equal(createHash("sha256").update(JSON.stringify(views)).digest("hex"), expected);
  }
});

test("with a goalie hurt, the coach still says where an outgoing player plays", async () => {
  const x = await load();
  for (const saved of [true, false]) {
    const l = league(x);
    const club = l.clubs.find((c) => c.id === l.user);
    club.lines = saved ? x.bestLines(l, club) : null;
    const out = l.players[x.bestLines(l, club).forwards[0][1]];
    const into = x.roster(l, foe(l)).find((p) => p.position === "C");
    const goalie = x.roster(l, l.user).find((p) => p.position === "G");
    goalie.injury = { description: "Lower-body injury", until: x.addDays(l.date, 20) };
    const view = trade(x, l, deal(l, [into.id], [out.id]));
    assert.ok(view.text.includes(`${out.name} plays on line 1.`), view.text);
  }
});
