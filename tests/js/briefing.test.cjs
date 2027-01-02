const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["agenda", "briefing", "core", "create", "market", "promises", "season"].map(
        (n) => import(`${sim}franchise/${n}.mts`),
      ),
    )),
  );
let map;
test.before(async () => (map = await import(`${sim}ui/pages.mts`)));
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const entries = ({ items, overflow }) => [...items, ...overflow];
const source = (file) => fs.readFileSync(path.join(__dirname, sim, file), "utf8");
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
  assert.ok(map.pages.includes(s.page));
  assert.ok(map.tabsOf[s.page].includes(s.tab));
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
  assert.equal(week.more, 4);
  assert.deepEqual(
    entries(week).map((item) => item.id),
    [
      "offer-today",
      `promise-${top.id}`,
      "offer-a",
      "offer-b",
      "offer-lower",
      "offer-cheap",
      "deadline",
    ],
  );
  assert.deepEqual(
    entries(week).map((item) => item.until),
    [date(0), date(0), date(1), date(1), date(1), date(7), date(7)],
  );
  assert.equal(week.items[1].reason, "Breaking the promise hurts trust.");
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
  assert.equal(
    contracts.reason,
    `Extend ${a.name}, ${b.name} and 1 more before free agency opens.`,
  );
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

test("briefing covers everyone released from the user's rights at camp", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  const { camp } = x.seasonDates(l.season);
  const last = x.addDays(camp, -1);
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  l.phase = "Free agency";
  l.date = x.addDays(camp, -7);
  l.schedule = [];
  l.affiliate.schedule = [];
  l.history = [
    { year: l.season, awards: [], standings: l.clubs.map(({ id }) => ({ clubId: id })) },
  ];
  for (const p of x.roster(l, l.user, "rights")) p.clubId = foe;
  const [a, b, pick, undrafted, young] = x
    .roster(l, l.user)
    .sort((p, q) => x.quality(q) - x.quality(p) || p.id.localeCompare(q.id));
  for (const p of [a, b, pick, undrafted, young]) {
    Object.assign(p, {
      status: "rights",
      contract: null,
      birth:
        p === undrafted
          ? `${l.season - 26}-01-01`
          : `${l.season + 1 - (p === young ? 21 : 22)}-09-20`,
      drafted: p === undrafted ? undefined : { clubId: l.user },
      firstDeal: p === a || p === b ? { age: 19, season: l.season - 2 } : undefined,
      career: [],
      minors: [],
    });
  }
  const pending = structuredClone(l);
  const first = entries(x.briefing(l));
  const seen = new Set();
  while (l.date < camp) {
    for (const item of entries(x.briefing(l)).filter((item) => item.until === last))
      for (const p of x.roster(l, l.user, "rights"))
        if (item.reason.includes(p.name)) seen.add(p.id);
    const ownRights = x.roster(l, l.user, "rights");
    const tomorrow = x.addDays(l.date, 1);
    l = (await x.advance(l, quickEngine, "day")).league;
    assert.equal(l.date, tomorrow);
    if (tomorrow === camp) {
      const released = ownRights.filter((p) => l.players[p.id].clubId !== l.user);
      assert.deepEqual(
        released.map((p) => p.id).sort(),
        [a, b, pick, undrafted].map((p) => p.id).sort(),
      );
      assert.deepEqual([...seen].sort(), released.map((p) => p.id).sort());
    }
  }
  assert.equal(l.phase, "Training camp");
  const restricted = first.find((item) => item.button === "Open restricted");
  assert.equal(restricted.name, "2 restricted free agents to sign");
  assert.equal(restricted.reason, `Sign ${a.name}, ${b.name} before camp, or lose their rights.`);
  checkLink(l, restricted);
  const rights = first.find((item) => item.id === "rights");
  assert.equal(rights.name, "Rights ending for 2 unsigned players");
  assert.equal(rights.reason, `Sign ${pick.name}, ${undrafted.name} to keep their rights.`);
  checkLink(l, rights);

  pending.date = last;
  pending.sheets = [
    {
      id: "sheet",
      playerId: a.id,
      from: l.user,
      to: foe,
      until: camp,
      salary: 3e6,
      years: 2,
      picks: [],
    },
  ];
  pending.hearings = [
    { playerId: b.id, clubId: l.user, date: x.addDays(last, -1), award: { salary: 2e6, years: 1 } },
  ];
  const items = entries(x.briefing(pending));
  assert.deepEqual(items.flatMap((item) => item.question?.kind ?? []).sort(), ["award", "sheet"]);
  assert.ok(!items.some((item) => item.button === "Open restricted"));
});

