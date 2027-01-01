// J24: captains and alternates, who suits the letter, and what it does to the room.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "leaders", "morale", "storage", "subjects", "upgrade"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, seed = 12) => x.createLeague({ ...x.defaultConfig(), seed });
const says = (x, l, p, label) => x.moraleReasons(l, p).find((r) => r.label === label)?.by ?? 0;
/** A league in its season in which every club has its letters */
const started = (x, seed) => {
  const l = league(x, seed);
  l.phase = "Regular season";
  l.date = "2026-11-02";
  x.settleLeaders(l);
  return l;
};
const mine = (x, l) => x.leadersOf(l, x.clubOf(l, l.user));

test("every club gets a captain and two alternates, never a goalie, and the user hears of it", async () => {
  const x = await load(),
    l = started(x);
  for (const c of l.clubs) {
    const { captain, alternates } = x.leadersOf(l, c);
    assert.equal(alternates.length, 2);
    assert.equal(new Set([captain, ...alternates]).size, 3);
    for (const id of [captain, ...alternates]) {
      assert.equal(l.players[id].clubId, c.id);
      assert.notEqual(l.players[id].position, "G");
    }
    // The staff choose the best of those they may choose.
    const best = x.leadership(l, l.players[captain]).score;
    for (const p of x.roster(l, c.id))
      if (p.position !== "G") assert.ok(x.leadership(l, p).score <= best);
  }
  const told = l.news.find((n) => n.title === "Your staff named a captain");
  assert.deepEqual(x.subjectOf(l, told).tab, "Captains");
  assert.equal(x.letterOf(l, l.players[mine(x, l).captain]), "C");
  // Nothing changes while everybody stays.
  const before = JSON.stringify(l.clubs.map((c) => c.leaders));
  l.date = "2026-11-09";
  x.settleLeaders(l);
  assert.equal(JSON.stringify(l.clubs.map((c) => c.leaders)), before);
});

test("leadership says why, and grows with age, years here and a place in the team", async () => {
  const x = await load(),
    l = league(x);
  const p = x.roster(l, l.user).find((q) => q.position === "C");
  const at = (age, seasons) => {
    p.birth = `${+l.date.slice(0, 4) - age}-01-01`;
    p.career = Array.from({ length: seasons }, (_, i) => ({ season: 2010 + i, clubId: l.user }));
    return x.leadership(l, p);
  };
  assert.ok(at(31, 6).score > at(31, 0).score);
  assert.ok(at(31, 0).score > at(21, 0).score);
  const { score, why } = at(31, 3);
  assert.equal(
    score,
    why.reduce((n, w) => n + w.by, 0),
  );
  assert.ok(why.some((w) => w.label === "3 full seasons here"));
});

test("taking the C away hurts that player and fades, and the same day costs nothing", async () => {
  const x = await load();
  let l = started(x);
  const { captain: old, alternates } = mine(x, l);
  l.date = "2026-11-10";
  l = x.nameCaptain(l, alternates[0]);
  assert.equal(mine(x, l).captain, alternates[0]);
  assert.ok(!mine(x, l).alternates.includes(alternates[0]));
  const lost = says(x, l, l.players[old], "Lost the captaincy");
  assert.ok(lost < 0);
  // Naming someone else once more on the same day is a change of mind.
  const again = x.nameCaptain(l, alternates[1]);
  assert.equal(says(x, again, again.players[alternates[0]], "Lost the captaincy"), 0);
  const back = x.nameCaptain(l, old);
  assert.equal(says(x, back, back.players[old], "Lost the captaincy"), 0);
  assert.ok(says(x, back, back.players[old], "Wears the C") > 0);
  l.date = "2026-12-10";
  assert.ok(says(x, l, l.players[old], "Lost the captaincy") > lost);
  l.date = x.addDays("2026-11-10", x.FADES);
  assert.equal(says(x, l, l.players[old], "Lost the captaincy"), 0);
  x.settleLeaders(l);
  assert.equal(x.clubOf(l, l.user).leaders.lost, undefined);
});

