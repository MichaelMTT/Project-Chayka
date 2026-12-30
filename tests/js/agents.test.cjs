// J28: agents, their clients, and what they remember about the user's club.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "agents",
        "core",
        "create",
        "market",
        "negotiate",
        "offers",
        "promises",
        "storage",
        "wants",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 12) => x.createLeague({ ...x.defaultConfig(), seed });
/** A player of the user's club whose extension can be discussed */
const open = (x, l) => {
  const p = x.roster(l, l.user).find((q) => q.contract && !x.entryDeal(q));
  Object.assign(p.contract, { years: 1, entry: false });
  delete p.contract.next;
  delete p.request;
  return p;
};
const view = (x, l, p) => x.viewOf(l, x.agentFor(l, p));

test("every player has one agent with the player's own style, and a career keeps its agents", async () => {
  const x = await load(),
    l = league(x);
  const all = x.agentsOf(l);
  assert.equal(new Set(all.map((a) => a.name)).size, all.length);
  const clients = new Map();
  for (const p of Object.values(l.players)) {
    const agent = x.agentFor(l, p);
    assert.equal(agent.style, x.agentOf(p));
    clients.set(agent.id, (clients.get(agent.id) ?? 0) + 1);
  }
  assert.equal(clients.size, all.length, "nobody is without clients");
  const many = [...clients.values()];
  assert.ok(Math.max(...many) < 4 * Math.min(...many), many.join(" "));
  assert.deepEqual(x.agentsOf(structuredClone(l)), all);
  assert.notDeepEqual(
    x.agentsOf(league(x, 13)).map((a) => a.name),
    all.map((a) => a.name),
  );
  assert.equal(view(x, l, open(x, l)).word, "Neutral");
});

test("talks leave one mark, the worst, and the answers themselves do not change", async () => {
  const x = await load();
  let l = league(x);
  const { id } = open(x, l);
  const p = () => l.players[id];
  const ask = x.talksWith(l, p()).ask;
  const low = { salary: l.config.minimum, years: ask.years };
  assert.equal(x.talksWith(l, p(), low).mood, "insult");
  l = x.offerContract(l, id, low).league;
  assert.equal(l.agents.length, 1);
  assert.equal(l.agents[0].kind, "insult");
  assert.equal(view(x, l, p()).word, "Poor");
  const patient = l;
  for (let i = 0; i < 8 && !x.canTalk(l, p(), l.user); i++) l = x.offerContract(l, id, low).league;
  assert.deepEqual(
    l.agents.map((n) => n.kind),
    ["failed"],
  );
  assert.ok(view(x, l, p()).score < view(x, patient, p()).score);
  assert.match(view(x, l, p()).why[0].label, new RegExp(p().name));
  // Signing after a fight does not make it good.
  l.date = x.addDays(l.date, 20);
  x.note(l, p(), "deal");
  assert.equal(l.agents.length, 1);
});

test("a deal within three offers counts, an entry-level contract does not", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l);
  const { demand } = x.talksWith(l, p);
  const r = x.offerContract(l, p.id, demand);
  assert.equal(r.reply.answer, "accept");
  assert.equal(r.league.agents[0].kind, "deal");
  assert.equal(l.agents, undefined);
  const yes = { accept: true, ended: false, insult: false };
  x.noteTalks(l, p, { ...yes, talk: { rounds: 1 } }, true);
  x.noteTalks(l, p, { ...yes, talk: { rounds: 4 } }, false);
  assert.equal(l.agents, undefined);
});

test("a broken promise weighs most, reaches the agent's other clients, and fades", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l);
  const agent = x.agentFor(l, p);
  const mate = Object.values(l.players).find((q) => q !== p && x.agentFor(l, q).id === agent.id);
  const other = Object.values(l.players).find((q) => x.agentFor(l, q).id !== agent.id);
  l.phase = "Regular season";
  p.promise = { kind: "playoffs", clubId: l.user, season: l.season, log: [] };
  l.series = [];
  x.settlePromises(l);
  assert.deepEqual(
    l.agents.map((n) => n.kind),
    ["broken"],
  );
  assert.equal(view(x, l, mate).word, "Very poor");
  assert.equal(view(x, l, other).word, "Neutral");
  const then = view(x, l, mate).score;
  // Good deals help, but only so far.
  for (const q of Object.values(l.players).slice(0, 400))
    if (x.agentFor(l, q).id === agent.id && q !== p) x.note(l, q, "deal");
  assert.ok(view(x, l, mate).score <= then + 24);
  l.agents = l.agents.slice(0, 1);
  l.date = x.addDays(l.date, x.REMEMBERS / 2);
  assert.equal(view(x, l, mate).score, then / 2);
  l.date = x.addDays(l.date, x.REMEMBERS / 2);
  assert.equal(view(x, l, mate).score, 0);
  // What is forgotten is not kept in the career.
  x.note(l, other, "kept");
  assert.equal(l.agents.length, 1);
  assert.equal(view(x, l, other).word, "Good");
});