test("trade offer questions and Calendar follow the trade deadline", async () => {
  const x = await load(),
    l = small(x);
  const { deadline, market } = x.seasonDates(l.season);
  const player = x.roster(l, l.user)[0];
  const deal = offer(l, player, "deadline-offer", x.addDays(deadline, -2));
  const expires = x.addDays(deal.date, 6);
  l.offers = [deal];
  const calendarDay = () => x.agenda(l).find((e) => e.short === "Trade offer").date;
  const deadlinePassed = (d) => x.judge(l, d).problems.includes("The trade deadline has passed.");
  for (const enabled of [true, false]) {
    l.config.tradeDeadline = enabled;
    const last = enabled ? deadline : expires;
    for (let offset = -2; offset <= 4; offset++) {
      l.date = x.addDays(deadline, offset);
      assert.equal(deadlinePassed(deal), enabled && offset > 0);
      assert.deepEqual(
        x.questions(l).map((q) => q.until),
        deadlinePassed(deal) ? [] : [last],
      );
      assert.equal(calendarDay(), last);
    }
    l.date = x.addDays(expires, 1);
    assert.deepEqual(x.questions(l), []);
    assert.deepEqual(l.offers, [deal]);
  }
  l.config.tradeDeadline = true;
  l.date = x.addDays(deadline, -1);
  deal.date = x.addDays(deadline, -7);
  assert.equal(x.questions(l)[0].until, l.date);
  assert.equal(calendarDay(), l.date);

  l.phase = "Free agency";
  l.date = market;
  deal.date = market;
  assert.ok(!deadlinePassed(deal));
  assert.equal(x.questions(l)[0].until, x.addDays(market, 6));
  assert.equal(calendarDay(), x.addDays(market, 6));
});

test("a warned promise still stands on the briefing day and breaks next morning", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  l.schedule = [];
  l.affiliate.schedule = [];
  let warned = `${l.season + 1}-02-01`;
  while (new Date(warned).getUTCDay() !== 1) warned = x.addDays(warned, 1);
  const p = x.roster(l, l.user).find((p) => p.position !== "G");
  p.promise = { kind: "minutes", clubId: l.user, season: l.season, warned, log: Array(5).fill(0) };
  const monday = x.lastDay(p.promise);
  l.date = x.addDays(monday, -2);
  const item = entries(x.briefing(l)).find((item) => item.id === `promise-${p.id}`);
  assert.equal(x.agenda(l).find((e) => e.short === "Promise").date, monday);
  l = (await x.advance(l, quickEngine, "day")).league;
  assert.ok(l.players[p.id].promise);
  assert.equal(l.players[p.id].letDown, undefined);
  assert.equal(l.date, item.until);
  l = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(l.date, x.addDays(item.until, 1));
  assert.equal(l.players[p.id].promise, undefined);
  assert.deepEqual(l.players[p.id].letDown, { clubId: l.user, season: l.season });
});