test("an injured captain keeps the C and nobody minds", async () => {
  const x = await load(),
    l = started(x);
  const { captain, alternates } = mine(x, l);
  l.players[captain].injury = { description: "Knee", until: "2027-02-01" };
  l.date = "2026-11-09";
  x.settleLeaders(l);
  assert.equal(mine(x, l).captain, captain);
  assert.equal(says(x, l, l.players[captain], "Lost the captaincy"), 0);
  assert.equal(says(x, l, l.players[alternates[0]], "The captain is gone"), 0);
});

test("a captain who is traded leaves a mark once, and the staff fill in after two weeks", async () => {
  const x = await load(),
    l = started(x);
  const { captain, alternates } = mine(x, l),
    p = l.players[captain],
    other = l.clubs.find((c) => c.id !== l.user).id;
  p.clubId = other;
  // The letter is gone at once, before anybody settles anything.
  assert.equal(mine(x, l).captain, null);
  assert.equal(x.letterOf(l, p), null);
  l.date = "2026-11-09";
  x.settleLeaders(l);
  const first = says(x, l, l.players[alternates[0]], "The captain is gone");
  assert.ok(first < 0);
  assert.equal(l.news.filter((n) => n.title === "You have no captain").length, 1);
  l.date = "2026-11-16";
  x.settleLeaders(l);
  assert.equal(mine(x, l).captain, null);
  assert.ok(says(x, l, l.players[alternates[0]], "The captain is gone") >= first);
  l.date = "2026-11-23";
  x.settleLeaders(l);
  assert.ok(mine(x, l).captain);
  assert.equal(l.news.filter((n) => n.title === "You have no captain").length, 1);
  // The player starts afresh elsewhere.
  assert.equal(says(x, l, p, "The captain is gone"), 0);
  assert.equal(says(x, l, p, "Lost the captaincy"), 0);
});

test("the user can go without a captain, and with one alternate", async () => {
  const x = await load();
  let l = started(x);
  l = x.toggleAlternate(l, mine(x, l).alternates[0]);
  l = x.nameCaptain(l, null);
  for (const day of ["2026-11-09", "2026-11-30", "2027-01-04"]) {
    l.date = day;
    x.settleLeaders(l);
  }
  assert.equal(mine(x, l).captain, null);
  assert.equal(mine(x, l).alternates.length, 1);
  l = x.nameSuggested(x.nameCaptain(l, mine(x, l).alternates[0]));
  assert.equal(mine(x, l).alternates.length, 2);
});

test("letters only go to skaters of the club", async () => {
  const x = await load(),
    l = started(x);
  const goalie = x.roster(l, l.user).find((p) => p.position === "G"),
    foe = x.roster(l, l.clubs.find((c) => c.id !== l.user).id).find((p) => p.position === "C");
  const third = x.roster(l, l.user).find((p) => p.position !== "G" && !x.letterOf(l, p));
  for (const p of [goalie, foe]) {
    assert.throws(() => x.nameCaptain(l, p.id), /skater on your roster/);
    assert.throws(() => x.toggleAlternate(l, p.id), /skater on your roster/);
  }
  assert.throws(() => x.toggleAlternate(l, third.id), /two alternates/);
  assert.throws(() => x.toggleAlternate(l, mine(x, l).captain), /captain/);
});

test("strong leaders take the edge off losing and help the young, and no leaders do the opposite", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user);
  // Everyone has played, and the user's club has lost every game.
  l.date = "2026-12-14";
  for (const g of l.schedule)
    if (g.date < l.date)
      g.result = {
        score: g.home === l.user ? [0, 2] : [2, 0],
        finish: "REG",
        shots: [9, 9],
        goals: [],
      };
  const p = x.roster(l, l.user).find((q) => q.position.endsWith("D") && !x.letterOf(l, q));
  p.birth = "2006-01-01";
  const label = "The leaders keep the room together";
  // The best leaders there could be
  const { captain, alternates } = mine(x, l);
  for (const id of [captain, ...alternates]) {
    l.players[id].birth = "1995-01-01";
    l.players[id].career = Array.from({ length: 8 }, (_, i) => ({ season: i, clubId: l.user }));
  }
  assert.ok(x.leadOf(l, club) > 0);
  assert.ok(says(x, l, p, "The club is losing") < 0);
  assert.ok(says(x, l, p, label) > 0);
  assert.ok(says(x, l, p, label) < -says(x, l, p, "The club is losing"));
  assert.ok(says(x, l, p, "Learns from the leaders") > 0);
  club.leaders = { captain: null, alternates: [] };
  assert.equal(says(x, l, p, label), 0);
  assert.ok(says(x, l, p, "Nobody keeps the room together") < 0);
  // A club that has not named anyone yet, or just lost its captain, is not judged for it.
  club.leaders = { alternates: [] };
  assert.equal(x.leadOf(l, club), 0);
  delete club.leaders;
  assert.equal(x.leadOf(l, club), 0);
});

