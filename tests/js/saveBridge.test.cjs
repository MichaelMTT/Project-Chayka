const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "fromSave",
        "importer",
        "importReport",
        "lines",
        "market",
        "season",
        "storage",
      ].map((n) => import(f + n + ".mts")),
    )),
    await import("../../src/renderer/models/nhlClubs.mts"),
  );
const nicknames =
  "Bruins Sabres Red_Wings Panthers Canadiens Senators Lightning Maple_Leafs Hurricanes Blue_Jackets Devils Islanders Rangers Flyers Penguins Capitals Blackhawks Avalanche Stars Wild Predators Blues Mammoth Jets Ducks Flames Oilers Kings Sharks Kraken Canucks Golden_Knights"
    .split(" ")
    .map((n) => n.replace("_", " "));
const named = (p) =>
  [
    "Speed",
    "Passing",
    "Puck control",
    "Defensive awareness",
    "Strength",
    "Faceoffs",
    "Wrist shot accuracy",
  ].reduce((o, k, i) => ({ ...o, [k]: p + (i % 3) * 3 }), {});
/** A made-up save with the fields the bridge reads */
function save() {
  const players = [];
  const add = (owner, team, position, overall, more = {}) =>
    players.push({
      playerId: players.length,
      name: "Player " + players.length,
      owner,
      team,
      position,
      salary: 2_000_000,
      term: 3,
      statusCode: 0,
      ...more,
      bio: {
        birth: "2000-02-03",
        nationality: "Canada",
        hand: "Right",
        potential: "Top 9 F",
        overall,
        number: 12,
        draft: "2018 · Round 2 · Pick 40",
        attributes: named(overall),
        ...more.bio,
      },
    });
  const teams = {};
  nicknames.forEach((n, i) => {
    teams[i] = "City " + n;
    const kinds = "C C C C LW LW LW LW RW RW RW RW LD LD LD LD RD RD RD G G".split(" ");
    kinds.forEach((k, j) => add(i, i, k, 80 + (j % 8)));
    add(i, 40 + i, "C", 72);
    add(i, 100, "LW", 64, {
      statusCode: 1,
      term: 0,
      salary: 0,
      bio: { birth: "2007-05-05", potential: "Elite" },
    });
  });
  for (let i = 0; i < 200; i++)
    add(-1, -1, ["C", "LW", "RD", "G"][i % 4], 60 + (i % 14), { statusCode: 255 });
  add(-1, 100, "C", 58, { statusCode: 1 });
  return {
    controlledTeam: 5,
    teams,
    players,
    overview: {
      year: 2027,
      cap: 112_500_000,
      floor: 80_000_000,
      minimum: 900_000,
      simulationDate: "2027-11-02",
      season: { records: nicknames.map((_, team) => ({ team })) },
    },
  };
}

test("the players of a save become a league Blue Line can play", async () => {
  const x = await load(),
    d = save(),
    before = structuredClone(d);
  const sent = JSON.parse(JSON.stringify(x.handover(d)));
  assert.deepEqual(d, before, "the save is only read");
  const checked = x.readRosterFile(JSON.stringify(sent.file), "save.json");
  assert.deepEqual(checked.errors, []);
  const l = x.leagueFromFile(
    { ...x.defaultConfig(), seed: 4, ...sent.config },
    checked,
    sent.user,
    "test",
  );
  x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(l.user, "ott");
  assert.equal(l.season, 2027);
  assert.equal(l.config.cap, 112_500_000);
  // Each club keeps its real division rivals.
  assert.equal(
    new Set(l.clubs.slice(0, 8).map((c) => x.clubNamed(x.clubName(c)).division)).size,
    1,
  );
  for (const c of l.clubs) {
    assert.ok(x.repairLines(l, c).lines, c.id);
    assert.equal(x.roster(l, c.id, "minors").length, 1);
    const [r] = x.roster(l, c.id, "rights");
    assert.deepEqual(r.drafted, { year: 2018, round: 2, overall: 40, clubId: c.id });
    assert.equal(r.contract, null);
    assert.ok(x.entryDeal(r), "an unsigned pick can still sign an entry contract");
    assert.ok(r.potential > x.overall(r) + 10);
  }
  const free = Object.values(l.players).filter((p) => p.status === "free");
  assert.equal(free.filter((p) => p.position === "G").length, 16);
});

/** Adds a copy of the first player, a signed centre, with some fields changed */
const extra = (d, name, more = {}, bio = {}) =>
  d.players.push({
    ...structuredClone(d.players[0]),
    playerId: d.players.length,
    name,
    ...more,
    bio: { ...structuredClone(d.players[0].bio), ...bio },
  });

