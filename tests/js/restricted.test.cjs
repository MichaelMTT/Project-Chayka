const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "restricted", "season", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
/** A league on July 1 with one restricted free agent for the user and one for a rival. */
async function summer() {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
  l.phase = "Free agency";
  l.date = x.seasonDates(l.season).market;
  l.picks = l.picks.filter((k) => k.year > l.season + 1);
  const foe = l.clubs.find((c) => c.id !== l.user);
  const rfa = (clubId) => {
    const p = x
      .roster(l, clubId)
      .filter((q) => q.position !== "G")
      .sort((a, b) => x.overall(b) - x.overall(a))[2];
    p.birth = l.season - 23 + "-01-01";
    Object.assign(p, { status: "rights", contract: null });
    return p;
  };
  const mine = rfa(l.user),
    theirs = rfa(foe.id);
  // Room to sign people
  for (const id of [l.user, foe.id])
    for (const p of x.roster(l, id).slice(0, 6)) {
      p.contract.salary = l.config.minimum;
      if (p === x.roster(l, id)[5]) p.status = "minors";
    }
  return { x, l, foe, mine, theirs };
}
const upTo = (x, l, date) => {
  while (l.date < date) {
    l.date = x.addDays(l.date, 1);
    x.restrictedDay(l);
  }
};

test("arbitration: the award sits between the two sides and signs the player", async () => {
  const { x, l, mine } = await summer();
  let n = x.fileArbitration(l, mine.id);
  assert.throws(() => x.fileArbitration(n, mine.id), /already set/);
  assert.match(x.canSheet(n, n.players[mine.id], "other"), /arbitration/);
  const h = n.hearings[0];
  assert.ok(h.club < h.player);
  assert.throws(() => x.arbitrationOffer(n, mine.id, h.player + 1), /Argue/);
  n = x.arbitrationOffer(n, mine.id, h.club + 100000);
  upTo(x, n, h.date);
  const { award } = n.hearings.find((q) => q.playerId === mine.id);
  assert.ok(award.salary >= h.club && award.salary <= h.player + 25000);
  assert.match(x.canTalk(n, n.players[mine.id], n.user), /arbitrator/);
  upTo(x, n, x.addDays(h.date, 2));
  const p = n.players[mine.id];
  assert.equal(p.status, "club");
  assert.equal(p.contract.salary, award.salary);
  assert.equal(
    n.hearings.some((q) => q.playerId === mine.id),
    false,
  );
});

test("arbitration: walking away needs a large award and frees the player", async () => {
  const { x, l, mine } = await summer();
  const hearing = (salary) => ({
    ...l,
    hearings: [
      {
        playerId: mine.id,
        clubId: l.user,
        date: l.date,
        club: 1,
        player: 2,
        award: { salary, years: 1 },
      },
    ],
  });
  assert.throws(() => x.answerAward(hearing(l.config.cap * 0.04), mine.id, false), /binding/);
  const n = x.answerAward(hearing(l.config.cap * 0.08), mine.id, false);
  assert.equal(n.players[mine.id].status, "free");
  assert.equal(n.players[mine.id].clubId, null);
  assert.equal(n.hearings.length, 0);
});