test("careers without letters open, and damaged letters are refused", async () => {
  const x = await load(),
    l = league(x);
  assert.equal(l.clubs[0].leaders, undefined);
  x.checkLeague(structuredClone(l));
  const n = started(x);
  x.checkLeague(structuredClone(n));
  assert.deepEqual(x.upgrade(structuredClone(n)), n);
  for (const bad of [
    null,
    [],
    { captain: 5, alternates: [] },
    { alternates: ["a", "a"] },
    { alternates: ["a", "b", "c"] },
    { captain: "a", alternates: ["a"] },
    { alternates: [], since: "soon" },
    { alternates: [], since: "2090-01-01" },
    { alternates: [], lost: { a: 3 } },
    { alternates: [], left: { id: "a" } },
  ]) {
    const c = structuredClone(n);
    c.clubs[3].leaders = bad;
    assert.throws(() => x.checkLeague(c), /captains are damaged/, JSON.stringify(bad));
  }
});

test("the supplied opening keeps an explicit vacancy and three observed alternates through settlement and reload", async () => {
  const x = await load(),
    l = league(x);
  const { openingCaptains } = await import(f + "openingCaptains.mts");
  const club = x.clubOf(l, l.user),
    skaters = x.roster(l, l.user).filter((p) => p.position !== "G");
  const names = ["Lucas Raymond", "Moritz Seider", "Alex DeBrincat"];
  const ids = skaters.slice(0, 3).map((p, i) => {
    p.real = true;
    p.name = names[i];
    return p.id;
  });
  const oldShort = club.short;
  club.short = "DET";
  delete club.leaders;
  openingCaptains(l);
  club.short = oldShort;
  assert.deepEqual(club.leaders, { captain: null, alternates: ids });
  l.phase = "Regular season";
  x.settleLeaders(l);
  const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(mine(x, restored), { captain: null, alternates: ids });
  assert.throws(() => x.toggleAlternate(restored, skaters[3].id), /three alternates/);
  assert.throws(() => x.nameCaptain(restored, skaters[3].id), /Take an A/);
  assert.equal(mine(x, x.nameCaptain(restored, ids[0])).alternates.length, 2);
  const advice = mine(x, x.nameSuggested(restored));
  assert.ok(ids.includes(advice.captain));
  assert.equal(advice.alternates.length, 2);
});
test("opening letters do not guess between namesakes or override saved choices", async () => {
  const x = await load(),
    l = league(x);
  const { openingCaptains } = await import(f + "openingCaptains.mts");
  const club = x.clubOf(l, l.user),
    skaters = x.roster(l, l.user).filter((p) => p.position !== "G");
  club.short = "BOS";
  delete club.leaders;
  ["David Pastrnak", "Charlie McAvoy", "Charlie McAvoy", "Hampus Lindholm"].forEach((name, i) =>
    Object.assign(skaters[i], { name, real: true }),
  );
  openingCaptains(l);
  assert.deepEqual(club.leaders, { captain: skaters[0].id, alternates: [skaters[3].id] });
  club.leaders = { captain: null, alternates: [] };
  openingCaptains(l);
  assert.deepEqual(club.leaders, { captain: null, alternates: [] });
});