const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
async function briefingServer() {
  const { createServer } = await import("vite");
  return createServer({
    root: path.join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
}

test("J29.6 Home and Inbox show how to keep a promise when its coach post is empty", async () => {
  const server = await briefingServer();
  try {
    const [{ HomeInbox, Inbox }, { useFranchise }, x] = await Promise.all([
      server.ssrLoadModule("/src/renderer/sim/pages/Inbox.tsx"),
      server.ssrLoadModule("/src/renderer/sim/ui/store.ts"),
      load(),
    ]);
    const tab = useFranchise.getInitialState().tab;
    const previous = tab.Inbox;
    tab.Inbox = "Decisions";
    try {
      const l = small(x);
      l.news = [];
      const [skater] = x.roster(l, l.user);
      const goalie = x.roster(l, l.user).find((p) => p.position === "G");
      l.staff = l.staff.filter(
        (s) => s.clubId !== l.user || !["Assistant coach", "Goalie coach"].includes(s.role),
      );
      for (const [p, kind, role] of [
        [skater, "minutes", "assistant coach"],
        [goalie, "starts", "goalie coach"],
      ]) {
        p.promise = {
          kind,
          clubId: l.user,
          season: l.season,
          warned: x.addDays(l.date, -20),
          log: [],
        };
        const expected = `<p class="fx-muted fx-counsel">You have no ${role} to ask. ${x.promiseHelp(p.promise)}</p>`;
        for (const Page of [HomeInbox, Inbox])
          assert.ok(renderToStaticMarkup(createElement(Page, { l })).includes(expected), expected);
      }
    } finally {
      tab.Inbox = previous;
    }
  } finally {
    await server.close();
  }
});

test("briefing only counts extensions that can be discussed before the market opens", async () => {
  const x = await load(),
    l = small(x);
  const { market } = x.seasonDates(l.season);
  const last = x.addDays(market, -1);
  l.phase = "Draft";
  l.date = x.addDays(market, -5);
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && p.contract);
  const [request, blocked, reopens] = own;
  for (const p of own) p.contract.years = 2;
  for (const p of [request, blocked, reopens]) p.contract.years = 1;
  request.request = { date: l.date, reason: "Wants a trade" };
  l.talks[blocked.id] = { until: market, rounds: 1 };
  l.talks[reopens.id] = { until: last, rounds: 1 };
  assert.match(x.canTalk(l, reopens, l.user), /^Talks are off/);
  const closing = { ...l, date: last };
  assert.match(x.canTalk(closing, request, l.user), /asked for a trade/);
  assert.match(x.canTalk(closing, blocked, l.user), /^Talks are off/);
  assert.equal(x.canTalk(closing, reopens, l.user), null);
  const contracts = () => entries(x.briefing(l)).find((item) => item.id === "contracts");
  assert.equal(contracts().name, "1 expiring contract");
  assert.equal(contracts().until, last);
  assert.equal(contracts().reason, `Extend ${reopens.name} before free agency opens.`);
  l.talks[reopens.id].until = x.addDays(market, 1);
  assert.equal(contracts(), undefined);
});

test("What is coming is dated, in order, and never also a decision of this week", async () => {
  const x = await load();
  const l = small(x);
  const start = structuredClone(l);
  for (const [phase, date] of [
    ["Training camp", l.date],
    ["Regular season", x.addDays(x.seasonDates(l.season).open, 40)],
    ["Free agency", x.addDays(x.seasonDates(l.season).market, 2)],
  ]) {
    const n = structuredClone(l);
    n.phase = phase;
    n.date = date;
    const list = x.ahead(n);
    const week = new Set(entries(x.briefing(n)).map((item) => item.id));
    assert.deepEqual(
      list.map((item) => item.until),
      list.map((item) => item.until).sort(),
    );
    for (const item of list) {
      assert.ok(item.until >= date && item.until <= x.addDays(date, 200), item.id);
      assert.ok(!week.has(item.id), item.id);
      checkLink(n, item);
    }
  }
  assert.deepEqual(l, start);
});

test("Coming up names a missing head coach, the deadline and expiring contracts", async () => {
  const x = await load();
  const l = small(x);
  l.phase = "Regular season";
  l.date = x.addDays(x.seasonDates(l.season).open, 100);
  l.staff = l.staff.filter((s) => s.clubId !== l.user || s.role !== "Head coach");
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && p.contract);
  own[0].contract.years = 1;
  delete own[0].contract.next;
  const ids = x.ahead(l).map((item) => item.id);
  for (const id of ["coach", "deadline", "contracts"]) assert.ok(ids.includes(id), id);
  l.date = x.addDays(x.seasonDates(l.season).deadline, 1);
  assert.ok(!x.ahead(l).some((item) => item.id === "deadline"));
});

