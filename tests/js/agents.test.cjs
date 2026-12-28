// J28, first part: agents, their clients, and what they remember about the user's club.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["agents", "core", "create", "market", "promises", "storage", "wants"].map(
        (n) => import(f + n + ".mts"),
      ),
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
  assert.match(view(x, l, { id: "nobody" }).why[0].label, /Old Friend/);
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