test("careers without it open, a player who is gone is still named, and damage is refused", async () => {
  const x = await load(),
    l = league(x);
  assert.ok(x.checkLeague(structuredClone(l)));
  const gone = { date: l.date, kind: "kept", playerId: "nobody", name: "Old Friend" };
  l.agents = [gone];
  assert.ok(x.checkLeague(structuredClone(l)));
  assert.match(
    view(x, x.checkLeague(structuredClone(l)), { id: "nobody" }).why[0].label,
    /Old Friend/,
  );
  for (const bad of [
    {},
    [null],
    [{ ...gone, kind: "toString" }],
    [{ ...gone, date: "2099-01-01" }],
  ]) {
    l.agents = bad;
    assert.throws(() => x.checkLeague(structuredClone(l)), /agents remember is damaged/);
  }
});

/** A career where the agent of `p` saw this happen to another client, and that client */
const seen = (x, l, p, kinds) => {
  const n = structuredClone(l),
    { id } = x.agentFor(l, p);
  const mates = Object.values(l.players).filter((q) => q.id !== p.id && x.agentFor(l, q).id === id);
  n.agents = kinds.map((kind, i) => ({
    clubId: l.user,
    date: l.date,
    kind,
    playerId: mates[i].id,
    name: mates[i].name,
  }));
  return n;
};

test("the agent's view moves price and patience a little, says why, and leaves the rest alone", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l);
  const plain = x.talksWith(l, p);
  for (const [kinds, by, rounds] of [
    [["deal"], -0.02, 1],
    [["kept", "kept"], -0.03, 1],
    [["insult"], 0.02, -1],
    [["broken"], 0.03, -1],
  ]) {
    const n = seen(x, l, p, kinds),
      q = n.players[p.id],
      now = x.talksWith(n, q);
    assert.ok(Math.abs(now.ask.salary / plain.ask.salary - 1 - by) < 0.02, kinds + "");
    assert.equal(Math.sign(now.ask.salary - plain.ask.salary), Math.sign(by));
    assert.equal(now.ask.parts.at(-1).by, by);
    assert.equal(now.patience, Math.max(2, x.patienceOf(q) + rounds));
    assert.equal(now.patience, x.patienceOf(q, rounds));
    assert.match(x.swayOn(n, q).why.label, new RegExp(n.agents.at(-1).name));
    // Arbitration, other clubs and offer sheets use the price without it.
    for (const c of l.clubs) assert.deepEqual(x.asks(n, q, c.id), x.asks(l, p, c.id));
  }
  // With both, the reason named is one that fits the view.
  const mixed = seen(x, l, p, ["broken", "kept"]);
  assert.match(x.swayOn(mixed, mixed.players[p.id]).why.label, /broke a promise/);
  assert.equal(x.swayOn(l, p).why, undefined);
});

test("nothing counts twice, and the player's own agent still remembers it for others", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l);
  const mate = Object.values(l.players).find(
    (q) => q.id !== p.id && x.agentFor(l, q).id === x.agentFor(l, p).id,
  );
  p.letDown = { clubId: l.user, season: l.season };
  const price = x.talksWith(l, p).ask;
  x.note(l, p, "broken");
  assert.deepEqual(x.talksWith(l, p).ask, price);
  assert.equal(x.swayOn(l, mate).by, 0.03);
  delete p.letDown;
  assert.equal(x.swayOn(l, p).by, 0.03);
  // An insult raises this player's price through the talks themselves.
  delete l.agents;
  const { ask } = x.talksWith(l, p);
  const n = x.offerContract(l, p.id, { salary: l.config.minimum, years: ask.years }).league;
  assert.equal(n.agents[0].kind, "insult");
  assert.deepEqual(x.talksWith(n, n.players[p.id]).ask, ask);
  assert.equal(x.swayOn(n, n.players[mate.id]).by, 0.02);
});

test("offers and answers stay on record, no more than eight, and for two years", async () => {
  const x = await load();
  let l = league(x);
  const { id } = open(x, l);
  const { ask, demand } = x.talksWith(l, l.players[id]);
  const low = { salary: l.config.minimum, years: ask.years };
  l = x.offerContract(l, id, low).league;
  const r = x.talksWith(l, l.players[id]).demand;
  assert.deepEqual(x.offersTo(l, id), [
    { date: l.date, ...low, answer: "insult", want: { salary: r.salary, years: r.years } },
  ]);
  const signed = x.offerContract(l, id, { ...demand, salary: r.salary }).league;
  assert.deepEqual(
    x.offersTo(signed, id).map((o) => o.answer),
    ["accept", "insult"],
  );
  assert.ok(x.checkLeague(structuredClone(signed)));
  for (let i = 0; i < 12; i++) x.recordOffer(l, id, { ...low, answer: "counter" });
  assert.equal(l.pastOffers[id].length, 8);
  l.date = x.addDays(l.date, 730);
  assert.deepEqual(x.offersTo(l, id), []);
  const other = Object.keys(l.players).find((k) => k !== id);
  x.recordOffer(l, other, { ...low, answer: "ended" });
  assert.deepEqual(Object.keys(l.pastOffers), [other]);
  const good = l.pastOffers[other][0];
  for (const bad of [
    [],
    { a: [null] },
    { a: [{ ...good, salary: NaN }] },
    { a: [{ ...good, answer: "x" }] },
    { a: [{ ...good, want: { salary: -1, years: 2 } }] },
  ]) {
    l.pastOffers = bad;
    assert.throws(() => x.checkLeague(structuredClone(l)), /past contract offers are damaged/);
  }
});

