const test = require("node:test");
const assert = require("node:assert/strict");

async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "art",
        "create",
        "core",
        "market",
        "storage",
        "opening2026",
        "openingRefresh2026",
        "openingExtensions2026",
      ].map((name) => import("../../src/renderer/sim/franchise/" + name + ".mts")),
    )),
  );
  const clubs = [...new Set([...x.opening.values()].map((row) => row.club))];
  const tables = {
    clubs: [
      "city,nickname,short,field,trim",
      ...clubs.map((c) => [c, "Test", c, "#101010", "#fafafa"].join(",")),
    ].join("\n"),
    players: [
      "game_id,birth_date,first_name,last_name,position,jersey,league,team",
      "17284,1994-10-19,Cal,Petersen,G,27,NHL,UFA",
      "555555,1997-10-19,Cal,Petersen,G,24,NHL,UFA",
      ...[...x.opening].map(([key, row]) => {
        const id = key.split("-")[0];
        return [id, key.slice(-10), "Player", id, row.position, 10, "NHL", row.club + " Test"].join(
          ",",
        );
      }),
    ].join("\n"),
  };
  return { x, tables, clubs };
}

test("December assignment changes join the original id, birth and organization only", async () => {
  const { x, clubs, tables } = await setup();
  assert.equal(clubs.length, 32);
  const seen = new Set();
  for (const [day, key, club, dest] of x.assignmentChanges) {
    assert.ok(day >= 27 && day <= 30);
    assert.ok(!seen.has(key), key);
    seen.add(key);
    assert.equal(x.opening.get(key).club, club, key);
    assert.equal(x.openingAssignment(key, club), dest);
    assert.equal(x.openingAssignment(key, "UNKNOWN"), undefined);
    assert.equal(x.openingAssignment(key + "1", club), undefined);
  }
  assert.equal(x.openingAffiliateRate("27883-1998-10-19", "BUF", 2), undefined);
  assert.equal(x.openingAffiliateRate("27883-1998-10-19", "LA", 1), undefined);
  assert.equal(x.openingAffiliateRate("27883-1998-10-18", "BUF", 1), undefined);
  // A missing original identity must still disable the entire overlay.
  const partial = x.artFrom({
    ...tables,
    players: tables.players.replace("11879,1996-10-08", "11879,1995-10-08"),
  });
  assert.ok([...partial.teams.values()].every((t) => !t.current));
  assert.ok(partial.freeAgents.some((p) => p.name === "Cal Petersen" && p.birth === "1994-10-19"));
});

test("supplied careers apply the last known assignment, preserve active and future pay and do not replay moves at load", async () => {
  const { x, tables } = await setup();
  const art = x.artFrom(tables);
  const teams = [...art.teams.values()];
  const before = structuredClone(teams);
  const start = (seed) =>
    x.createLeague({ ...x.defaultConfig(), seed }, undefined, teams, art.freeAgents);
  for (const seed of [26, 11879]) {
    const l = start(seed);
    assert.ok(l.source.label.includes(x.openingRefreshDate));
    assert.deepEqual(teams, before);
    const people = Object.values(l.players);
    const verify = (name, birth, club, dest) => {
      const rows = people.filter((p) => p.name === name && p.birth === birth);
      assert.equal(rows.length, 1, name);
      const p = rows[0];
      assert.equal(x.clubOf(l, p.clubId).short, club, name);
      assert.equal(p.status, dest, name);
      assert.equal(p.assignment, undefined);
      assert.equal(p.minorSalary, undefined);
      return p;
    };
    for (const [, key, club, dest] of x.assignmentChanges) {
      const p = verify("Player " + key.split("-")[0], key.slice(-10), club, dest);
      assert.equal(x.hit(p), x.opening.get(key).salary);
    }
    for (const { club, player: a } of x.additionsDec30) {
      const p = verify(a.name, a.birth, club, a.assignment);
      assert.equal(p.contract.salary, a.salary);
      assert.equal(p.contract.minorSalary, a.minorSalary);
      assert.equal(p.contract.years, a.years);
      assert.equal(p.contract.entry, club !== "DAL");
      assert.equal(p.openingRookie, club === "DAL" ? undefined : 2026);
      assert.equal(p.contract.next, undefined);
    }
    assert.ok(
      people.some(
        (p) => p.name === "Cal Petersen" && p.birth === "1997-10-19" && p.status === "free",
      ),
    );
    const meier = verify("Player 11879", "1996-10-08", "NJD", "club");
    assert.equal(x.hit(meier), 8_800_000);
    assert.equal(meier.contract.years, 5);
    // These are 2026-27 affiliate rates, never the 2027-28 extension rates.
    const rates = new Map([
      ["22549", 82500],
      ["25482", 82500],
      ["27883", 300000],
      ["29694", 82500],
      ["31151", 82500],
      ["31439", 85000],
    ]);
    for (const deal of x.openingExtensions) {
      const p = people.find((p) => p.name === "Player " + deal.id);
      assert.equal(p.contract.salary, x.opening.get(deal.id + "-" + deal.birth).salary);
      if (rates.has(deal.id)) {
        assert.equal(p.contract.minorSalary, rates.get(deal.id), deal.id);
        assert.equal(p.minorSalary, undefined);
        rates.delete(deal.id);
      }
      assert.deepEqual(p.contract.next, { years: deal.years, salary: deal.capHit });
      assert.equal(l.season + p.contract.years, deal.startSeason);
    }
    assert.equal(rates.size, 0);
    for (const club of l.clubs) {
      assert.equal(x.roster(l, club.id).length, l.config.roster, club.short);
      assert.ok(x.payroll(l, club.id).contracts <= 50, club.short);
      for (const where of ["club", "minors"]) {
        const roster = x.roster(l, club.id, where);
        for (const [kind, n] of [
          ["G", 2],
          ["D", 6],
          ["F", 12],
        ])
          assert.ok(
            roster.filter((p) => x.kindOf(p) === kind).length >= n,
            club.short + " " + where + " " + kind,
          );
      }
    }
    const reload = () => x.checkLeague(JSON.parse(JSON.stringify(l)));
    const saved = reload();
    for (const p of people.filter((p) => p.contract)) {
      assert.deepEqual(saved.players[p.id].contract, p.contract);
      assert.equal(saved.players[p.id].status, p.status);
    }
    const metsa = people.find((p) => p.name === "Player 27883");
    delete metsa.contract.minorSalary;
    assert.equal(reload().players[metsa.id].contract.minorSalary, undefined);
    meier.contract.salary = 7_000_000;
    assert.equal(reload().players[meier.id].contract.salary, 7_000_000);
  }
});