test("offer sheets: price, promised picks, matching and compensation", async () => {
  const { x, l, foe, theirs } = await summer();
  assert.throws(
    () => x.offerSheet({ ...l, phase: "Regular season" }, theirs.id, { salary: 1e6, years: 1 }),
    /July 1/,
  );
  const ask = x.asks(l, theirs, l.user);
  const low = x.offerSheet(l, theirs.id, { salary: ask.salary * 0.9, years: ask.years });
  assert.equal(low.accepted, false);
  const terms = { salary: Math.round(ask.salary * 1.12), years: Math.min(7, ask.years) };
  const r = x.offerSheet(l, theirs.id, terms);
  assert.ok(r.accepted, r.text);
  const [s] = r.league.sheets;
  assert.equal(s.picks.length, x.compensation(l, terms.salary).length);
  assert.ok(s.picks.length > 0, "a good player costs picks");
  // A promised pick cannot be traded as well.
  const deal = {
    id: "t",
    date: l.date,
    clubs: [l.user, foe.id],
    players: [[], []],
    picks: [[s.picks[0]], []],
  };
  assert.match(x.judge(r.league, deal).problems.join(), /promised/);
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(r.league))));

  const poor = structuredClone(r.league);
  poor.players[x.roster(poor, foe.id)[0].id].contract.salary = poor.config.cap;
  upTo(x, poor, s.until);
  assert.equal(poor.players[theirs.id].clubId, l.user, "a club with no cap space cannot match");
  assert.equal(poor.players[theirs.id].contract.salary, terms.salary);
  for (const id of s.picks) assert.equal(poor.picks.find((k) => k.id === id).owner, foe.id);
  assert.equal(poor.sheets.length, 0);

  const without = structuredClone(l);
  for (const k of without.picks) if (k.original === l.user) k.owner = foe.id;
  assert.throws(() => x.offerSheet(without, theirs.id, terms), /no longer own/);
});

test("offer sheets for your player: match, or take the picks", async () => {
  const { x, l, foe, mine } = await summer();
  const salary = Math.round(l.config.cap * 0.06),
    picks = x.sheetPicks(l, foe.id, salary);
  l.sheets.push({
    id: "o1",
    playerId: mine.id,
    from: l.user,
    to: foe.id,
    salary,
    years: 3,
    until: x.addDays(l.date, 7),
    picks,
  });
  assert.match(x.canTalk(l, mine, l.user), /offer sheet/);
  const stay = x.answerSheet(l, "o1", true);
  assert.equal(stay.players[mine.id].clubId, l.user);
  assert.equal(stay.players[mine.id].contract.salary, salary);
  assert.ok(picks.every((id) => stay.picks.find((k) => k.id === id).owner === foe.id));
  const go = x.answerSheet(l, "o1", false);
  assert.equal(go.players[mine.id].clubId, foe.id);
  assert.ok(picks.every((id) => go.picks.find((k) => k.id === id).owner === l.user));
  upTo(x, l, x.addDays(l.date, 7));
  assert.equal(l.players[mine.id].clubId, foe.id, "no answer means the player leaves");
});

test("by the end of summer every rival's restricted free agent has an answer", async () => {
  const { x, l, theirs } = await summer();
  upTo(x, l, x.summerDates(l.season).settle);
  assert.notEqual(l.players[theirs.id].status, "rights");
  assert.equal(l.hearings.length, 0);
});

test("the message about an offer sheet names the last day on which it can be matched", async () => {
  const { x, l, mine } = await summer();
  // A strong player, and rivals who have the money and want to win
  for (const k of Object.keys(mine.ratings)) mine.ratings[k] = 88;
  mine.potential = 92;
  for (const c of l.clubs) c.plan = "Contending";
  for (const p of Object.values(l.players))
    if (p.contract && p.clubId !== l.user) p.contract.salary = l.config.minimum;
  let n, sheet;
  // Rivals sign sheets at random, so look for a summer in which one does.
  for (let rng = 1; rng < 500 && !sheet; rng++) {
    n = structuredClone(l);
    n.rng = rng * 7919;
    x.restrictedDay(n);
    sheet = n.sheets.find((s) => s.playerId === mine.id);
  }
  assert.ok(sheet, "no summer with an offer sheet");
  const last = x.addDays(sheet.until, -1);
  const { body } = n.news.find((m) => m.title === "Offer sheet for " + mine.name);
  assert.ok(body.includes(`Match it by ${x.shortDate(last)} or`), body);
  upTo(x, n, last);
  assert.equal(x.answerSheet(n, sheet.id, true).players[mine.id].clubId, n.user);
  upTo(x, n, sheet.until);
  assert.ok(!n.sheets.some((s) => s.id === sheet.id));
});

