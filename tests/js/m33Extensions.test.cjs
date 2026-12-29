const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "art",
        "create",
        "market",
        "core",
        "season",
        "storage",
        "opening2026",
        "openingExtensions2026",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  );

// Exercise the same id and birth-date join as the offline folder without needing portraits.
function snapshot(x) {
  const clubs = new Set([...x.opening.values()].map((row) => row.club));
  const art = x.artFrom({
    clubs: [
      "city,nickname,short,field,trim",
      ...[...clubs].map((club) => club + ",Test," + club + ",#111111,#ffffff"),
    ].join("\n"),
    players: [
      "game_id,birth_date,first_name,last_name,position,jersey,league",
      ...[...x.opening].map(([key, row]) => {
        const id = key.split("-")[0];
        return [id, key.slice(-10), "Player", id, row.position, 10, "NHL"].join(",");
      }),
    ].join("\n"),
  });
  return [...art.teams.values()];
}

test("M33 signed extensions import once, survive reload, and start only at rollover", async () => {
  const x = await load();
  const teams = snapshot(x);
  const player = teams
    .flatMap((t) => t.current)
    .find((p) => p.years === 1 && p.salary && !p.extension);
  player.extension = { startSeason: 2027, years: 3, capHit: 4_100_000 };
  const l = x.createLeague({ ...x.defaultConfig(), seed: 33 }, undefined, teams);
  const signed = Object.values(l.players).filter((p) => p.contract?.next);
  assert.equal(signed.length, x.openingExtensions.length + 1);
  for (const row of x.openingExtensions) {
    const p = signed.find((q) => q.name === "Player " + row.id);
    assert.ok(p, row.id);
    assert.equal(x.clubOf(l, p.clubId).short, row.club);
    assert.equal(l.season + p.contract.years, row.startSeason);
    assert.deepEqual(p.contract.next, { years: row.years, salary: row.capHit });
  }
  const p = signed.find((q) => q.name === player.name);
  l.user = p.clubId;
  const old = structuredClone(l);
  delete old.players[p.id].contract.next;
  const reload = (league) => x.checkLeague(JSON.parse(JSON.stringify(league)));
  assert.equal(reload(old).players[p.id].contract.next, undefined);
  const saved = reload(l);
  assert.equal(x.contractSeason(saved), 2026);
  const q = saved.players[p.id];
  assert.equal(q.extension, undefined);
  assert.deepEqual(q.contract.next, { years: 3, salary: 4_100_000 });
  assert.deepEqual(x.payroll(saved, l.user), x.payroll(old, l.user));
  assert.equal(x.committed(saved, l.user, 0), x.payroll(saved, l.user).used);
  assert.equal(x.endsIn(saved, q), 2030);
  assert.throws(() => x.offerContract(saved, q.id, q.contract.next), /already signed/);
  const traded = structuredClone(saved);
  const destination = traded.clubs.find((club) => club.id !== q.clubId).id;
  x.swap(traded, {
    id: "m33-extension-trade",
    date: traded.date,
    clubs: [q.clubId, destination],
    players: [[q.id], []],
    picks: [[], []],
  });
  const afterTrade = reload(traded).players[q.id];
  assert.equal(afterTrade.clubId, destination);
  assert.deepEqual(afterTrade.contract.next, q.contract.next);

  const bought = structuredClone(saved);
  x.buyOut(bought, bought.players[q.id]);
  const charge = bought.dead.at(-1);
  assert.equal(charge.years, 8);
  assert.equal(charge.amount, Math.round((q.contract.salary + 3 * 4100000) / 12 / 25000) * 25000);
  for (const status of ["club", "minors"]) {
    q.status = old.players[p.id].status = status;
    const delta = (y) => x.committed(saved, l.user, y) - x.committed(old, l.user, y);
    assert.equal(delta(0), 0);
    for (const y of [1, 2, 3])
      assert.equal(delta(y), 4_100_000 - (status === "club" ? 0 : x.buried));
    assert.equal(delta(4), 0);
  }
  q.status = p.status;
  saved.phase = "Draft";
  saved.date = "2027-06-30";
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const july = reload((await x.advance(saved, quickEngine, "day")).league);
  assert.equal(july.phase, "Free agency");
  assert.equal(july.date, "2027-07-01");
  assert.equal(x.contractSeason(july), 2027);
  assert.deepEqual(july.players[p.id].contract, { salary: 4_100_000, years: 3, entry: false });
  assert.equal(x.endsIn(july, july.players[p.id]), 2030);
});

test("M33 extension records have dated sources and one contiguous deal per identity", async () => {
  const x = await load();
  const seen = new Set();
  assert.ok(x.openingExtensions.length);
  for (const row of x.openingExtensions) {
    const key = row.id + "-" + row.birth;
    assert.ok(!seen.has(key), key);
    seen.add(key);
    const active = x.opening.get(key);
    assert.equal(active.club, row.club, key);
    assert.ok(active.salary > 0 && active.years > 0, key);
    assert.equal(2026 + active.years, row.startSeason, key);
    assert.ok(Number.isSafeInteger(row.capHit) && row.capHit > 0, key);
    assert.ok(Number.isInteger(row.years) && row.years > 0 && row.years <= 8, key);
    assert.equal(new Date(row.signed).toISOString().slice(0, 10), row.signed);
    assert.ok(row.signed <= "2026-12-27", key);
    assert.equal(new URL(row.puckpedia).origin, "https://puckpedia.com");
    assert.equal(new URL(row.announcement).origin, "https://www.nhl.com");
  }
});
