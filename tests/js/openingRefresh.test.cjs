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

test("The complete overlay keeps the original identity gate and skips unsupported NHL contracts", async () => {
  const { x, tables } = await setup();
  const depth = [...x.opening].filter(([key, row]) =>
    x.skipOpeningDepth(key, row.club, row.salary),
  );
  assert.equal(depth.length, 34);
  const art = x.artFrom(tables);
  const candidates = [...art.teams.values()].flatMap((team) => team.current);
  assert.equal(candidates.length, 1531);
  assert.equal(candidates.filter((p) => p.salary > 0).length, 1320);
  for (const [key, row] of depth) {
    assert.equal(row.salary, 0);
    assert.equal(x.skipOpeningDepth(key, row.club, 850000), false);
    assert.equal(x.skipOpeningDepth(key, "OTHER", 0), false);
    assert.equal(x.skipOpeningDepth(key + "0", row.club, 0), false);
    const name = "Player " + key.split("-")[0];
    assert.ok(!candidates.some((p) => p.name === name), key);
    assert.ok(!art.freeAgents.some((p) => p.name === name), key);
  }
  // Even an excluded player is required to identify the correct snapshot.
  const incomplete = x.artFrom({
    ...tables,
    players: tables.players.replace("13611,1998-10-16", "13611,1998-10-15"),
  });
  assert.ok([...incomplete.teams.values()].every((t) => !t.current && !t.affiliateOnly));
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
    const farm = people.filter((p) => p.ahlDeal);
    assert.equal(farm.length, 25);
    assert.equal(farm.filter((p) => p.ahlDeal.through).length, 1);
    assert.equal(farm.find((p) => p.name === "Player 11571").ahlDeal.through, 2027);
    for (const p of farm) {
      assert.equal(p.clubId, null);
      assert.equal(p.contract, null);
      assert.equal(p.ahlDeal.salary, undefined);
      assert.equal(p.status, "affiliate");
      assert.throws(() => x.callUp(l, p.id), /NHL contract/);
    }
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
      assert.equal(p.contract.entry, a.entrySeason !== undefined);
      assert.equal(p.entrySeason, undefined);
      if (a.entrySeason) {
        assert.equal(p.firstDeal.season, a.entrySeason);
        assert.equal(x.needsWaivers(l, p), false);
      }
      assert.equal(p.openingRookie, a.rookieEligible ? 2026 : undefined);
      assert.equal(p.contract.next, undefined);
    }
    assert.ok(
      people.some(
        (p) => p.name === "Cal Petersen" && p.birth === "1997-10-19" && p.status === "free",
      ),
    );
    for (const [name, club, hit, minor, years, first] of [
      ["Jack Anderson", "DAL", 1050000, 85000, 2, 2026],
      ["Christian Fitzgerald", "DAL", 952500, 85000, 1, 2026],
      ["Emil Hemming", "DAL", 941667, 85000, 3, 2024],
      ["Angus MacDonell", "DAL", 950000, 82500, 2, 2025],
      ["Aram Minnetian", "DAL", 1075000, 82500, 3, 2026],
      ["Matthew Andonovski", "OTT", 924166, 82500, 2, 2024],
      ["Blake Montgomery", "OTT", 1075000, 85000, 3, 2026],
      ["Hoyt Stanley", "OTT", 1075000, 82500, 3, 2026],
      ["Kashawn Aitcheson", "NYI", 1075000, 85000, 3, 2026],
      ["Cole Eiserman", "NYI", 1075000, 85000, 3, 2026],
      ["Attilio Biasca", "BOS", 980000, 85000, 2, 2026],
    ]) {
      const p = people.find((p) => p.name === name);
      assert.equal(x.clubOf(l, p.clubId).short, club, name);
      assert.equal(p.status, "minors", name);
      assert.equal(p.contract.openingHit, hit, name);
      assert.equal(p.contract.minorSalary, minor, name);
      assert.equal(p.contract.years, years, name);
      assert.equal(p.firstDeal.season, first, name);
    }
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
      if (["DAL", "OTT", "NYI", "WSH"].includes(club.short))
        assert.ok(
          people.filter((p) => p.clubId === club.id).every((p) => p.contract?.openingHit > 0),
          club.short,
        );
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

test("Dec 30 UFA matches require positive evidence and a complete opening roster", async () => {
  const { x, tables } = await setup();
  const names = [
    "James Van Riemsdyk",
    "Travis Hamonic",
    "Austin Watson",
    "Tanner Pearson",
    "Jonathan Drouin",
  ];
  const candidates = [
    "6399,1989-05-04,James,Van Riemsdyk,LW,25,,",
    "6736,1990-08-16,Travis,Hamonic,RD,3,,",
    "7552,1992-01-13,Austin,Watson,RW,52,,",
    "8839,1992-08-10,Tanner,Pearson,LW,27,,",
    "10832,1995-03-28,Jonathan,Drouin,LW,27,,",
    "6391,1991-08-02,Evander,Kane,LW,9,,",
    "12431,1998-04-19,Patrik,Laine,RW,29,,",
  ];
  const players = [tables.players, ...candidates].join("\n");
  const art = x.artFrom({ ...tables, players });
  assert.deepEqual(
    art.freeAgents.filter((p) => p.openingOnly).map((p) => p.name),
    names,
  );
  const teams = [...art.teams.values()];
  const config = { ...x.defaultConfig(), seed: 47 };
  const start = (config) => x.createLeague(config, undefined, teams, art.freeAgents);
  const l = start(config);
  const reload = x.checkLeague(JSON.parse(JSON.stringify(l)));
  for (const name of names) {
    const rows = Object.values(reload.players).filter((p) => p.name === name);
    assert.equal(rows.length, 1);
    const [p] = rows;
    assert.equal(p.status, "free");
    assert.ok(p.real && p.estimatedRating);
    assert.ok(!p.contract && !p.clubId && !("openingOnly" in p));
    assert.ok(x.talksWith(reload, p).demand.salary > 0);
  }
  const supplied = (l) => Object.values(l.players).filter((p) => names.includes(p.name));
  const old = start({ ...config, startYear: 2025 });
  assert.equal(supplied(old).length, 0);
  assert.equal(supplied(x.checkLeague(JSON.parse(JSON.stringify(old)))).length, 0);
  assert.equal(supplied(start({ ...config, clubIdentity: false })).length, 0);
  const partial = x.artFrom({
    ...tables,
    players: players.replace("11879,1996-10-08", "11879,1994-10-08"),
  });
  assert.ok(!partial.freeAgents.some((p) => p.openingOnly));
});

test("market records reject conflicting identities, rights and club assignments in either row order", async () => {
  const { x, tables } = await setup();
  const [header, ...base] = tables.players.split("\n");
  const unsafe = [
    "6399,1989-05-04,James,Van Riemsdyk,LW,25,,,RFA",
    "6736,1990-08-16,Travis,Hamonic,RD,3,,,,DET",
    "7552,1992-01-13,Austin,Watson,RW,52,SHL,",
    "8839,1992-08-10,Tanner,Pearson,LW,27,AHL,Assigned",
    "10832,1995-03-28,Wrong,Drouin,LW,27,,",
    "6391,1991-08-02,Evander,Kane,LW,9,,UFA,RFA",
    "123,1988-03-01,Alias,One,LW,25,NHL,UFA",
    "123,1991-02-01,Alias,Two,RW,27,AHL,Other",
    "124,1991-03-08,Other,Player,LW,25,NHL,UFA",
    "125,1991-03-08,Other,Player,LW,0,SHL,Other",
    "126,1993-03-02,Signed,Player,RW,22,,UFA,,,signed",
  ];
  for (const rows of [unsafe, [...unsafe].reverse()]) {
    const art = x.artFrom({
      ...tables,
      players: [header + ",status,rights_team,contract", ...base, ...rows].join("\n"),
    });
    assert.ok(art.freeAgents.every((p) => p.name === "Cal Petersen"));
  }
});

test("unassigned source rows replace opening depth once and retain exclusions across reload", async () => {
  const { x, tables } = await setup();
  const [header, ...rows] = tables.players.split("\n");
  const entry = (id, name, flags = "") =>
    [id, "1995-02-03", name, "Fixture", "LW", 27, "", "", "exhibitionplayerbiotable", flags].join(
      ",",
    );
  const players = [
    header + ",source_table,rights",
    ...rows,
    entry(98760, "Una"),
    entry(98761, "Held", "BOS"),
    entry(98762, "Twice"),
    entry(98763, "Twice"),
    "57061,2000-01-01,Jordan,NHL,LW,27,,,customplayerbiotable",
    "76854,1992-04-01,One,SDB_CLASS_NAME_1,C,27,,,exhibitionplayerbiotable",
  ].join("\n");
  const art = x.artFrom({ ...tables, players });
  const config = { ...x.defaultConfig(), seed: 47 };
  const start = () => x.createLeague(config, undefined, [...art.teams.values()], art.freeAgents);
  const l = start();
  assert.equal(l.openingMarket.rows, 6);
  assert.equal(l.openingMarket.held.length, 5);
  const free = Object.values(l.players).filter((p) => p.status === "free");
  const [p] = free.filter((p) => p.name === "Una Fixture");
  assert.ok(p.real && !p.contract);
  assert.equal(free.filter((p) => !p.real).length, 95);
  assert.equal(x.canTalk(l, p, l.user), null);
  assert.equal(free.filter((p) => p.name.endsWith(" Fixture")).length, 1);
  const loaded = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(loaded.openingMarket, l.openingMarket);
  assert.equal(loaded.players[p.id].name, p.name);
  assert.deepEqual(start().openingMarket, l.openingMarket);
  const generated = x.createLeague(config);
  assert.equal(generated.openingMarket, undefined);
  assert.equal(Object.values(generated.players).filter((p) => p.status === "free").length, 96);
});
