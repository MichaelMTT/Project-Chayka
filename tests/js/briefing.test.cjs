const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["agenda", "briefing", "core", "create", "promises", "season"].map(
        (n) => import(`${sim}franchise/${n}.mts`),
      ),
    )),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const entries = ({ items, overflow }) => [...items, ...overflow];
const source = (file) => fs.readFileSync(path.join(__dirname, sim, file), "utf8");
const strings = (file, name) =>
  [
    ...source(file)
      .match(new RegExp(`${name} = \\[([^\\]]+)\\]`))[1]
      .matchAll(/"([^"]+)"/g),
  ].map((m) => m[1]);
function checkLink(l, item) {
  if ("question" in item) {
    assert.match(source("pages/Inbox.tsx"), /<Answer l=\{l\} q=\{item.question\}/);
    return;
  }
  const s = item.about;
  if (s.kind === "player") {
    assert.ok(l.players[s.id]);
    assert.match(source("pages/PlayerPage.tsx"), /<Talks /);
    return;
  }
  assert.ok(strings("ui/store.ts", "pages").includes(s.page));
  assert.ok(strings(`pages/${s.page}.tsx`, "tabs").includes(s.tab));
}
const offer = (l, player, id, date) => ({
  id,
  date,
  clubs: [l.clubs.find((c) => c.id !== l.user).id, l.user],
  players: [[], [player.id]],
  picks: [[], []],
});

test("briefing orders by day, loss, rating and id, with both edges and no career changes", async () => {
  const x = await load(),
    l = small(x);
  const dates = x.seasonDates(l.season);
  l.date = x.addDays(dates.deadline, -7);
  const own = x
    .roster(l, l.user)
    .sort((a, b) => x.quality(b) - x.quality(a) || a.id.localeCompare(b.id));
  const top = own[0],
    low = own.at(-1);
  assert.ok(x.quality(top) > x.quality(low));
  const date = (n) => x.addDays(l.date, n);
  l.offers = [
    offer(l, low, "past", date(-7)),
    offer(l, top, "cheap", date(2)),
    offer(l, low, "today", date(-6)),
    offer(l, low, "lower", date(-5)),
    offer(l, top, "b", date(-5)),
    offer(l, top, "a", date(-5)),
  ];
  top.promise = { kind: "minutes", clubId: l.user, season: l.season, warned: date(-20), log: [] };
  const before = structuredClone(l);
  const week = x.briefing(l);
  assert.equal(week.items.length, 3);
  assert.equal(week.more, 3);
  assert.deepEqual(
    entries(week).map((item) => item.id),
    ["offer-today", "offer-a", "offer-b", "offer-lower", `promise-${top.id}`, "deadline"],
  );
  assert.deepEqual(
    entries(week).map((item) => item.until),
    [date(0), date(1), date(1), date(1), date(1), date(7)],
  );
  assert.equal(week.overflow[1].reason, x.promiseHelp(top.promise));
  entries(week).forEach((item) => checkLink(l, item));
  assert.deepEqual(l, before);
  assert.equal(l.rng, before.rng);
  assert.deepEqual(x.briefing(l), week);
  l.config.tradeDeadline = false;
  assert.ok(!entries(x.briefing(l)).some((item) => item.id === "deadline"));
  l.offers = [];
  delete top.promise;
  const quiet = x.briefing(l);
  assert.equal(quiet.more, 0);
  assert.deepEqual(quiet.items, []);
  assert.equal(quiet.next.date, dates.close);
});