// Synthetic controlled-club changes only. This is not a job-switch API.
const reopen = (x, l, user = l.user) => x.checkLeague(JSON.parse(JSON.stringify({ ...l, user })));
test("#157 legacy notes acquire the saved club once and preserve exact negotiations", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l);
  const a = l.user,
    b = l.clubs.find((c) => c.id !== a).id;
  for (const kind of ["kept", "broken", "insult", "failed", "deal"]) {
    const old = seen(x, l, p, [kind]);
    const expected = x.talksWith(old, old.players[p.id]);
    const before = x.offerContract(old, p.id, expected.demand);
    delete old.agents[0].clubId;
    const n = reopen(x, old);
    assert.equal(n.agents[0].clubId, a);
    assert.deepEqual(reopen(x, n).agents, n.agents);
    assert.deepEqual(x.talksWith(n, n.players[p.id]), expected);
    const after = x.offerContract(n, p.id, expected.demand);
    assert.deepEqual(after.reply, before.reply);
    assert.deepEqual(after.league.players[p.id].contract, before.league.players[p.id].contract);
    assert.equal(after.league.rng, before.league.rng);
    assert.ok(after.league.agents.every((r) => r.clubId === a));
    const away = reopen(x, n, b);
    assert.equal(view(x, away, p).score, 0);
    assert.deepEqual(reopen(x, away, a).agents, n.agents);
  }
  // Conversion must leave the input intact for loadLeague's pre-conversion backup.
  const mixed = seen(x, l, p, ["kept", "broken"]);
  delete mixed.agents[0].clubId;
  mixed.agents[1].clubId = b;
  const migrated = x.checkLeague(mixed);
  assert.equal(mixed.agents[0].clubId, undefined);
  assert.deepEqual(
    migrated.agents.map((r) => r.clubId),
    [a, b],
  );
  assert.equal(view(x, migrated, p).score, 20);
  assert.equal(view(x, reopen(x, migrated, b), p).score, -40);
  for (const clubId of ["missing", null, 42, ""]) {
    const bad = seen(x, l, p, ["broken"]);
    bad.agents[0].clubId = clubId;
    assert.throws(() => reopen(x, bad), /agents remember is damaged/);
  }
  assert.throws(() => x.note({ ...l, user: "missing" }, p, "broken"), /club/i);
});
test("#157 fulfilled and broken promises affect shared clients only at the responsible club", async () => {
  const x = await load();
  for (const kept of [false, true]) {
    const l = league(x),
      p = open(x, l),
      a = l.user,
      b = l.clubs.find((c) => c.id !== a).id;
    const mate = Object.values(l.players).find(
      (q) => q !== p && x.agentFor(l, q).id === x.agentFor(l, p).id,
    );
    p.promise = { kind: "playoffs", season: l.season, clubId: a, log: [] };
    l.series = kept ? [{ clubs: [a, b] }] : [];
    x.settlePromises(l);
    l.series = [];
    assert.deepEqual(
      l.agents.map((r) => [r.clubId, r.kind]),
      [[a, kept ? "kept" : "broken"]],
    );
    const away = reopen(x, l, b);
    assert.equal(x.swayOn(away, away.players[p.id]).by, 0);
    assert.equal(x.swayOn(away, mate).by, 0);
    const back = reopen(x, away, a);
    assert.equal(x.swayOn(back, mate).by, kept ? -0.02 : 0.03);
    assert.deepEqual(back.players[p.id].letDown, p.letDown);
    if (!kept) assert.equal(x.swayOn(back, back.players[p.id]).by, 0);
  }
});
test("#157 repeated talks are grouped by offering club and expire on the original dates", async () => {
  const x = await load(),
    l = league(x),
    p = open(x, l),
    a = l.user,
    b = l.clubs.find((c) => c.id !== a).id;
  x.note(l, p, "insult");
  const away = reopen(x, l, b);
  away.date = x.addDays(l.date, 1);
  x.note(away, p, "deal");
  x.note(away, p, "insult");
  x.note(away, p, "failed");
  x.note(away, p, "failed");
  const back = reopen(x, away, a);
  assert.deepEqual(
    back.agents.map((r) => [r.clubId, r.kind]),
    [
      [a, "insult"],
      [b, "deal"],
      [b, "failed"],
    ],
  );
  assert.equal(view(x, back, p).score, -10);
  back.date = x.addDays(l.date, x.REMEMBERS);
  assert.equal(view(x, back, p).score, 0);
  x.note(back, p, "deal");
  assert.deepEqual(
    back.agents.map((r) => r.clubId),
    [b, b, a],
  );
});