test("leadership tenure changes the existing room effect once and keeps player personality intact", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user),
    { captain, alternates } = mine(x, l),
    players = [captain, ...alternates].map((id) => l.players[id]);
  const dates = (days) =>
    Object.fromEntries(players.map(({ id }) => [id, x.addDays(l.date, -days)]));
  const profiles = players.map((p) => x.leadership(l, p));
  const values = [0, 365, 730, 1095].map((days) => {
    club.leaders.tenure = dates(days);
    return x.leadOf(l, club);
  });
  assert.ok(values[0] < values[1] && values[1] < values[2]);
  assert.ok(values[1] - values[0] <= 0.040001);
  assert.ok(values[2] - values[1] <= 0.040001);
  assert.equal(values[2], values[3]);
  assert.deepEqual(
    players.map((p) => x.leadership(l, p)),
    profiles,
  );
  assert.equal(says(x, l, players[0], "Wears the C"), 5);
  assert.equal(says(x, l, players[1], "Wears an A"), 3);

  club.leaders.alternates = [captain, ...alternates, alternates[0]];
  assert.equal(x.leadOf(l, club), values[3]);
});

test("a promoted alternate keeps room tenure, while a removed and reappointed alternate starts anew", async () => {
  const x = await load();
  let l = started(x);
  const {
    captain,
    alternates: [promoted, removed],
  } = mine(x, l);
  const current = () => x.clubOf(l, l.user).leaders;
  const firstDate = l.date;
  l.date = "2027-01-14";
  l = x.nameCaptain(l, promoted);
  assert.equal(current().since, l.date);
  assert.equal(current().tenure[promoted], firstDate);
  assert.equal(current().tenure[captain], undefined);
  assert.equal(current().tenure[removed], firstDate);
  l = x.toggleAlternate(l, removed);
  assert.equal(current().tenure[removed], undefined);
  l = x.toggleAlternate(l, removed);
  assert.equal(current().tenure[removed], l.date);
  const restored = x.upgrade(JSON.parse(JSON.stringify(l)));
  x.checkLeague(restored);
  assert.deepEqual(x.clubOf(restored, restored.user).leaders, current());
  assert.equal(
    x.roomOf(restored, x.clubOf(restored, restored.user)),
    x.roomOf(l, x.clubOf(l, l.user)),
  );
});

test("settlement preserves a legacy captain's known start and drops departed alternates", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user),
    {
      captain,
      alternates: [departed, continuing],
    } = mine(x, l);
  delete club.leaders.tenure;
  club.leaders.since = "2025-11-02";
  x.checkLeague(x.upgrade(structuredClone(l)));
  l.players[departed].clubId = l.clubs.find((c) => c.id !== l.user).id;
  l.date = "2026-11-09";
  x.settleLeaders(l);
  assert.equal(club.leaders.tenure[captain], "2025-11-02");
  assert.equal(club.leaders.tenure[continuing], l.date);
  assert.equal(club.leaders.tenure[departed], undefined);
  const damaged = structuredClone(l);
  damaged.clubs.find((c) => c.id === l.user).leaders.tenure[captain] = "2025-02-31";
  assert.throws(() => x.checkLeague(damaged), /captains are damaged/);
});
test("a weekend loan ends service even after a save and recall before settlement", async () => {
  const x = await load(),
    { callUp, sendDown } = await import(f + "market.mts");
  for (const role of ["C", "A"]) {
    let l = started(x);
    const { captain, alternates } = mine(x, l);
    const id = role === "C" ? captain : alternates[0];
    l.date = "2026-11-06";
    const p = l.players[id];
    p.contract.entry = true;
    l.config.nhlRules = false;
    assert.equal(x.letterOf(l, p), role);
    l = sendDown(l, id);
    assert.equal(l.players[id].status, "minors");
    l = x.checkLeague(JSON.parse(JSON.stringify(l)));
    l.date = "2026-11-08";
    l = callUp(l, id);
    assert.equal(x.letterOf(l, l.players[id]), null);
    assert.notEqual(mine(x, l).captain, id);
    assert.ok(!mine(x, l).alternates.includes(id));
    if (role === "C") {
      l = x.toggleAlternate(l, alternates[1]);
      assert.equal(x.letterOf(l, l.players[id]), null);
    }
    l = role === "C" ? x.nameCaptain(l, id) : x.toggleAlternate(l, id);
    assert.equal(x.letterOf(l, l.players[id]), role);
    assert.equal(x.clubOf(l, l.user).leaders.tenure[id], l.date);
    x.checkLeague(l);
  }
});