test("Home separates a mandatory floor repair from the dated briefing on a day off", async () => {
  const server = await briefingServer();
  try {
    const { Home } = await server.ssrLoadModule("/src/renderer/sim/pages/Home.tsx");
    const render = (l) => renderToStaticMarkup(createElement(Home, { l }));
    const x = await load();
    const { quickEngine } = await import("../../scripts/quick.mjs");
    let l = x.createLeague({
      ...x.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed: 5,
      nhlRules: true,
    });
    for (let day = 0; day < 35 && (l.phase !== "Regular season" || x.userGame(l)); day++)
      l = (await x.advance(l, quickEngine, "day")).league;
    assert.equal(l.phase, "Regular season");
    assert.ok(!x.userGame(l));
    const recalls = x
      .roster(l, l.user)
      .filter((p) => p.position !== "G")
      .slice(-2);
    for (const p of recalls) p.status = "minors";
    const cap = x.payroll(l, l.user);
    l.config.floor =
      cap.used + cap.relief + recalls.reduce((total, p) => total + x.recallCost(l, p), 0);
    const clear = (league) => {
      const html = render(league);
      assert.ok(html.includes("Nothing to decide this week."));
      assert.ok(!html.includes("Required to advance"));
    };
    clear({ ...l, config: { ...l.config, nhlRules: false } });
    for (const p of recalls) {
      const before = structuredClone(l);
      const html = render(l);
      assert.deepEqual(l, before);
      assert.equal(x.blocker(l).page, "Contracts");
      assert.equal(html.split("Required to advance").length, 2);
      assert.ok(
        html.includes(x.dollars(x.payroll(l, l.user).floorShortfall) + " below the salary floor"),
      );
      assert.ok(html.includes("No dated decisions this week."));
      assert.ok(!html.includes("Nothing to decide this week."));
      l = x.callUp(l, p.id);
    }
    assert.equal(x.payroll(l, l.user).floorShortfall, 0);
    assert.equal(x.blocker(l), null);
    clear(l);
    clear({ ...l, staff: l.staff.filter((s) => s.clubId !== l.user || s.role !== "Scout") });
    const next = (await x.advance(l, quickEngine, "day")).league;
    assert.equal(next.date, x.addDays(l.date, 1));
  } finally {
    await server.close();
  }
});

