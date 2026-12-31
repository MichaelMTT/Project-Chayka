// Every champion of a career stays engraved on the trophy: the year, the club and the players.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "engraving", "scouting", "season", "trophies"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );
const settle = (x, l) => (x.blocker(l) ? x.assistantRoster(l) : l);

test("two seasons leave two champions, oldest first, with the players who won", async () => {
  const x = await load();
  let l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 14, seed: 5 });
  const cup = { kind: "cup", name: "champions" };
  assert.deepEqual(x.engravings(l, cup), [], "nobody has won yet");
  const seen = [];
  for (let i = 0; i < 200 && l.history.length < 2; i++) {
    const before = l.history.length;
    l = settle(x, (await x.advance(settle(x, l), x.quickEngine, "month")).league);
    if (l.draft) l = x.runDraft(l, true);
    if (l.history.length === before) continue;
    const h = l.history[0];
    seen.unshift(h.names);
    assert.ok(h.names.length >= 18 && h.names.length <= 24, String(h.names.length));
    const played = Object.entries(l.playoffStats)
      .filter(([, s]) => s.gp && s.clubId === h.champion)
      .map(([id]) => l.players[id].name);
    assert.ok(h.names.every((n) => played.includes(n)));
  }
  assert.equal(l.history.length, 2);
  // Retired and traded players stay on it.
  for (const p of Object.values(l.players)) p.career = [];
  const copy = JSON.stringify(l),
    list = x.engravings(l, cup);
  assert.deepEqual(
    list.map((e) => [e.year, e.club]),
    l.history.map((h) => [h.year, h.champion]).reverse(),
  );
  assert.deepEqual(
    list.map((e) => e.names),
    [...seen].reverse(),
  );
  const { conference } = l.clubs[0],
    side = { kind: "east", name: "", conference };
  const mine = x.engravings(l, side);
  assert.equal(mine.length, 2);
  assert.ok(mine.every((e) => x.clubOf(l, e.club).conference === conference));
  assert.equal(JSON.stringify(l), copy, "reading changes nothing");
});
test("a champion from before names were saved is read from the season lines", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 14, seed: 5 });
  const [p] = Object.values(l.players).filter((p) => p.clubId === l.user);
  p.career = [{ season: l.season - 1, playoffs: true, clubId: l.user, gp: 5 }];
  l.history = [{ year: l.season - 1, champion: l.user }];
  const cup = { kind: "cup", name: "champions" };
  assert.deepEqual(x.engravings(l, cup)[0].names, [p.name]);
  const now = x.engravings(l, cup, { club: l.user, names: ["Ann Bell"] });
  assert.deepEqual(now.at(-1), { year: l.season, club: l.user, names: ["Ann Bell"] });
  assert.equal(x.stamped("Ann van Dyk"), "A. VAN DYK");
});
