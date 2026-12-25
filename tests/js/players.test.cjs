const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "abilities",
        "core",
        "create",
        "form",
        "growth",
        "market",
        "morale",
        "storage",
        "towns",
        "lines",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 4) => x.createLeague({ ...x.defaultConfig(), seed });
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const regulars = (l) => Object.values(l.players).filter((p) => p.status === "club");
const label = (parts, text) => parts.find((x) => x.label === text);

test("a new league is spread like NHL 27 rosters", async () => {
  const x = await load();
  const all = [1, 2, 3].flatMap((s) => regulars(league(x, s)).map(x.overall));
  const m = mean(all),
    sd = Math.sqrt(mean(all.map((v) => (v - m) ** 2)));
  assert.ok(Math.abs(m - 81.6) < 1, `mean ${m}`);
  assert.ok(Math.abs(sd - 4.6) < 0.7, `spread ${sd}`);
  const stars = all.filter((v) => v >= 88).length / 3;
  assert.ok(stars > 80 && stars < 145, `${stars} players at 88 or more`);
});

test("abilities follow the rating, the position and the limits", async () => {
  const x = await load(),
    l = league(x);
  const own = regulars(l);
  for (const p of own) {
    assert.ok(p.abilities.length <= 3);
    assert.equal(new Set(p.abilities.map((a) => a.key)).size, p.abilities.length);
    for (const a of p.abilities)
      assert.ok(x.abilities[a.key].who.includes(x.group(p.position)), `${p.position} ${a.key}`);
  }
  const count = (from, to) =>
    mean(
      own.filter((p) => x.overall(p) >= from && x.overall(p) <= to).map((p) => p.abilities.length),
    );
  assert.ok(count(86, 99) > 2.2 && count(60, 75) < 0.6, `${count(86, 99)} and ${count(60, 75)}`);
  // They reach the engine with the team sheet.
  const sheet = x.sheetFor(l, l.clubs[0]);
  assert.ok(sheet.players.some((p) => p.abilities?.length));
});

test("abilities are earned by stars and fade when the level drops", async () => {
  const x = await load(),
    l = league(x);
  const stars = regulars(l)
    .filter((p) => x.overall(p) >= 86)
    .slice(0, 40);
  const low = regulars(l)
    .filter((p) => x.overall(p) <= 75)
    .slice(0, 40);
  for (const p of stars) p.abilities = [];
  for (const p of low) p.abilities = ["hitter", "stick", "block"].map((key) => ({ key, tier: 3 }));
  for (let i = 0; i < 5; i++) x.reviewAbilities(l);
  assert.ok(mean(stars.map((p) => p.abilities.length)) > 0.8);
  assert.ok(mean(low.map((p) => p.abilities.reduce((n, a) => n + a.tier, 0))) < 8.5);
});

test("players grow until their late twenties and then age at their own speed", async () => {
  const x = await load(),
    l = league(x);
  const change = (age, potential) => {
    const list = regulars(l)
      .filter((p) => p.position !== "G")
      .slice(0, 200);
    for (const p of list) {
      p.birth = `${+l.date.slice(0, 4) - age}-01-01`;
      for (const k of Object.keys(p.ratings)) p.ratings[k] = 78;
      p.potential = potential;
    }
    x.develop(l, 12);
    return list.map((p) => x.overall(p) - 78);
  };
  const young = mean(change(20, 88)),
    prime = mean(change(28, 78)),
    old = change(35, 78);
  assert.ok(young > 1 && young < 4, `20: ${young}`);
  assert.ok(Math.abs(prime) < 0.3, `28: ${prime}`);
  assert.ok(mean(old) < -0.7 && mean(old) > -3.2, `35: ${mean(old)}`);
  assert.ok(new Set(old).size > 1, "everyone aged the same");
});

