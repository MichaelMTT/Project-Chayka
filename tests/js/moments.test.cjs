// What the event pages show is read from the career, gives nothing away early and changes nothing.
const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "moments", "season"].map(
        (n) => import(`${sim}franchise/${n}.mts`),
      ),
    )),
    await import(`${sim}ui/pages.mts`),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });

test("the awards of the evening are the awards of the season, with the winner among the nominees", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  for (let i = 0; i < 60 && !l.history.length; i++) {
    l = (await x.advance(l, quickEngine, "week")).league;
    if (x.blocker(l)) l = x.assistantRoster(l);
  }
  const before = JSON.stringify(l),
    list = x.honours(l, l.season);
  assert.deepEqual(
    list.map((a) => [a.name, a.winner, a.value]).sort(),
    l.history[0].awards.map((a) => [a.name, a.playerId, a.value]).sort(),
  );
  assert.ok(list.some((a) => a.nominees.length === 3));
  for (const a of list.filter((a) => a.nominees.length)) {
    assert.ok(a.nominees.includes(a.winner), a.name);
    const names = a.nominees.map((id) => l.players[id].name);
    assert.deepEqual(
      names,
      [...names].sort((p, q) => p.localeCompare(q, "en")),
    );
  }
  assert.match(list.at(-1).name, /MVP/);
  assert.deepEqual(x.honours(l, 1901), []);
  assert.equal(JSON.stringify(l), before);
});
test("the wire shows signings only, the newest first, and names the player", async () => {
  const x = await load(),
    l = small(x);
  const p = x.bestFree(l, () => true)[0],
    club = l.clubs.find((c) => c.id !== l.user);
  x.sign(l, p, club.id, { salary: 1_000_000, years: 2 });
  x.logMove(l, "Trade", "Somebody for a pick", club.id);
  const [first] = x.signings(l);
  assert.equal(first.clubId, club.id);
  assert.equal(first.p?.id, p.id);
  assert.ok(x.signings(l).every((m) => !m.text.startsWith("Somebody")));
  assert.ok(!x.bestFree(l, () => true).includes(p));
});
test("a star's signing is a big one, and that of a spare player is not", async () => {
  const x = await load(),
    l = small(x);
  const own = x.roster(l, l.user).filter((p) => p.position !== "G" && p.drafted?.round !== 1);
  const [best] = [...own].sort((a, b) => x.overall(b) - x.overall(a));
  assert.ok(x.bigSigning(l, best));
  const spare = structuredClone(own[0]);
  for (const k of Object.keys(spare.ratings)) spare.ratings[k] = 30;
  spare.id = "spare";
  spare.status = "free";
  spare.clubId = null;
  l.players.spare = spare;
  assert.ok(!x.bigSigning(l, spare));
});
test("every page has a place in the rail, and the card knows its question", async () => {
  const { topicOf, tabState, pages, tabsOf } = await load();
  for (const page of Object.keys(tabsOf))
    assert.ok(pages.includes(page) || tabsOf.League.includes(page), page);
  assert.equal(topicOf("Contracts", "Payroll"), "contract");
  assert.equal(topicOf("Roster", "Injuries"), "health");
  assert.equal(topicOf("Roster", "Players"), "player");
  assert.deepEqual(tabState("League", "Other leagues/World juniors"), {
    League: "Other leagues",
    "Other leagues": "World juniors",
  });
});
