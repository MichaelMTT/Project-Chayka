const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["careerMetrics", "core", "create", "records"].map((name) => import(f + name + ".mts")),
    )),
  );

const league = (x, extra = {}) =>
  x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 26,
    ...extra,
  });

const opponent = (l) => l.clubs.find((c) => c.id !== l.user).id;
const game = (l, i, score, finish = "REG", series) => ({
  id: "fixture-" + i,
  date: l.date,
  home: l.user,
  away: opponent(l),
  ...(series && { series }),
  ...(score && { result: { score, finish } }),
});
const standing = (clubId, [w, l, otl = 0, t = 0]) => ({
  clubId,
  gp: w + l + otl + t,
  w,
  l,
  otl,
  t,
  pts: 2 * w + otl + t,
  gf: 0,
  ga: 0,
});
const archived = (l, year, own, others, extra = {}) => ({
  year,
  champion: opponent(l),
  runnerUp: l.clubs.filter((c) => c.id !== l.user)[1].id,
  best: { clubId: opponent(l), pts: 0 },
  standings: l.clubs.map((c) => standing(c.id, c.id === l.user ? own : others)),
  awards: [],
  ...extra,
});
const roundTrip = (s) => JSON.parse(JSON.stringify(s));

test("counts historical ties and regulation, overtime and shootout losses under the actual rules", async () => {
  const x = await load();
  const l = league(x, { overtime: "4v4-tie" });
  l.schedule = [
    game(l, 1, [3, 1]),
    game(l, 2, [2, 3]),
    game(l, 3, [2, 3], "OT"),
    game(l, 4, [3, 3], "TIE"),
    game(l, 5, [4, 3], "OT"),
    game(l, 6),
    game(l, 7, [4, 3], "OT", "series"),
  ];
  const original = JSON.stringify(l);
  const s = x.careerSnapshot(l);
  const tally = x.aggregateCareer([s, roundTrip(s)]);
  assert.deepEqual(tally.regular, { gp: 5, w: 2, l: 1, otl: 1, t: 1, pts: 6, pointsPct: 0.6 });
  assert.equal(tally.seasonsManaged, 1);
  assert.equal(tally.completedSeasons, 0);
  assert.equal(tally.playoffAppearances, 1);
  assert.deepEqual(tally.playoffs, { w: 1, l: 0 });
  assert.equal(tally.bestSeason, null);
  assert.equal(tally.worstSeason, null);
  assert.equal(JSON.stringify(l), original, "observation must not change the save or RNG");
  assert.ok(x.isCareerSnapshot(roundTrip(s)));

  const old = league(x, { seed: 27, overtime: "5v5-tie" });
  old.schedule = [game(old, 1, [2, 3], "OT"), game(old, 2, [3, 3], "TIE")];
  const current = league(x, { seed: 28 });
  current.schedule = [game(current, 1, [2, 3], "SO")];
  const newer = x.careerSnapshot(current);
  const earlier = x.careerSnapshot(old);
  const combined = x.aggregateCareer([s, earlier, newer]);
  assert.deepEqual(combined.regular, { gp: 8, w: 2, l: 2, otl: 2, t: 2, pts: 8, pointsPct: 0.5 });
  assert.equal(combined.seasonsManaged, 3);
});

test("normalizes completed seasons across schedule lengths and era point environments and excludes the live season", async () => {
  const x = await load();
  const high = league(x, { seed: 31, overtime: "tie" });
  const recent = league(x, { seed: 32, overtime: "3v3" });
  high.history = [archived(high, high.season, [12, 8], [10, 10])];
  recent.history = [archived(recent, recent.season, [40, 16, 24], [36, 14, 30])];
  recent.season++;
  recent.schedule = [game(recent, 1, [7, 0])];
  const tally = x.aggregateCareer([x.careerSnapshot(high), x.careerSnapshot(recent)]);
  assert.equal(tally.completedSeasons, 2);
  assert.equal(tally.regular.gp, 101);
  assert.equal(tally.bestSeason.careerId, high.id);
  assert.equal(tally.worstSeason.careerId, recent.id);
  assert.equal(tally.worstSeason.season, recent.season - 1);
  assert.equal(tally.seasons[0].regular.pointsPct, 1);
  assert.equal(tally.bestSeason.regular.pointsPct, 0.6);
  assert.equal(tally.worstSeason.regular.pointsPct, 0.65);
  assert.ok(tally.gaps.some((g) => g.includes("playoff series")));
});