test("home, loyalty, awards, morale and abilities change the asking price", async () => {
  const x = await load(),
    l = league(x);
  const p = regulars(l).find((q) => q.clubId === l.user && x.overall(q) >= 80 && !q.contract.entry);
  Object.assign(p, { birth: "1998-01-01", home: undefined, abilities: x.starting(p), morale: 60 });
  p.contract.years = 1;
  const base = x.asks(l, p, l.user).salary;
  p.home = l.user;
  let ask = x.asks(l, p, l.user);
  assert.ok(label(ask.parts, "Hometown discount").by < 0 && ask.salary < base);
  p.home = undefined;
  p.morale = 30;
  ask = x.asks(l, p, l.user);
  assert.ok(label(ask.parts, "Unhappy with the club").by > 0 && ask.salary > base);
  p.morale = 60;
  p.abilities = ["burst", "tape", "hands"].map((key) => ({ key, tier: 3 }));
  const rich = x.asks(l, p, l.user).salary;
  p.abilities = [];
  assert.ok(rich > x.asks(l, p, l.user).salary);
  p.abilities = x.starting(p);
  l.history = [
    {
      year: l.season,
      champion: l.clubs[1].id,
      runnerUp: l.clubs[2].id,
      awards: [{ name: "Top goal scorer", playerId: p.id, name2: "", value: "" }],
      standings: [],
    },
  ];
  ask = x.asks(l, p, l.user);
  assert.ok(label(ask.parts, "Award: Top goal scorer") && ask.salary > base);
});

test("an unhappy player asks out, will not extend, waives the clause and settles after a trade", async () => {
  const x = await load(),
    l = league(x);
  const p = x.roster(l, l.user).sort((a, b) => x.overall(b) - x.overall(a))[0];
  p.contract.years = 1;
  p.contract.clause = { kind: "NTC" };
  for (let i = 0; i < 40 && !p.request; i++) {
    p.morale = 5;
    x.monthlyMorale(l);
  }
  assert.ok(p.request, "no request");
  assert.ok(l.news.some((n) => n.title.includes("asks for a trade")));
  assert.match(x.canTalk(l, p, l.user), /asked for a trade/);
  const deal = { clubs: [l.user, l.clubs[1].id], players: [[p.id], []], picks: [[], []] };
  const said = JSON.stringify(x.judge(l, deal));
  assert.ok(!said.includes("no-trade"), said);
  p.morale = 70;
  x.monthlyMorale(l);
  assert.equal(p.request, undefined);
  assert.ok(l.news.some((n) => n.title.includes("wants to stay")));
});

test("careers from before abilities and morale still open and play on", async () => {
  const x = await load(),
    l = league(x);
  for (const p of Object.values(l.players))
    for (const k of ["abilities", "morale", "request", "home"]) delete p[k];
  const old = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const p = regulars(old)[0];
  assert.ok(x.asks(old, p, p.clubId).salary > 0);
  x.monthlyMorale(old);
  x.reviewAbilities(old);
  assert.ok(Array.isArray(p.abilities) && p.morale > 0);
});

test("only towns in one club's area count as home", async () => {
  const { nearClub } = await load();
  assert.equal(nearClub("MISSISSAUGA", "Canada"), "TOR");
  assert.equal(nearClub("Montréal", "Canada"), "MTL");
  assert.equal(nearClub("LONDON", "Canada"), undefined);
  assert.equal(nearClub("Vancouver", "Sweden"), undefined);
});

test("the engine uses abilities, refuses wrong ones and ignores a missing field", async () => {
  const x = await load(),
    l = league(x);
  const { setupFor } = await import(f + "lines.mts");
  const { liveEngine } = await import("../../src/renderer/sim/engine/liveEngine.mts");
  const setup = setupFor(l, l.schedule[0]);
  const give = (list) => {
    const s = structuredClone(setup);
    for (const p of s.teams.flatMap((t) => t.players))
      if (list) p.abilities = list;
      else delete p.abilities;
    return s;
  };
  const events = async (s) => JSON.stringify((await liveEngine.result(s)).events);
  const plain = await events(give(null));
  assert.equal(await events(give([])), plain);
  assert.notEqual(await events(give([{ key: "burst", tier: 3 }])), plain);
  await assert.rejects(async () => liveEngine.result(give([{ key: "magic", tier: 1 }])), /ability/);
});