test("every player left out of an import is reported with one reason", async () => {
  const x = await load(),
    d = save();
  const base = x.reportFromSave(d);
  extra(d, "No Position", { position: "—" });
  extra(d, "No Overall", {}, { overall: null });
  extra(d, "No Salary", { salary: 0 });
  extra(d, "No Term", { term: 0 });
  extra(d, "Odd Club Status", { statusCode: 7 });
  extra(d, "Odd Free Status", { owner: -1, statusCode: 1 });
  extra(d, "Held Elsewhere", { owner: 40, statusCode: 0 });
  extra(d, "Low Goalie", { owner: -1, statusCode: 255, position: "G" }, { overall: 40 });
  d.teams[40] = "Farm Club";
  d.teams[-1] = "Unassigned";
  const r = x.reportFromSave(d),
    home = d.teams[0];
  const of = (name) => r.leftOut.filter((p) => p.name === name).map((p) => [p.outcome, p.club]);
  assert.deepEqual(of("No Position"), [["position", home]]);
  assert.deepEqual(of("No Overall"), [["overall", home]]);
  assert.deepEqual(of("No Salary"), [["contract", home]]);
  assert.deepEqual(of("No Term"), [["contract", home]]);
  assert.deepEqual(of("Odd Club Status"), [["clubStatus", home]]);
  assert.deepEqual(of("Odd Free Status"), [["freeStatus", undefined]]);
  assert.deepEqual(of("Held Elsewhere"), [["freeStatus", "Farm Club"]]);
  assert.deepEqual(of("Low Goalie"), [["limit", undefined]]);
  assert.equal(r.leftOut.length, base.leftOut.length + 8);
  assert.deepEqual(r.brought, base.brought);
});

test("players read are the players brought over plus the players left out", async () => {
  const x = await load(),
    d = save();
  const { file, report: r } = x.handover(d);
  assert.equal(r.read, d.players.length);
  assert.equal(r.read, x.broughtOver(r) + x.leftOut(r));
  // The report counts what is really in the file.
  assert.deepEqual(r.brought, {
    signed: file.players.filter((p) => p.club && !p.rights).length,
    rights: file.players.filter((p) => p.rights).length,
    unsigned: file.players.filter((p) => !p.club).length,
  });
  const names = (list) => list.map((p) => p.name).sort();
  assert.deepEqual(names([...file.players, ...r.leftOut]), names(d.players));
  // 200 free agents, 50 in each group, and room for 30 + 40 + 40 + 16. One more has another status.
  assert.equal(r.reasons.limit, 200 - 126);
  assert.equal(r.reasons.freeStatus, 1);
});

test("likely duplicates are listed and none is removed", async () => {
  const x = await load(),
    d = save();
  const before = x.handover(d);
  assert.deepEqual(before.report.duplicates, []);
  extra(d, " player  0");
  extra(d, "Player 0", {}, { birth: "1999-01-01" });
  extra(d, "Player 0", {}, { birth: null });
  const { file, report: r } = x.handover(d);
  assert.deepEqual(
    r.duplicates.map((g) => g.map((p) => p.name)),
    [["Player 0", " player  0"]],
  );
  assert.equal(r.noBirth, 1);
  assert.equal(file.players.length, before.file.players.length + 3);
});

test("converted ratings keep their order and give the wanted overall", async () => {
  const x = await load();
  let last = 0;
  for (let n = 50; n <= 99; n++) {
    const v = x.toScale(n, false);
    assert.ok(v >= last);
    last = v;
    for (const position of ["C", "LW", "RD", "G"]) {
      const p = { position, bio: { overall: n, attributes: named(n) } };
      const goal = x.toScale(n, position === "G"),
        got = x.overallAs({ goaltending: 0, ...x.ratingsFrom(p, goal) }, position);
      assert.ok(Math.abs(got - goal) <= 1, `${position} ${n}: ${got}, not ${goal}`);
    }
  }
});

test("growth comes on five days, never on a skipped one, and adds up to a year", async () => {
  const x = await load();
  const days = x.growthDays(2026);
  assert.equal(Object.keys(days).length, 5);
  assert.ok(Math.abs(Object.values(days).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  const grown = (steps) => {
    const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 9 });
    const young = Object.values(l.players).filter((p) => p.clubId && x.ageOf(l, p) < 23);
    const sum = () => young.reduce((n, p) => n + x.overall(p), 0) / young.length;
    const from = sum();
    for (const s of steps) x.develop(l, s);
    return sum() - from;
  };
  const monthly = grown(Array(12).fill(1)),
    five = grown(Object.values(days).map((s) => s * 12));
  assert.ok(monthly > 0.7 && Math.abs(monthly - five) < 0.5, `${monthly} and ${five}`);
});

test("the cap rises after the playoffs, and old careers without the rule keep theirs", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 9 });
  x.raiseCap(l);
  assert.equal(l.config.cap, 108_200_000);
  assert.equal(l.config.minimum, 885_000);
  assert.ok(Object.values(l.players).every((p) => !p.contract || p.contract.salary >= 885_000));
  delete l.config.capGrowth;
  x.raiseCap(l);
  assert.equal(l.config.cap, 108_200_000);
});
