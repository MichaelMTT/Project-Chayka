// J1: the assistant drafts from the user's shortlist before it asks the scouts.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";

async function load() {
  return Object.assign(
    {},
    ...(await Promise.all(["create", "scouting"].map((n) => import(f + n + ".mts")))),
  );
}
const byScouts = (x, l) => x.prospects(l).sort((a, b) => x.report(l, b).rank - x.report(l, a).rank);
function draft(x, seed = 5) {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
  x.openDraft(l);
  return l;
}
const own = (l) => l.draft.made.filter((m) => m.clubId === l.user);
const ids = (l) => own(l).map((m) => m.playerId);
/** Prospects no club wants, worst first, so nobody else takes them */
const unwanted = (x, l) => {
  const taken = new Set(x.runDraft(l, true).draft.made.map((m) => m.playerId));
  return byScouts(x, l)
    .filter((p) => !taken.has(p.id))
    .reverse()
    .map((p) => p.id);
};

test("the assistant follows the shortlist in the user's exact order", async () => {
  const x = await load();
  const l = draft(x);
  const turns = x.turns(l).filter((t) => t.clubId === l.user).length;
  const list = unwanted(x, l).slice(0, turns);
  assert.equal(list.length, turns);
  l.scouting.list = list;
  assert.deepEqual(ids(x.runDraft(l, true)), list);
  // Another order gives the same players at other turns.
  l.scouting.list = [...list].reverse();
  assert.deepEqual(ids(x.runDraft(l, true)), [...list].reverse());
});

test("listed prospects another club has taken are skipped", async () => {
  const x = await load();
  const l = draft(x);
  // The scouts' first choice is soon gone. The rest is in an order the scouts would not use.
  const [best, ...rest] = byScouts(x, l).slice(0, 30);
  l.scouting.list = [best, ...rest.reverse()].map((p) => p.id);
  const n = x.runDraft(l, true);
  const taken = new Set();
  let skipped = 0;
  for (const m of n.draft.made) {
    if (m.clubId === l.user) {
      const first = l.scouting.list.find((id) => !taken.has(id));
      if (first) assert.equal(m.playerId, first);
      skipped += l.scouting.list.slice(0, l.scouting.list.indexOf(first)).length;
    }
    taken.add(m.playerId);
  }
  assert.ok(skipped > 0, "other clubs took somebody from the list");
  assert.equal(taken.size, n.draft.made.length, "nobody is drafted twice");
});

test("the scouts decide when the shortlist is empty or has run out", async () => {
  const x = await load();
  const l = draft(x);
  const check = (list) => {
    l.scouting.list = list;
    let n = l;
    const expected = [];
    // The same draft by hand: the list first, then the scouts' first choice.
    while (x.onClock(n)) {
      n = x.runDraft(n);
      if (!x.onClock(n)) break;
      const id = x.listed(n)[0] ?? byScouts(x, n)[0].id;
      expected.push(id);
      n = x.draftPlayer(n, id);
    }
    const all = x.runDraft(l, true);
    assert.deepEqual(ids(all), expected);
    // The other clubs choose as they do when the user drafts by hand.
    assert.deepEqual(all.draft.made, n.draft.made);
  };
  check([]);
  check(unwanted(x, l).slice(0, 1));
});

test("drafting by hand and going to the next pick do not follow the shortlist", async () => {
  const x = await load();
  const l = draft(x);
  const plain = x.runDraft(l);
  l.scouting.list = byScouts(x, l)
    .slice(0, 20)
    .map((p) => p.id);
  const next = x.runDraft(l);
  assert.deepEqual(next.draft.made, plain.draft.made, "other clubs do not see the list");
  assert.equal(x.onClock(next).clubId, l.user);
  assert.equal(own(next).length, 0, "the user's pick is left to the user");
  assert.deepEqual(next.scouting.list, l.scouting.list);
  const other = byScouts(x, next).find((p) => !l.scouting.list.includes(p.id));
  assert.equal(ids(x.draftPlayer(next, other.id))[0], other.id);
});

test("traded picks belong to the club that owns them", async () => {
  const x = await load();
  const l = draft(x);
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const year = l.season + 1;
  const first = (club) =>
    l.picks.find((k) => k.year === year && k.round === 1 && k.original === club);
  const second = l.picks.find((k) => k.year === year && k.round === 2 && k.original === other);
  first(l.user).owner = other;
  second.owner = l.user;
  const list = unwanted(x, l).slice(0, 10);
  l.scouting.list = list;
  const n = x.runDraft(l, true);
  const by = (k) => n.draft.made.find((m) => m.pickId === k.id);
  assert.equal(by(first(l.user)).clubId, other);
  assert.ok(!list.includes(by(first(l.user)).playerId), "the new owner has a board of its own");
  assert.equal(by(second).clubId, l.user);
  const mine = own(n);
  assert.deepEqual(
    mine.map((m) => m.playerId),
    list.slice(0, mine.length),
  );
  assert.equal(n.players[by(second).playerId].clubId, l.user);
});

test("the assistant uses what the scouts report, and tells no rating", async () => {
  const x = await load();
  const l = draft(x);
  const list = unwanted(x, l).slice(0, 2);
  l.scouting.list = list;
  const n = x.runDraft(l, true);
  for (const id of list) {
    const p = n.players[id];
    const move = n.moves.find((m) => m.text.includes(p.name));
    assert.equal(move.text.replace(/^\d+\. /, "").match(/\d/), null);
  }
  assert.deepEqual(n.scouting.knowledge, l.scouting.knowledge, "drafting reveals nothing");
  assert.deepEqual(n.news, l.news);
});

test("the same draft always ends the same way", async () => {
  const x = await load();
  const l = draft(x);
  l.scouting.list = unwanted(x, l).slice(0, 3);
  const before = structuredClone(l);
  const n = x.runDraft(l, true);
  assert.deepEqual(x.runDraft(structuredClone(l), true), n);
  assert.deepEqual(l, before, "the career it starts from does not change");
  assert.equal(n.rng, l.rng, "the shortlist uses no chance");
});
