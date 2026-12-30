const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["careerBoardScope", "careerMetrics"].map((n) => import(f + n + ".mts")),
    )),
  );

const standingsGap = "Some seasons lack complete standings for comparison.";

function fixture() {
  const id = "fixture-career";
  const red = "Red Barns",
    blue = "Blue Bays";
  const row = (clubId, clubName, season, w, era = "3v3") => ({
    careerId: id,
    clubId,
    clubName,
    season,
    era,
    completed: true,
    regular: { gp: 20, w, l: 20 - w, otl: 0, t: 0, pts: w * 2, pointsPct: w / 20 },
    leaguePointsPct: 0.5,
    playoffs: { w: 4, l: 5 },
    playoffAppearance: true,
    roundsWon: 1,
    playoffSeries: [],
    champion: false,
    runnerUp: false,
    leagueLeader: false,
    honors: [
      {
        careerId: id,
        clubId,
        season,
        playerId: "honor-" + season,
        playerName: "Skater",
        name: "League award",
        value: "5 points",
      },
    ],
    honorsComplete: true,
  });
  const draft = (clubId, year, games, playerId) => ({
    careerId: id,
    clubId,
    playerId,
    playerName: "Draft " + clubId,
    draftYear: year,
    overallPick: 21,
    games,
    seasons: 4,
    expected: null,
    observedOverall: null,
    shortfall: null,
    opportunity: [],
  });
  const currentPick = {
    ...draft("red", 2030, 62, "red-pick"),
    expected: [87, 90],
    observedOverall: 78,
    shortfall: 9,
  };
  const formerPick = draft("blue", 2029, 160, "blue-pick");
  const development = {
    careerId: id,
    clubId: "blue",
    playerId: "blue-growth",
    playerName: "Bays prospect",
    fromSeason: 2027,
    toSeason: 2028,
    fromOverall: 70,
    toOverall: 81,
    improvement: 11,
  };
  const snapshot = {
    careerId: id,
    clubId: "red",
    clubName: red,
    name: "GM fixture",
    date: "2030-06-27",
    startYear: 2026,
    commissioner: false,
    tenures: [
      { fromSeason: 2026, clubId: "red" },
      { fromSeason: 2027, clubId: "blue" },
      { fromSeason: 2029, clubId: "red" },
    ],
    seasons: [
      row("red", red, 2029, 11),
      row("blue", blue, 2028, 15),
      row("blue", blue, 2027, 12),
      row("red", red, 2026, 9, "tie"),
    ],
    development: [development],
    draft: [formerPick, currentPick],
  };
  return { snapshot, red, blue, development, currentPick, formerPick };
}

test("a return appointment adds each matching season and award once", async () => {
  const x = await load();
  const { snapshot, red, blue } = fixture();
  const before = JSON.stringify(snapshot);
  assert.deepEqual(x.careerBoardClubs(snapshot), [red, blue]);
  const all = x.careerBoardTotals([snapshot], {});
  assert.equal(all.regular.w, 47);
  const filtered = x.careerBoardTotals([snapshot, JSON.parse(before)], { club: red });
  assert.deepEqual(
    filtered.seasons.map((s) => s.season),
    [2029, 2026],
  );
  assert.deepEqual(
    filtered.honors.map((h) => h.clubId),
    ["red", "red"],
  );
  assert.equal(filtered.regular.gp, 40);
  assert.equal(filtered.regular.w, 20);
  assert.ok(!filtered.gaps.includes(standingsGap));
  assert.equal(filtered.draftSuccess.playerId, "red-pick");
  assert.equal(filtered.draftDisappointment.playerId, "red-pick");
  assert.equal(filtered.development, null);

  const former = x.careerBoardTotals([snapshot], { club: blue });
  assert.deepEqual(
    former.seasons.map((s) => s.season),
    [2028, 2027],
  );
  assert.equal(former.regular.w, 27);
  assert.equal(former.draftSuccess.playerId, "blue-pick");
  assert.equal(former.draftSuccess.expected, null);
  assert.equal(former.draftDisappointment, null);
  assert.equal(former.development.playerId, "blue-growth");
  assert.ok(!former.gaps.includes(standingsGap));
  assert.equal(JSON.stringify(snapshot), before);
});

test("club and era apply together and player stories keep their recorded club labels", async () => {
  const x = await load();
  const { snapshot, red, blue, development, formerPick, currentPick } = fixture();
  assert.equal(x.careerStoryClub(snapshot, development), blue);
  assert.equal(
    x.careerStoryClub(snapshot, formerPick),
    blue,
    "the outgoing job made the June pick",
  );
  assert.equal(x.careerStoryClub(snapshot, currentPick), red);
  assert.equal(x.careerStoryClub(undefined, formerPick), "BLUE");
  const oldEra = x.careerBoardTotals([snapshot], { club: red, era: "tie" });
  assert.deepEqual(
    oldEra.seasons.map((s) => s.season),
    [2026],
  );
  assert.equal(oldEra.draftSuccess, null);
  assert.ok(!oldEra.gaps.includes(standingsGap));
  assert.equal(x.careerBoardSnapshot(snapshot, { club: blue, era: "tie" }), null);
  const mislabeledCurrent = {
    ...snapshot,
    seasons: snapshot.seasons.map((s) => (s.season === 2028 ? { ...s, clubName: "Old Bays" } : s)),
  };
  assert.equal(x.careerStoryClub(mislabeledCurrent, formerPick), "Old Bays");
});

test("the standings note identifies known missing records only inside the chosen scope", async () => {
  const x = await load();
  const { snapshot, red, blue } = fixture();
  const partial = { ...snapshot, seasons: snapshot.seasons.filter((s) => s.season !== 2028) };
  assert.ok(x.careerBoardTotals([partial], { club: blue }).gaps.includes(standingsGap));
  assert.ok(!x.careerBoardTotals([partial], { club: red }).gaps.includes(standingsGap));
  const noTable = {
    ...snapshot,
    seasons: snapshot.seasons.map((s) => (s.season === 2029 ? { ...s, regular: null } : s)),
  };
  assert.ok(x.careerBoardTotals([noTable], { club: red }).gaps.includes(standingsGap));
  assert.ok(!x.careerBoardTotals([noTable], { club: red, era: "tie" }).gaps.includes(standingsGap));
});

test("newest summaries win before filtering, and legacy single-club summaries keep their totals", async () => {
  const x = await load();
  const { snapshot, blue, red } = fixture();
  const older = { ...snapshot, date: "2030-06-26" };
  const current = {
    ...snapshot,
    startYear: 2029,
    tenures: undefined,
    seasons: snapshot.seasons.slice(0, 1),
    draft: snapshot.draft.filter((d) => d.clubId === "red"),
    development: [],
  };
  assert.deepEqual(x.careerBoardClubs(current), [red]);
  assert.equal(x.careerBoardSnapshot(current, {}), current);
  assert.deepEqual(x.careerBoardTotals([current], {}), x.aggregateCareer([current]));
  assert.deepEqual(x.careerBoardTotals([current], { club: red }), x.aggregateCareer([current]));
  assert.equal(x.careerBoardTotals([older, current], { club: blue }).regular.gp, 0);
  assert.equal(x.careerBoardTotals([current, older], { club: blue }).seasons.length, 0);
});
