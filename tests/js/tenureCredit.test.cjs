const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const reload = (value) => JSON.parse(JSON.stringify(value));

async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["careerMetrics", "create", "core", "look", "records", "tenureCredit"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 12,
  });
  l.gm = {
    id: "00000000-0000-4000-8000-000000000012",
    name: "Fixture",
    age: 40,
    look: x.presets[0].look,
  };
  l.id += "-slot-00000000-0000-4000-8000-000000000010";
  const a = l.user;
  const [b, c, d] = l.clubs.filter((team) => team.id !== a).map((team) => team.id);
  const start = l.config.startYear;
  l.employment = {
    version: 1,
    jobs: {
      version: 1,
      careerId: l.id,
      gmId: l.gm.id,
      appointments: [{ id: "opening", date: x.seasonDates(start).open, clubId: a }],
    },
    starts: [start],
    files: [],
  };
  const move = (clubId, year) => {
    l.user = clubId;
    l.employment.jobs.appointments.push({
      id: "job-" + year,
      clubId,
      date: x.seasonDates(year - 1).camp,
    });
    l.employment.starts.push(year);
  };
  const camp = (year) => {
    l.season = year;
    l.date = x.seasonDates(year - 1).camp;
    l.phase = "Training camp";
    l.schedule = [];
    l.stats = {};
  };
  return { x, l, a, b, c, d, start, move, camp };
}

function archived(l, year, winner, other, opponents, winByTeam, honored) {
  return {
    year,
    champion: winner,
    runnerUp: other,
    best: { clubId: winner, pts: 2 * winByTeam[winner] },
    standings: l.clubs.map(({ id }) => {
      const w = winByTeam[id] ?? 14;
      return { clubId: id, gp: 28, w, l: 28 - w, otl: 0, pts: w * 2, gf: 0, ga: 0 };
    }),
    series: [
      { round: 1, clubs: [winner, opponents[0]], wins: [4, 1] },
      { round: 1, clubs: [other, opponents[1]], wins: [4, 2] },
      { round: 2, clubs: [winner, other], wins: [4, 2] },
    ],
    leaders: honored.map(([p, clubId]) => ({ id: p.id, name: p.name, clubId, g: 2, a: 3 })),
    awards: honored.map(([p], i) => ({ name: "Trophy " + i, playerId: p.id, value: "5 points" })),
  };
}

test("A to B to A credits only the appointed club's completed results, awards and current games", async () => {
  const { x, l, a, b, c, d, start, move, camp } = await fixture();
  const home = x.roster(l, a)[0],
    away = x.roster(l, b)[0];
  const h0 = archived(l, start, a, b, [c, d], { [a]: 24, [b]: 4 }, [
    [home, a],
    [away, b],
  ]);
  const h1 = archived(l, start + 1, b, a, [d, c], { [a]: 5, [b]: 23 }, [
    [away, b],
    [home, a],
  ]);
  l.history = [h0];
  camp(start + 1);
  const before = x.careerSnapshot(l);
  move(b, start + 1);
  const afterMove = x.careerSnapshot(l, reload(before));
  assert.equal(afterMove.seasons[0].clubId, b);
  assert.deepEqual(afterMove.seasons[1], before.seasons[1]);

  l.history.unshift(h1);
  camp(start + 2);
  move(a, start + 2);
  l.phase = "Regular season";
  l.date = x.seasonDates(start + 2).open;
  l.schedule = [
    { id: "open", date: l.date, home: a, away: b, result: { score: [1, 0], finish: "REG" } },
  ];
  const control = JSON.stringify(l);
  const result = x.careerSnapshot(l, reload(afterMove));
  assert.equal(JSON.stringify(l), control);
  assert.ok(x.isCareerSnapshot(reload(result)));
  assert.deepEqual(
    result.seasons.map((s) => [s.season, s.clubId, s.regular.w]),
    [
      [start + 2, a, 1],
      [start + 1, b, 23],
      [start, a, 24],
    ],
  );
  const total = x.aggregateCareer([result]);
  assert.equal(total.regular.w, 48);
  assert.equal(total.championships, 2);
  assert.equal(total.roundsWon, 4);
  assert.deepEqual(total.playoffs, { w: 16, l: 6 });
  assert.deepEqual(
    total.honors.map((h) => [h.season, h.clubId, h.playerId]),
    [
      [start + 1, b, away.id],
      [start, a, home.id],
    ],
  );
  const miscredited = reload(result);
  miscredited.seasons[1].clubId = a;
  assert.equal(x.isCareerSnapshot(miscredited), false);
});