test("staff renewals and scout vacancies stay visible without displacing weekly decisions", async () => {
  const server = await briefingServer();
  try {
    const { Home } = await server.ssrLoadModule("/src/renderer/sim/pages/Home.tsx");
    const { Scouting } = await server.ssrLoadModule("/src/renderer/sim/pages/Scouting.tsx");
    const x = await load(),
      l = small(x);
    const render = (Page) => renderToStaticMarkup(createElement(Page, { l }));
    const mine = l.staff.filter((s) => s.clubId === l.user);
    for (const s of mine) s.years = s.role === "Trainer" ? 1 : 2;
    const scouts = mine.filter((s) => s.role === "Scout");
    l.phase = "Regular season";
    l.date = `${l.season + 1}-02-28`;
    assert.equal(x.staffAdvisory(l).ending.length, 0);
    l.date = x.addDays(l.date, 1);
    assert.deepEqual(
      x.staffAdvisory(l).ending.map((s) => s.role),
      ["Trainer"],
    );
    assert.ok(render(Home).includes("Staff expiring"));
    assert.ok(!render(Scouting).includes("Review staff"));
    scouts[0].years = 1;
    assert.ok(render(Scouting).includes("1 of 3 scouts"));
    for (const s of scouts) s.years = 1;
    assert.ok(render(Scouting).includes("at least one scout by Jun 30"));
    const before = x.briefing(l),
      stop = x.blocker(l);
    l.staff = l.staff.filter((s) => !scouts.includes(s));
    const saved = structuredClone(l);
    assert.ok(render(Home).includes("Find scouts"));
    assert.ok(render(Scouting).includes("No active scouts"));
    assert.deepEqual(x.briefing(l), before);
    assert.deepEqual(x.blocker(l), stop);
    assert.deepEqual(l, saved);
    l.staff.push(scouts[0]);
    assert.ok(render(Scouting).includes("your last scout by Jun 30"));
    scouts[0].years++;
    assert.ok(!render(Scouting).includes("Review staff"));
    l.date = x.seasonDates(l.season).market;
    assert.equal(x.staffAdvisory(l).ending.length, 0);
  } finally {
    await server.close();
  }
});
test("Home projects next season's floor before July and leaves every renewal to the GM", async () => {
  const server = await briefingServer();
  try {
    const { Home } = await server.ssrLoadModule("/src/renderer/sim/pages/Home.tsx");
    const { openingPlan } = await import(sim + "franchise/contractAdvice.mts");
    const x = await load();
    const l = x.createLeague({
      ...x.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed: 9354101,
    });
    l.phase = "Draft";
    l.date = "2027-06-10";
    const before = structuredClone(l),
      plan = openingPlan(l);
    assert.equal(plan.projected, 70450000);
    assert.equal(plan.gap, 6450000);
    assert.equal(x.payroll(l, l.user).floorShortfall, 0);
    const player = l.players[plan.player.id];
    const counter = x.offerContract(l, player.id, { salary: l.config.minimum, years: 1 });
    assert.equal(counter.reply.answer, "counter");
    const saved = JSON.parse(JSON.stringify(counter.league));
    const talks = structuredClone(saved.talks);
    assert.equal(openingPlan(saved).action, "Review counter");
    assert.deepEqual(saved.talks, talks);
    assert.equal(x.canTalk(l, player, l.user), null);
    const render = (league) => renderToStaticMarkup(createElement(Home, { l: league }));
    const html = render(l);
    assert.equal(html.split("Projected opening payroll").length, 2);
    for (const s of [
      player.name,
      x.money(plan.gap),
      x.money(plan.ceiling),
      x.money(plan.floor),
      "Review extension",
    ])
      assert.ok(html.includes(s), s);
    assert.deepEqual(openingPlan(JSON.parse(JSON.stringify(l))), plan);
    assert.deepEqual(l, before);
    const blocked = structuredClone(l);
    blocked.players[player.id].request = { reason: "Wants a trade", date: l.date };
    assert.notEqual(openingPlan(blocked).player?.id, player.id);
    const r = x.offerContract(l, player.id, x.talksWith(l, player).demand);
    assert.equal(r.reply.answer, "accept");
    assert.equal(openingPlan(r.league), null);
    assert.ok(!render(r.league).includes("Projected opening payroll"));
    assert.equal(x.payroll(r.league, l.user).used, x.payroll(l, l.user).used);
    for (const floor of [plan.projected - 1, plan.projected])
      assert.equal(openingPlan({ ...l, config: { ...l.config, floor } }), null);
    assert.equal(openingPlan({ ...l, level: "AHL" }), null);
    assert.equal(openingPlan({ ...l, config: { ...l.config, nhlRules: false } }), null);
    assert.equal(openingPlan({ ...l, phase: "Regular season" }), null);
  } finally {
    await server.close();
  }
});
test("summer floor advice uses current charges and respects roster capacity", async () => {
  const x = await load(),
    l = small(x);
  const { openingPlan } = await import(sim + "franchise/contractAdvice.mts");
  l.phase = "Free agency";
  l.date = "2027-07-02";
  const cap = x.payroll(l, l.user);
  l.config.floor = cap.used + cap.relief + 1000000;
  l.config.roster = cap.count;
  const plan = openingPlan(l);
  assert.equal(plan.gap, 1000000);
  assert.equal(plan.player, null);
  assert.equal(plan.action, "Review payroll");
  l.config.roster++;
  assert.equal(openingPlan(l).action, "Compare free agents");
  l.phase = "Training camp";
  l.season++;
  l.date = "2027-09-21";
  assert.equal(openingPlan(l).gap, 1000000);
});
