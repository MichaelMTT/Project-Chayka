const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./tradeHistoryFixture.cjs");
const f = "../../src/renderer/sim/franchise/";
const model = () => import(f + "playerTransactions.mts");

test("#287 keeps identities, receipt order and distinct moves across archive and reload", async () => {
  let { l, x, p, q, fa } = await fixture();
  const { playerTransactions } = await model();
  x.logMove(l, "Release", "Sam Jones released", l.user);
  x.logPlayers(l, q, "Assignment", "Sam Jones reassigned", l.user);
  x.logPlayers(l, q, "Assignment", "Sam Jones reassigned", l.user);
  l.players[q.id].name = "Renamed Jones";
  const rows = playerTransactions(l, l.players[q.id]);
  assert.deepEqual(
    rows.map((m) => m.kind),
    ["Assignment", "Assignment", "Extension", "Recall", "Assignment", "Waivers", "Trade"],
  );
  assert.deepEqual(
    rows.slice(0, 2).map((m) => m.text),
    ["Sam Jones reassigned", "Sam Jones reassigned"],
  );
  assert.deepEqual(
    playerTransactions(l, l.players[p.id]).map((m) => m.kind),
    ["Trade"],
  );
  assert.deepEqual(
    playerTransactions(l, fa).map((m) => m.kind),
    ["Signing"],
  );
  assert.deepEqual(
    x.receiptParts(rows.at(-1)).flatMap((part) => (part.id ? [part.id] : [])),
    [p.id, q.id],
  );

  for (let i = 0; i < 610; i++) x.logMove(l, "Club", "Administrative entry " + i, l.user);
  assert.ok(l.earlierMoves.some((m) => m.kind === "Trade"));
  const before = JSON.stringify(l);
  assert.deepEqual(playerTransactions(l, l.players[q.id]), rows);
  assert.equal(JSON.stringify(l), before);
  const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
  l = reload(reload(l));
  assert.deepEqual(playerTransactions(l, l.players[q.id]), rows);
  assert.equal(JSON.stringify(l), before);
});

test("#287 verifies a legacy trade from its structured report without duplicating a receipt", async () => {
  const { l, x, p, q } = await fixture();
  const { playerTransactions } = await model();
  assert.equal(playerTransactions(l, q).filter((m) => m.kind === "Trade").length, 1);
  const old = JSON.parse(JSON.stringify(l));
  old.schema = 17;
  for (const m of old.moves) {
    delete m.participants;
    delete m.asset;
  }
  old.pastTrades[0].picks[0].push({
    id: "replacement-pick",
    label: "2029 second-round pick",
    terms: "moves a year later if protected",
  });
  let loaded = x.checkLeague(old);
  assert.equal(loaded.schema, 18);
  const rows = playerTransactions(loaded, loaded.players[q.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "Trade");
  assert.equal(rows[0].date, loaded.pastTrades[0].date);
  assert.deepEqual(rows[0].clubs, loaded.pastTrades[0].clubs);
  assert.match(
    rows[0].text,
    /recorded pick: 2029 second-round pick \(moves a year later if protected\)/,
  );
  assert.deepEqual(rows[0].participants.map((p) => p.id).sort(), [p.id, q.id].sort());

  loaded = x.checkLeague(JSON.parse(JSON.stringify(loaded)));
  assert.deepEqual(playerTransactions(loaded, loaded.players[q.id]), rows);
  delete old.pastTrades;
  const noReport = x.checkLeague(old);
  assert.deepEqual(playerTransactions(noReport, noReport.players[q.id]), []);
});

test("#287 separates imported opening rights from save draft records and keeps saved date precision", async () => {
  const [{ l, x }, { playerTransactions }, importer, scouting, { seasonDates }] = await Promise.all(
    [
      fixture(),
      model(),
      import(f + "importer.mts"),
      import(f + "scouting.mts"),
      import(f + "create.mts"),
    ],
  );
  const file = importer.rosterFileFrom(l);
  const opening = file.clubs[0];
  const imported = "Opening Rights Prospect";
  file.players.push({
    name: imported,
    club: opening.id,
    position: "C",
    overall: 66,
    rights: {},
  });
  const checked = importer.readRosterFile(JSON.stringify(file), "opening.json");
  assert.deepEqual(checked.errors, []);
  let career = importer.leagueFromFile({ ...l.config, startYear: 2025 }, checked, opening.short);
  const rights = Object.values(career.players).find((p) => p.name === imported);
  assert.equal(rights.drafted.year, 2026, "the import can fill missing draft details");
  const [record] = playerTransactions(career, rights);
  assert.equal(record.kind, "Opening rights");
  assert.equal(record.date, "2025");
  assert.deepEqual(record.clubs, [career.user]);
  assert.match(record.text, /signing rights/);
  assert.doesNotMatch(record.text, /round|overall|drafted/);

  career.date = seasonDates(career.season).draft;
  scouting.openDraft(career);
  career = scouting.runDraft(career, true);
  const picks = career.draft.made.map((m) => career.players[m.playerId]);
  const mine = picks.find((p) => p.drafted.clubId === career.user);
  const cpu = picks.find((p) => p.drafted.clubId !== career.user && p.drafted.round > 1);
  assert.ok(mine && cpu);
  for (const player of [mine, cpu]) {
    const rows = playerTransactions(career, player);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.equal(row.kind, "Draft");
    assert.equal(row.date, player === mine ? career.date : String(player.drafted.year));
    assert.deepEqual(row.clubs, [player.drafted.clubId]);
    assert.deepEqual(row.participants, [{ id: player.id, name: player.name }]);
  }

  x.logPlayers(career, mine, "Draft", "Canonical receipt", mine.drafted.clubId);
  assert.deepEqual(
    playerTransactions(career, mine).map((m) => m.text),
    ["Canonical receipt"],
  );
});