test("preserves known archived rounds, finals, championships and honors once across history and live schedules", async () => {
  const x = await load();
  const l = league(x, { name: "A private entered name" });
  const [rival, second, third] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  const player = Object.values(l.players).find((p) => p.clubId === l.user);
  l.schedule = [game(l, 1, [1, 0]), game(l, 2, [8, 1], "REG", "near")];
  l.history = [
    archived(l, l.season, [18, 9, 1], [14, 14], {
      champion: l.user,
      runnerUp: rival,
      series: [
        { round: 1, clubs: [l.user, second], wins: [3, 1] },
        { round: 1, clubs: [rival, third], wins: [3, 2] },
        { round: 2, clubs: [rival, l.user], wins: [2, 3] },
      ],
      leaders: [{ id: player.id, name: player.name, clubId: l.user, g: 3, a: 4 }],
      awards: [
        { name: "Scoring champion", name2: "points", playerId: player.id, value: "7 points" },
        { name: "Top goalie", name2: "save percentage", playerId: "lost-player", value: ".910" },
      ],
      best: { clubId: l.user, pts: 37 },
    }),
  ];
  player.clubId = rival; // Current ownership is not evidence of who won a past honor.
  const s = x.careerSnapshot(l);
  const totals = x.aggregateCareer([s]);
  assert.equal(s.seasons.length, 1);
  assert.equal(s.seasons[0].regular.gp, 28);
  assert.equal(totals.roundsWon, 2);
  assert.equal(totals.playoffAppearances, 1);
  assert.equal(totals.championships, 1);
  assert.equal(totals.finals, 1);
  assert.equal(totals.leagueLeaders, 1);
  assert.deepEqual(totals.playoffs, { w: 6, l: 3 });
  assert.deepEqual(
    s.seasons[0].playoffSeries.map((r) => [r.round, r.opponentId, r.result]),
    [
      [1, second, "won"],
      [2, rival, "won"],
    ],
  );
  assert.deepEqual(
    totals.honors.map((h) => [h.name, h.playerId, h.playerName]),
    [["Scoring champion", player.id, player.name]],
  );
  assert.ok(totals.gaps.some((g) => g.includes("awards")));
  assert.ok(!JSON.stringify(s).includes(l.config.name));
});

test("legacy playoff totals remain unknown except for evidenced finals, and a compatible checkpoint can fill gaps", async () => {
  const x = await load();
  const l = league(x);
  const [rival, beaten, other] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  const originalSeason = l.season;
  const completed = archived(l, originalSeason, [20, 8], [14, 14], {
    champion: rival,
    runnerUp: l.user,
    series: [
      { round: 1, clubs: [l.user, beaten], wins: [3, 0] },
      { round: 1, clubs: [rival, other], wins: [3, 2] },
      { round: 2, clubs: [rival, l.user], wins: [3, 2] },
    ],
  });
  l.history = [completed];
  const before = x.careerSnapshot(l);
  l.history = [
    archived(l, originalSeason, [20, 8], [14, 14], { champion: rival, runnerUp: l.user }),
  ];
  l.season++;
  const missed = x.careerSnapshot(l);
  const old = missed.seasons.find((s) => s.season === originalSeason);
  assert.equal(old.playoffAppearance, true);
  assert.equal(old.playoffs, null);
  assert.equal(old.roundsWon, null);
  assert.equal(x.aggregateCareer([missed]).finals, 1);
  const filled = x.careerSnapshot(l, roundTrip(before));
  assert.deepEqual(filled.seasons.find((s) => s.season === originalSeason).playoffs, {
    w: 5,
    l: 3,
  });
  assert.equal(x.aggregateCareer([filled]).roundsWon, 1);
  l.history[0].series = [completed.series.at(-1)];
  const partial = x.careerSnapshot(l).seasons.find((s) => s.season === originalSeason);
  assert.equal(partial.playoffAppearance, true);
  assert.equal(partial.playoffSeries.length, 1);
  assert.equal(partial.playoffs, null, "one recorded series is not a complete playoff run");
  assert.equal(partial.roundsWon, null);

  l.history[0].standings[0] = standing(l.user, [19, 9]);
  const incompatible = x.careerSnapshot(l, before);
  assert.equal(incompatible.seasons.find((s) => s.season === originalSeason).playoffs, null);
  l.history[0].standings = [];
  const missing = x.careerSnapshot(l);
  assert.equal(missing.seasons.find((s) => s.season === originalSeason).regular, null);
  assert.ok(x.aggregateCareer([missing]).gaps.some((g) => g.includes("standings")));
});

test("player development uses adjacent recorded camp values, club attribution and observed regular-season use", async () => {
  const x = await load();
  const l = league(x);
  const [p, rivalDevelopment, tooLittleUsage] = Object.values(l.players).filter(
    (p) => p.clubId === l.user,
  );
  l.season += 2;
  const season = l.season - 1;
  l.history = [archived(l, season, [16, 12], [14, 14])];
  l.scouting.peaks = {};
  for (const [player, final] of [
    [p, 77],
    [rivalDevelopment, 90],
    [tooLittleUsage, 88],
  ]) {
    player.growth = [
      { season, overall: 65 },
      { season: season + 1, overall: final },
    ];
    l.scouting.peaks[player.id] = [
      [season, 73, 97, "Moderate", []],
      [season + 1, 74, 98, "High", []],
    ];
  }
  p.career = [{ ...x.blank(season, false, l.user), gp: 20 }];
  p.clubId = opponent(l); // Development in the evidenced earlier season is still attributed correctly.
  rivalDevelopment.career = [{ ...x.blank(season, false, opponent(l)), gp: 24 }];
  tooLittleUsage.career = [{ ...x.blank(season, false, l.user), gp: 2 }];
  const s = x.careerSnapshot(l);
  assert.deepEqual(
    s.development.map((d) => [d.playerId, d.improvement]),
    [[p.id, 12]],
  );
  assert.equal(x.aggregateCareer([s]).development.fromOverall, 65);
  assert.equal(x.aggregateCareer([s]).development.toOverall, 77);
  p.potential = 99;
  assert.deepEqual(x.careerSnapshot(l), s, "hidden potential must have no effect");
  delete l.scouting.peaks[p.id];
  assert.equal(x.careerSnapshot(l).development.length, 0);
});