test("briefing groups contracts and draft rights and only lists bids with a user offer", async () => {
  const x = await load(),
    l = small(x);
  const dates = x.seasonDates(l.season);
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  const own = x
    .roster(l, l.user)
    .sort((a, b) => x.quality(b) - x.quality(a) || a.id.localeCompare(b.id));
  const [a, b, c, extended] = own;
  for (const p of Object.values(l.players))
    if (p.clubId === l.user && p.contract) p.contract.years = 2;
  for (const p of [a, b, c, extended]) p.contract.years = 1;
  extended.contract.next = { salary: extended.contract.salary, years: 2 };
  l.phase = "Draft";
  l.date = x.addDays(dates.market, -2);
  const [contracts] = x.briefing(l).items;
  assert.equal(contracts.name, "3 expiring contracts");
  assert.equal(contracts.until, x.addDays(dates.market, -1));
  assert.equal(contracts.reason, `Extend ${a.name}, ${b.name} before free agency opens.`);
  checkLink(l, contracts);

  l.phase = "Free agency";
  l.date = x.addDays(dates.camp, -2);
  for (const p of x.roster(l, l.user, "rights")) p.clubId = foe;
  for (const p of [a, b, c])
    Object.assign(p, {
      status: "rights",
      contract: null,
      birth: `${l.season - 22}-01-01`,
      drafted: { clubId: p === b ? foe : l.user },
      firstDeal: false,
      career: [],
      minors: [],
    });
  c.birth = `${l.season - 19}-01-01`;
  const free = x.roster(l, null, "free").slice(0, 2);
  assert.equal(free.length, 2);
  l.bids = free.map((p) => ({
    playerId: p.id,
    clubId: foe,
    until: dates.camp,
    salary: 1e6,
    years: 1,
  }));
  l.talks[free[0].id] = { on: l.date, until: l.date, rounds: 1 };
  const list = entries(x.briefing(l));
  assert.deepEqual(list.map((item) => item.id).sort(), [`bid-${free[0].id}`, "rights"]);
  const rights = list.find((item) => item.id === "rights");
  assert.equal(rights.name, "Rights ending for 2 unsigned picks");
  assert.equal(rights.until, x.addDays(dates.camp, -1));
  assert.equal(rights.reason, `Sign ${a.name}, ${b.name} to keep their rights.`);
  list.forEach((item) => checkLink(l, item));
});

test("every question in 30 days of a small career is shown or counted before it expires", async (t) => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  l.phase = "Free agency";
  l.schedule = [];
  l.date = x.seasonDates(l.season).market;
  const start = l.date;
  const [a, b, c] = x.roster(l, l.user);
  const foe = l.clubs.find((club) => club.id !== l.user).id;
  for (const p of [a, b]) Object.assign(p, { status: "rights", contract: null, firstDeal: true });
  l.sheets = [
    {
      id: "s",
      playerId: a.id,
      from: l.user,
      to: foe,
      until: x.addDays(start, 7),
      salary: 3e6,
      years: 2,
      picks: [],
    },
  ];
  l.hearings = [
    {
      playerId: b.id,
      clubId: l.user,
      date: start,
      club: 1e6,
      player: 3e6,
      award: { salary: 2e6, years: 2 },
    },
  ];
  l.offers = ["a", "b", "c"].map((id) => offer(l, c, id, start));
  const initial = x.briefing(l);
  assert.equal(initial.more, 2);
  assert.equal(x.questions(l).length, 5);
  const seen = new Map();
  for (let day = 0; day <= 30; day++) {
    assert.equal(l.date, x.addDays(start, day));
    const week = x.briefing(l);
    assert.equal(week.more, week.overflow.length);
    const shown = entries(week).flatMap((item) => ("question" in item ? [item.question] : []));
    const key = (q) => `${q.kind}-${q.id}`;
    const open = x.questions(l);
    assert.deepEqual(shown.map(key).sort(), open.map(key).sort());
    shown.forEach((q) => seen.set(key(q), q.kind));
    if (day < 30) l = (await x.advance(l, quickEngine, "day")).league;
  }
  assert.deepEqual([...new Set(seen.values())].sort(), ["award", "offer", "sheet"]);
  t.diagnostic(`${seen.size} distinct questions shown or counted in 30 days`);
  assert.ok(!x.questions(l).some((q) => q.id === "s" || q.id === `award-${b.id}`));
  assert.ok(l.offers.every((d) => d.date > start));
});
