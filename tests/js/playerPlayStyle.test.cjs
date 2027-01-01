const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = "../../src/renderer/sim/franchise/";
const { createLeague, defaultConfig } = require(path + "create.mts");
const { playerPlayStyle } = require(path + "playerPlayStyle.mts");
const { blank } = require(path + "records.mts");
const { checkLeague } = require(path + "storage.mts");

function fixture() {
  const league = createLeague({
    ...defaultConfig(),
    seed: 2821,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
  });
  const find = (position, own) =>
    Object.values(league.players).find(
      (p) => p.position === position && p.status === "club" && (p.clubId === league.user) === own,
    );
  const player = find("C", false);
  const own = find("C", true);
  const peers = Object.values(league.players)
    .filter((p) => p.position === "C" && p.status === "club" && p !== player && p !== own)
    .slice(0, 8);
  function record(p, adjustments = {}) {
    league.stats[p.id] = {
      ...blank(league.season, false, p.clubId),
      gp: 20,
      toi: 20 * 15 * 60,
      attempts: 60,
      passes: 540,
      ...adjustments,
    };
  }
  for (const peer of peers) record(peer);
  return { league, player, own, find, record };
}

test("same-position recorded attempts distinguish shot, mixed and pass tendencies", () => {
  const { league, player, record } = fixture();
  for (const [attempts, passes, tendency] of [
    [96, 504, "Higher shot share"],
    [65, 535, "Shot and pass mix"],
    [28, 572, "Higher pass share"],
  ]) {
    record(player, { attempts, passes });
    assert.deepEqual(playerPlayStyle(league, player.id), {
      skills: null,
      observed: {
        games: 20,
        shots: attempts,
        passes,
        season: league.season,
        position: "Center",
        peers: 8,
        tendency,
        confidence: "Moderate",
      },
    });
  }
  const before = JSON.stringify(league);
  const reloaded = checkLeague(JSON.parse(before));
  assert.deepEqual(playerPlayStyle(reloaded, player.id), playerPlayStyle(league, player.id));
  assert.equal(JSON.stringify(league), before);
  reloaded.season++;
  assert.deepEqual(playerPlayStyle(reloaded, player.id), { skills: null, observed: null });
});

test("sparse, invalid, partial and playoff samples never masquerade as a tendency", () => {
  const { league, player, find, record } = fixture();
  for (const invalid of [
    { gp: 7 },
    { passes: 0 },
    { passes: undefined },
    { attempts: NaN },
    { attempts: -1 },
    { passes: 80 },
    { toi: 1 },
    { playoffs: true },
    { season: league.season - 1 },
  ]) {
    record(player, invalid);
    assert.deepEqual(playerPlayStyle(league, player.id), { skills: null, observed: null });
  }
  record(player, { gp: 8, attempts: 35, passes: 200 });
  assert.equal(playerPlayStyle(league, player.id).observed.confidence, "Low");
  const winger = find("LW", false);
  record(winger);
  assert.equal(playerPlayStyle(league, winger.id).observed, null);
  assert.equal(playerPlayStyle(league, find("G", false).id), null);
  const prospect = Object.values(league.players).find((p) => p.status === "pool");
  record(prospect);
  assert.equal(playerPlayStyle(league, prospect.id), null);
  prospect.status = "rights";
  assert.equal(playerPlayStyle(league, prospect.id), null);
});

test("only own signed skaters have a skill profile; behavior stays fixed when private data changes", () => {
  const { league, player, own, record } = fixture();
  record(own, { attempts: 24, passes: 576 });
  own.ratings.shooting = 88;
  own.ratings.passing = 83;
  const report = playerPlayStyle(league, own.id);
  assert.deepEqual(report.skills, { primary: "Shooting", secondary: "Playmaking" });
  assert.equal(report.observed.tendency, "Higher pass share");
  own.ratings.passing = 94;
  own.ratings.shooting = 78;
  assert.deepEqual(playerPlayStyle(league, own.id).skills, {
    primary: "Playmaking",
    secondary: null,
  });
  own.ratings.shooting = 94;
  assert.equal(playerPlayStyle(league, own.id).skills, null);

  league.user = player.clubId;
  for (const key of ["ratings", "potential", "abilities", "personality", "contract"]) {
    Object.defineProperty(own, key, {
      get() {
        throw new Error("Private read of " + key);
      },
    });
  }
  Object.defineProperty(league, "scouting", {
    get() {
      throw new Error("Unverified scout assessments must not drive observed play");
    },
  });
  assert.deepEqual(playerPlayStyle(league, own.id), { skills: null, observed: report.observed });
});
test("attempt mix describes share even when both absolute frequencies are lower", () => {
  const { league, player, record } = fixture();
  for (const line of Object.values(league.stats)) {
    line.attempts = 30;
    line.passes = 570;
  }
  record(player, { attempts: 20, passes: 180 });
  assert.equal(playerPlayStyle(league, player.id).observed.tendency, "Higher shot share");
});