test("the average overall counts a player on injured reserve once", async () => {
  const { x, l } = await summer();
  const before = x.averageOverall(l, l.user);
  x.roster(l, l.user)[0].injury = { description: "Knee", until: x.addDays(l.date, 60) };
  assert.equal(x.averageOverall(l, l.user), before);
  assert.ok(before > 50 && before < 99);
});

test("an unsigned draft pick stays a draft pick after camp, until the age of 22", async () => {
  const { x, l } = await summer();
  const p = x.roster(l, l.user, "minors")[0];
  delete p.firstDeal;
  delete p.minors;
  Object.assign(p, {
    status: "rights",
    contract: null,
    career: [],
    birth: l.season + 1 - 18 + "-03-01",
    drafted: { year: l.season + 1, round: 2, overall: 40, clubId: l.user },
    // Camp writes one line a year for everybody, signed or not.
    growth: [{ season: l.season, overall: 60 }],
  });
  assert.ok(x.entryDeal(p));
  assert.equal(x.isRestricted(l, p), false);
  assert.equal(x.rightsUntil(l, p), l.season + 5 + "-09-20");
  assert.match(x.canArbitrate(l, p), /Only restricted/);
  // Someone whose entry-level deal ran out is a restricted free agent.
  assert.equal(x.entryDeal({ ...p, firstDeal: { age: 18, season: l.season - 3 } }), false);
  assert.equal(x.entryDeal({ ...p, minors: [{}] }), false);
});

const quiet = { info: { id: "none", name: "None" } };
test("a long simulation stops for an offer sheet, and on the last day before camp", async () => {
  const { x, l, foe, mine, theirs } = await summer();
  l.affiliate.schedule = [];
  // Camp looks at last season's table.
  l.history = [{ year: l.season, awards: [], standings: l.clubs.map((c) => ({ clubId: c.id })) }];
  // Late in the summer, so that only this sheet can come up
  l.date = x.addDays(x.summerDates(l.season).camp, -9);
  const eve = x.addDays(x.summerDates(l.season).camp, -1);
  const { league: n, note } = await x.advance(l, quiet, "phase");
  assert.equal(n.date, eve);
  assert.match(note, /Contracts & Cap → RFAs/);
  assert.match(note, /Advance → One day/);
  const { managedAdvance } = await import(f + "managedAdvance.mts");
  const stopped = await managedAdvance(n, quiet, "week");
  assert.equal(stopped.league.date, eve);
  assert.equal(stopped.note, x.lastCall(n));
  assert.ok(!stopped.note.includes(theirs.name));
  const next = await managedAdvance(n, quiet, "day");
  assert.equal(next.league.date, x.summerDates(n.season).camp);
  assert.notEqual(next.league.players[mine.id].clubId, n.user);
  assert.equal(x.lastCall(next.league), "");
  assert.ok(note.includes(mine.name), note);
  // The next step goes on.
  assert.equal((await x.advance(n, quiet, "phase")).league.phase, "Training camp");

  const sheet = {
    id: "o1",
    playerId: mine.id,
    from: l.user,
    to: foe.id,
    salary: l.config.cap * 0.05,
    years: 3,
    until: x.addDays(l.date, 7),
    picks: [],
  };
  assert.deepEqual(
    x.waiting({ ...l, sheets: [sheet] }).map((w) => w.id),
    ["o1"],
  );
  assert.deepEqual(x.waiting({ ...l, sheets: [{ ...sheet, from: foe.id }] }), []);
  // One the user knows about does not stop the calendar every day.
  l.sheets = [sheet];
  assert.ok((await x.advance(l, quiet, "week")).league.date > x.addDays(l.date, 5));
});

test("a number that rounds to zero has no minus sign", async () => {
  const { num } = await import(f + "records.mts");
  assert.deepEqual(
    [num(-0.04, 1), num(-0.4), num(-0.06, 1), num(0, 1)],
    ["0.0", "0", "-0.1", "0.0"],
  );
});

