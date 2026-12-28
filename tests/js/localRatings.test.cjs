const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
test("local ratings use the displayed scale once and retain draw skill", async () => {
  const { localRatings } = await import(f + "localRatings.mts");
  const { overallAs } = await import(f + "core.mts");
  const row = {
    overall: "88",
    hand: "Left",
    Faceoffs: "65",
    Speed: "96",
    Acceleration: "97",
    Agility: "95",
    Passing: "92",
  };
  for (const key of [
    "Slap shot accuracy",
    "Wrist shot accuracy",
    "Slap shot power",
    "Wrist shot power",
    "Offensive awareness",
    "Deking",
    "Puck control",
    "Hand eye",
    "Defensive awareness",
    "Stick checking",
    "Shot blocking",
    "Balance",
    "Body checking",
    "Strength",
  ])
    row[key] = "82";
  for (const pos of ["C", "LW", "RD"]) {
    const { ratings, shoots } = localRatings(row, pos);
    assert.equal(shoots, "L");
    assert.equal(overallAs(ratings, pos), 88);
    assert.equal(ratings.faceoffs, 65);
    assert.ok(ratings.skating > ratings.shooting);
  }
  // A flat source winger should not receive a shooting bonus over puck control.
  const flat = {
    ...row,
    overall: "82",
    Speed: "82",
    Acceleration: "82",
    Agility: "82",
    Passing: "82",
  };
  const base = localRatings(flat, "RW").ratings;
  const sniper = localRatings({ ...flat, "Wrist shot accuracy": "98" }, "RW").ratings;
  assert.equal(base.shooting, base.puck);
  assert.ok(sniper.shooting > base.shooting);
  assert.equal(overallAs(sniper, "RW"), 82);
  const defender = localRatings(row, "LD").ratings;
  const winger = localRatings(row, "RW").ratings;
  assert.ok(defender.defence - defender.shooting >= 10);
  assert.ok(winger.shooting > defender.shooting);
  assert.ok(winger.skating - winger.puck > 14);
  assert.equal(localRatings({ ...row, Speed: "" }, "C"), undefined);
  assert.equal(localRatings({ ...row, overall: "100" }, "G"), undefined);
  assert.equal(localRatings(row, "G").ratings.goaltending, 88);
  const elite = localRatings({ ...row, overall: "99", Faceoffs: "80" }, "C");
  assert.equal(overallAs(elite.ratings, "C"), 97);
});
test("a rated reserve earns a place before ability assignment and survives a save", async () => {
  const { createLeague, defaultConfig } = await import(f + "create.mts");
  const { artFrom, localTeams, looksFor } = await import(f + "art.mts");
  const { starting } = await import(f + "abilities.mts");
  const { checkLeague } = await import(f + "storage.mts");
  const clubs = ["city,nickname,short,division,field,trim"];
  const players = [
    "game_id,first_name,last_name,birth_date,portrait_id,league,team,position,jersey",
  ];
  const ratings = ["game_id,birth_date,portrait_id,overall,hand,Agility,Speed,Passing"];
  for (let i = 0; i < 8; i++) {
    clubs.push(["City", i, "X" + i, i >> 1, "#111111", "#dddddd"].join());
    for (let j = 1; j <= 23; j++) {
      const id = i * 100 + j;
      players.push(
        [
          id,
          "Test",
          id,
          j === 3 ? "2006-01-01" : "2000-01-01",
          id,
          "NHL",
          "City " + i,
          j <= 3 ? "G" : j <= 9 ? "LD" : "C",
          j,
        ].join(),
      );
      ratings.push(
        [
          id,
          j === 3 ? "2006-01-01" : "2000-01-01",
          id,
          j === 3 ? 94 : 78,
          "Right",
          82,
          81,
          80,
        ].join(),
      );
    }
  }
  const art = artFrom({
    clubs: clubs.join("\n"),
    players: players.join("\n"),
    ratings: ratings.join("\n"),
  });
  const teams = localTeams(art, looksFor(art, 8));
  // Complete the synthetic skaters with a uniform rating so the entire roster can be ranked.
  for (const team of teams)
    for (const p of team.players)
      if (p.position !== "G")
        p.ratings = {
          skating: 80,
          shooting: 80,
          passing: 80,
          puck: 80,
          defence: 80,
          physical: 80,
          faceoffs: 80,
          goaltending: 12,
        };
  const l = checkLeague(
    JSON.parse(
      JSON.stringify(
        createLeague(
          { ...defaultConfig(), clubs: 8, playoffClubs: 4, roster: 20, seed: 91 },
          undefined,
          teams,
        ),
      ),
    ),
  );
  const star = Object.values(l.players).find((p) => p.name === "Test 3");
  assert.equal(star.status, "club");
  assert.ok(star.contract.entry);
  assert.equal(star.contract.salary, Math.round((l.config.cap * 0.0095) / 25000) * 25000);
  const { payroll } = await import(f + "market.mts");
  for (const club of l.clubs) {
    const { used } = payroll(l, club.id);
    assert.ok(used >= l.config.floor && used <= l.config.cap);
  }
  assert.equal(star.ratings.goaltending, 94);
  assert.equal(star.shoots, "R");
  assert.deepEqual(star.abilities, starting(star));
  assert.ok(star.potential >= 94);
  assert.equal(l.clubs[0].lines.goalies[0], star.id);
});

test("rated young stars have room while veterans keep their current ceiling", async () => {
  const { makePlayer } = await import(f + "create.mts");
  const ratings = {
    skating: 94,
    shooting: 94,
    passing: 94,
    puck: 94,
    defence: 94,
    physical: 94,
    faceoffs: 94,
    goaltending: 12,
  };
  for (let rng = 1; rng <= 20; rng++) {
    const at = (age) => makePlayer({ rng, serial: 0 }, "C", 94, age, "2026-09-15", ratings);
    assert.ok(at(22).potential > 94);
    assert.ok(at(23).potential > 94);
    const max = { ...ratings, goaltending: 97 };
    assert.equal(makePlayer({ rng, serial: 0 }, "G", 97, 23, "2026-09-15", max).potential, 97);
    assert.equal(at(32).potential, 94);
  }
});
