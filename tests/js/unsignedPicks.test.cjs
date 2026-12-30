const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "scouting", "season", "unsignedPicks"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );

function draft(x) {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
  l.phase = "Draft";
  l.date = x.seasonDates(l.season).draft;
  x.openDraft(l);
  const n = x.runDraft(l, true);
  const made = n.draft.made;
  const own = n.players[made.find((m) => m.clubId === n.user).playerId];
  const other = n.players[made.find((m) => m.clubId !== n.user).playerId];
  return { l: n, own, other };
}

const playerIds = (rows) => rows.map((r) => r.p.id);
const quiet = { info: { id: "none", name: "None" } };

function tradeIn(x, l, p) {
  const deal = {
    id: "t",
    date: l.date,
    clubs: [l.user, p.clubId],
    players: [[], [p.id]],
    picks: [[], []],
  };
  assert.deepEqual(x.judge(l, deal).problems, []);
  return x.trade(l, deal, false);
}

test("the draft adds own picks with their draft details and signing removes them", async () => {
  const x = await load();
  const { l, own } = draft(x);
  const row = x.unsignedPicks(l).own.find((r) => r.p.id === own.id);
  assert.equal(row.draftClub.id, l.user);
  assert.equal(row.year, l.season + 1);
  assert.equal(row.overall, l.draft.made.find((m) => m.playerId === own.id).overall);
  assert.equal(row.deadline, x.rightsUntil(l, own));
  x.sign(l, own, l.user, { salary: l.config.minimum, years: 3 });
  assert.ok(own.contract);
  assert.ok(!playerIds(x.unsignedPicks(l).own).includes(own.id));
});

test("trading in unsigned rights preserves the drafting club and deadline", async () => {
  const x = await load();
  const { l, other } = draft(x);
  const before = x.unsignedPicks({ ...l, user: other.clubId }).own.find((r) => r.p.id === other.id);
  const n = tradeIn(x, l, other);
  const { own, acquired } = x.unsignedPicks(n);
  assert.ok(!playerIds(own).includes(other.id));
  assert.deepEqual(playerIds(acquired), [other.id]);
  assert.equal(acquired[0].draftClub.id, other.clubId);
  assert.equal(acquired[0].year, before.year);
  assert.equal(acquired[0].overall, before.overall);
  assert.equal(acquired[0].deadline, before.deadline);
});

test("unsigned rights expire when camp opens at age 22", async () => {
  const x = await load();
  const { l, own } = draft(x);
  const camp = x.seasonDates(l.season).camp;
  l.phase = "Free agency";
  l.date = x.addDays(camp, -1);
  l.draft = null;
  l.affiliate.schedule = [];
  l.history = [{ year: l.season, awards: [], standings: l.clubs.map((c) => ({ clubId: c.id })) }];
  own.birth = `${l.season - 21}-09-20`;
  // Keep the prospect above the retirement cutoff so the test observes the release itself.
  own.potential = 85;
  assert.equal(x.unsignedPicks(l).own.find((r) => r.p.id === own.id).deadline, camp);
  const { league: n } = await x.advance(l, quiet, "day");
  assert.equal(n.date, camp);
  assert.equal(n.phase, "Training camp");
  assert.equal(n.players[own.id].clubId, null);
  assert.ok(!playerIds(x.unsignedPicks(n).own).includes(own.id));
});

test("an expired contract creates a restricted free agent, outside unsigned picks", async () => {
  const x = await load();
  const { l, own } = draft(x);
  x.sign(l, own, l.user, { salary: l.config.minimum, years: 1 });
  l.date = x.addDays(x.seasonDates(l.season).market, -1);
  l.affiliate.schedule = [];
  const { league: started } = await x.advance(l, quiet, "day");
  assert.equal(started.players[own.id].contract.years, 1);
  assert.equal(started.players[own.id].status, "minors");
  // Expiry follows the first playing season. Skip ahead to its final day.
  started.season++;
  started.phase = "Draft";
  started.date = x.addDays(x.seasonDates(started.season).market, -1);
  const { league: n } = await x.advance(started, quiet, "day");
  assert.equal(n.phase, "Free agency");
  assert.equal(n.players[own.id].status, "rights");
  assert.equal(n.players[own.id].clubId, l.user);
  const view = x.unsignedPicks(n);
  assert.ok(view.hasRestricted);
  assert.ok(!playerIds([...view.own, ...view.acquired, ...view.other]).includes(own.id));
});

test("renouncing rights removes the player even though the draft record stays", async () => {
  const x = await load();
  const { l, own } = draft(x);
  assert.ok(playerIds(x.unsignedPicks(l).own).includes(own.id));
  x.release(own);
  assert.ok(own.drafted);
  assert.equal(own.clubId, null);
  assert.ok(!playerIds(x.unsignedPicks(l).own).includes(own.id));
});

test("missing draft details stay unavailable", async () => {
  const x = await load();
  const { l, own } = draft(x);
  l.source = { kind: "import", label: "Incomplete draft data" };
  own.drafted = { round: 4 };
  const { other } = x.unsignedPicks(l);
  assert.deepEqual(playerIds(other), [own.id]);
  assert.equal(other[0].draftClub, undefined);
  assert.equal(other[0].year, null);
  assert.equal(other[0].overall, null);
  assert.equal(other[0].deadline, x.rightsUntil(l, own));
});

test("rights the club still holds are never hidden", async () => {
  const x = await load();
  const { l, own, other } = draft(x);
  // Drafted late: already 22 at the last camp, and held until the next one
  own.birth = `${l.season - 23}-01-10`;
  assert.ok(playerIds(x.unsignedPicks(l).own).includes(own.id));
  // A former restricted free agent who turned 27 before camp is on neither list of the Contracts page
  Object.assign(other, { clubId: l.user, birth: `${l.season - 27}-01-10` });
  other.firstDeal = { age: 19, season: l.season - 7 };
  const row = x.unsignedPicks(l).other.find((r) => r.p.id === other.id);
  assert.equal(row.entry, false);
  assert.equal(row.deadline, x.rightsUntil(l, other));
});

test("repeated calls and a JSON round trip preserve each group and its order", async () => {
  const x = await load();
  const { l, own, other } = draft(x);
  const n = tradeIn(x, l, other);
  n.players[own.id].drafted = { year: own.drafted.year };
  const saved = JSON.stringify(n);
  const view = x.unsignedPicks(n);
  assert.ok(view.own.length && view.acquired.length && view.other.length);
  assert.deepEqual(x.unsignedPicks(n), view);
  assert.equal(JSON.stringify(n), saved);
  assert.equal(JSON.stringify(x.unsignedPicks(JSON.parse(saved))), JSON.stringify(view));
});