function draftFixture(x, withInjury = false) {
  const l = league(x);
  const [p, acquired] = Object.values(l.players).filter(
    (p) => p.clubId === l.user && p.position !== "G",
  );
  p.drafted = { year: 2027, round: 1, overall: 3, clubId: l.user };
  p.birth = "2008-01-01";
  p.growth = Array.from({ length: 7 }, (_, i) => ({ season: 2027 + i, overall: 75 }));
  p.career = [
    { ...x.blank(2029, false, l.user), gp: 20 },
    { ...x.blank(2030, false, l.user), gp: 22 },
  ];
  p.injury = null;
  acquired.drafted = { year: 2027, round: 1, overall: 1, clubId: opponent(l) };
  acquired.career = [{ ...x.blank(2030, false, l.user), gp: 28 }];
  l.scouting.drafted = { [p.id]: ["2027-06-24", 87, 94, "High"] };
  let snapshot;
  for (const year of [2031, 2032, 2033]) {
    l.season = year;
    l.date = year + "-12-01";
    l.schedule = [0, 1, 2, 3].map((i) => game(l, i, [3, 1]));
    l.affiliate.schedule = [];
    l.stats = { [p.id]: { ...x.blank(year, false, l.user), gp: 3 } };
    p.away = withInjury && year === 2032 ? 28 : 0;
    snapshot = x.careerSnapshot(l, snapshot && roundTrip(snapshot));
    if (year < 2033) p.career.push({ ...l.stats[p.id] });
  }
  return { l, p, acquired, snapshot };
}

test("draft success is tied to the selecting team, and a shortfall needs healthy evidence and a contemporaneous expectation", async () => {
  const x = await load();
  const { l, p, acquired, snapshot } = draftFixture(x);
  const result = x.aggregateCareer([snapshot]);
  assert.equal(result.draftSuccess.playerId, p.id);
  assert.equal(result.draftSuccess.games, 51);
  assert.equal(result.draftSuccess.seasons, 5);
  assert.equal(result.draftDisappointment.playerId, p.id);
  assert.equal(result.draftDisappointment.shortfall, 12);
  assert.deepEqual(result.draftDisappointment.expected, [87, 94]);
  assert.equal(result.draftDisappointment.observedOverall, 75);
  assert.ok(!snapshot.draft.some((d) => d.playerId === acquired.id));
  assert.equal(
    x.aggregateCareer([x.careerSnapshot(l)]).draftDisappointment,
    null,
    "old saves lack annual injury evidence",
  );
  assert.equal(
    x.aggregateCareer([draftFixture(x, true).snapshot]).draftDisappointment,
    null,
    "a long injury blocks a verdict",
  );
  assert.equal(
    x.aggregateCareer([x.careerSnapshot(l, snapshot)]).draftDisappointment.shortfall,
    12,
    "same-day resaves keep prior evidence",
  );

  p.clubId = opponent(l);
  const traded = x.aggregateCareer([x.careerSnapshot(l, snapshot)]);
  assert.equal(traded.draftSuccess.playerId, p.id);
  assert.equal(traded.draftDisappointment, null);
  p.status = "retired";
  p.career = [];
  p.totals = { regular: { gp: 51, first: 2029, last: 2033, seasons: 5 } };
  delete l.stats[p.id];
  const retired = x.aggregateCareer([x.careerSnapshot(l, snapshot)]);
  assert.equal(retired.draftSuccess.games, 51);
  assert.equal(retired.draftDisappointment, null);
});

test("uses only the newest summary of a repeated career and rejects malformed cached data", async () => {
  const x = await load();
  const l = league(x);
  l.schedule = [game(l, 1, [1, 0])];
  const old = x.careerSnapshot(l);
  l.date = x.addDays(l.date, 1);
  l.schedule.push(game(l, 2, [2, 3]));
  const next = x.careerSnapshot(l);
  assert.equal(x.aggregateCareer([old, next, roundTrip(next)]).regular.gp, 2);
  for (const broken of [
    { ...next, seasons: [] },
    { ...next, seasons: [...next.seasons, ...next.seasons] },
    { ...next, seasons: [{ ...next.seasons[0], era: "unknown" }] },
    { ...next, seasons: [{ ...next.seasons[0], regular: { ...next.seasons[0].regular, w: -1 } }] },
    { ...next, draft: null },
    { ...next, date: "garbage" },
  ])
    assert.equal(x.isCareerSnapshot(broken), false);
  assert.ok(x.isCareerSnapshot(roundTrip(next)));
});