test("draft ownership follows the June job, former scouting stays private and earned development survives an exact camp move", async () => {
  const { x, l, a, b, c, d, start, move, camp } = await fixture();
  const [home, homeDraft, wrongDraft] = x.roster(l, a);
  const awayDraft = x.roster(l, b)[0];
  const dated = start + 2;
  homeDraft.drafted = { year: dated, round: 1, overall: 5, clubId: a };
  homeDraft.career = [{ ...x.blank(dated, false, a), gp: 20 }];
  homeDraft.growth = [{ season: dated, overall: 77 }];
  wrongDraft.drafted = { year: dated + 1, round: 1, overall: 2, clubId: a };
  wrongDraft.career = [{ ...x.blank(dated + 1, false, a), gp: 21 }];
  awayDraft.drafted = { year: dated + 1, round: 2, overall: 13, clubId: b };
  awayDraft.career = [{ ...x.blank(dated + 1, false, b), gp: 18 }];
  awayDraft.growth = [{ season: dated + 1, overall: 73 }];
  home.career = [{ ...x.blank(start, false, a), gp: 25 }];
  home.growth = [
    { season: start, overall: 73 },
    { season: start + 1, overall: 79 },
  ];
  l.scouting.peaks = {
    [home.id]: [
      [start, 78, 90, "Moderate", []],
      [start + 1, 82, 93, "High", []],
    ],
  };
  l.scouting.drafted = {
    [homeDraft.id]: [dated + "-06-26", 81, 93, "High"],
    [awayDraft.id]: [dated + 1 + "-06-26", 83, 94, "High"],
  };
  l.history = [
    archived(l, start + 1, a, b, [c, d], { [a]: 20, [b]: 8 }, []),
    archived(l, start, a, b, [c, d], { [a]: 22, [b]: 6 }, []),
  ];
  camp(dated);
  const atOldClub = x.careerSnapshot(l);
  assert.equal(atOldClub.draft.find((pick) => pick.playerId === homeDraft.id).expected[0], 81);
  assert.equal(atOldClub.development[0].improvement, 6);
  move(b, dated);
  l.scouting.peaks = {};
  const atNewClub = x.careerSnapshot(l, reload(atOldClub));
  assert.strictEqual(atNewClub.development[0].clubId, a);
  assert.deepEqual(
    atNewClub.draft.map((p) => [p.playerId, p.clubId, p.expected, p.observedOverall]),
    [[homeDraft.id, a, null, null]],
  );

  l.history.unshift(archived(l, dated, b, a, [d, c], { [a]: 7, [b]: 21 }, []));
  camp(dated + 1);
  const atB = x.careerSnapshot(l, reload(atNewClub));
  assert.equal(atB.draft.find((pick) => pick.playerId === awayDraft.id).expected[0], 83);
  move(a, dated + 1);
  const returned = x.careerSnapshot(l, reload(atB));
  assert.ok(x.isCareerSnapshot(reload(returned)));
  assert.deepEqual(
    returned.draft.map((p) => [p.playerId, p.clubId, p.games, p.expected, p.shortfall]),
    [
      [homeDraft.id, a, 20, null, null],
      [awayDraft.id, b, 18, null, null],
    ],
  );
  assert.equal(returned.development[0].clubId, a);
  const leaked = reload(returned);
  leaked.draft[0].expected = [81, 93];
  assert.equal(x.isCareerSnapshot(leaked), false);
});

test("malformed or unsupported tenures withhold all credit while a legacy career keeps its original shape", async () => {
  const { x, l, a, b, c, d, start, move, camp } = await fixture();
  l.history = [archived(l, start, a, b, [c, d], { [a]: 20, [b]: 8 }, [])];
  camp(start + 1);
  move(b, start + 1);
  const good = reload(l);
  for (const alter of [
    (s) => {
      s.employment.starts[0] -= 1;
    },
    (s) => {
      s.employment.starts[1] -= 1;
    },
    (s) => {
      s.employment.starts.push(start + 2);
    },
    (s) => {
      s.employment.jobs.appointments[1].date = x.addDays(s.date, -1);
    },
    (s) => {
      s.employment.jobs.appointments[0].date = x.addDays(s.employment.jobs.appointments[0].date, 1);
    },
    (s) => {
      s.employment.jobs.appointments[1].clubId = null;
    },
    (s) => {
      s.employment.jobs.gmId = "Wrong GM";
    },
    (s) => {
      s.user = c;
    },
  ]) {
    const broken = reload(good);
    alter(broken);
    assert.equal(x.careerTenures(broken), null);
    const snapshot = x.careerSnapshot(broken);
    assert.equal(snapshot.tenures, null);
    assert.ok(x.isCareerSnapshot(reload(snapshot)));
    assert.deepEqual(snapshot.seasons, []);
    assert.equal(x.aggregateCareer([snapshot]).regular.gp, 0);
    assert.match(x.aggregateCareer([snapshot]).gaps[0], /Club tenure is unavailable/);
  }
  const legacy = reload(good);
  delete legacy.employment;
  const snapshot = x.careerSnapshot(legacy);
  assert.equal(x.careerTenures(legacy), undefined);
  assert.ok(!("tenures" in snapshot));
  assert.equal(snapshot.seasons[1].clubId, legacy.user);
  assert.ok(x.isCareerSnapshot(reload(snapshot)));
});