test("CPU awards leave room for a second goalie after buyouts, without refusing binding awards", async () => {
  const { x, l, foe, theirs } = await summer();
  l.date = x.summerDates(l.season).hearings;
  const backup = x.roster(l, foe.id).find((p) => p.position === "G");
  backup.status = "minors";
  assert.equal(x.lineupVacancies([...x.roster(l, foe.id), theirs]), 1);
  const amount = 8000000;
  const charge = x.payroll(l, foe.id).space - amount - l.config.minimum;
  assert.ok(charge > 0);
  const decide = (salary, extra, age = 26, filedBy = "player") => {
    const n = structuredClone(l);
    n.players[theirs.id].birth = n.season - age + "-01-01";
    n.dead.push({ clubId: foe.id, playerId: "former", amount: charge + extra, years: 2 });
    n.hearings.push({
      ...(filedBy && { filedBy }),
      playerId: theirs.id,
      clubId: foe.id,
      date: n.date,
      club: salary,
      player: salary,
    });
    x.restrictedDay(n);
    assert.equal(n.dead.at(-1).amount, charge + extra);
    assert.equal(n.hearings.length, 0);
    return n;
  };
  const tooTight = decide(amount, 25000);
  assert.equal(tooTight.players[theirs.id].status, "free");
  assert.equal(tooTight.players[theirs.id].contract, null);
  assert.ok(tooTight.moves.some((m) => m.kind === "Arbitration" && m.text.includes(theirs.name)));
  const fits = decide(amount, 0);
  assert.equal(fits.players[theirs.id].contract.salary, amount);
  assert.equal(x.payroll(fits, foe.id).space, l.config.minimum);
  for (const league of [fits, tooTight]) {
    const opening = x.checkLeague(JSON.parse(JSON.stringify(league)));
    opening.season++;
    opening.phase = "Regular season";
    opening.date = x.seasonDates(opening.season).open;
    const dead = structuredClone(opening.dead);
    x.fitCap(opening, foe.id);
    const cap = x.payroll(opening, foe.id);
    assert.ok(cap.space >= 0);
    assert.equal(cap.floorShortfall, 0);
    assert.equal(x.shortOf(x.roster(opening, foe.id)), null);
    assert.deepEqual(opening.dead, dead);
  }
  for (const [age, by, years] of [
    [23, "player", 2],
    [26, "club", 1],
    [26, null, 1],
  ]) {
    const signed = decide(amount, 25000, age, by).players[theirs.id].contract;
    assert.equal(signed.salary, amount);
    assert.equal(signed.years, years);
  }
  const binding = decide(3000000, 5025000);
  assert.equal(binding.players[theirs.id].contract.salary, 3000000);
});

test("Calendar: a two-year player award stays paid while the CPU clears summer space", async () => {
  const { x, l, foe, theirs } = await summer();
  const date = x.summerDates(l.season).hearings;
  l.affiliate.schedule = [];
  l.date = x.addDays(date, -1);
  const salary = 8000000;
  const original = x.payroll(l, foe.id).space - salary + 2000000;
  l.dead.push({ clubId: foe.id, playerId: "former", amount: original, years: 2 });
  l.hearings.push({
    playerId: theirs.id,
    clubId: foe.id,
    club: salary,
    player: salary,
    date,
    filedBy: "player",
  });
  const start = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(start.hearings[0].filedBy, "player");
  const { league: n } = await x.advance(start, quiet, "day");
  assert.equal(n.date, date);
  assert.equal(n.players[theirs.id].contract.salary, salary);
  assert.equal(n.players[theirs.id].contract.years, 2);
  assert.equal(n.players[theirs.id].clubId, foe.id);
  assert.equal(n.dead[0].amount, original);
  assert.ok(x.payroll(n, foe.id).space >= 0);
  assert.equal(x.shortOf(x.roster(n, foe.id)), null);
  assert.equal(n.hearings.length, 0);
  assert.equal(
    n.moves.filter((m) => m.kind === "Arbitration" && m.text.includes(theirs.name)).length,
    1,
  );
});
