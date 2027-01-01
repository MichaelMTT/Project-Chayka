const { test } = require("node:test");
const assert = require("node:assert/strict");

const { attributeEvidence: snapshotEvidence } = require("../../scripts/attributeEvidence.mjs");
const snapshotDate = "2027-01-01";
const identity = { id: "player-a", sourceId: "source-a", position: "C", verified: true };
const skaterSample = {
  id: identity.id,
  sourceId: identity.sourceId,
  position: identity.position,
  seconds: 18000,
  shots: 70,
  missed: 10,
  blocked: 20,
  attempts: 100,
};
const offlineSnapshot = (rows = [skaterSample], changes = {}) => ({
  source: "Synthetic source",
  through: snapshotDate,
  year: 2026,
  league: "NHL",
  stage: "regular",
  strength: "5on5",
  rows,
  ...changes,
});
const missingSnapshotEvidence = (reason) => ({ status: "unavailable", reason, grade: null });

test("Offline attribute evidence refuses ambiguous, unverified and mismatched identities", () => {
  for (const rows of [
    [skaterSample, skaterSample],
    [skaterSample, { ...skaterSample, sourceId: "different" }],
    [skaterSample, { ...skaterSample, id: "different" }],
    [{ ...skaterSample, position: "L" }],
    [{ ...skaterSample, sourceId: "different" }],
    [{ ...skaterSample, id: "different" }],
    [null],
  ]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot(rows), identity, snapshotDate),
      missingSnapshotEvidence("link"),
    );
  }
  for (const subject of [null, { ...identity, verified: 1 }, { ...identity, position: "F" }]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot(), subject, snapshotDate),
      missingSnapshotEvidence("identity"),
    );
  }
});

test("Offline snapshot scope validates real dates, chronology and competition", () => {
  for (const changes of [
    { through: "2027-01-02" },
    { through: "2026-06-30" },
    { through: "2027-07-01" },
    { through: "2026-11-31" },
    { year: "2026" },
    { league: "AHL" },
    { stage: "playoffs" },
    { strength: "all" },
    { source: " " },
  ]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot(undefined, changes), identity, snapshotDate),
      missingSnapshotEvidence("scope"),
    );
  }
  assert.deepEqual(
    snapshotEvidence(offlineSnapshot(), identity, "2027-02-29"),
    missingSnapshotEvidence("scope"),
  );
  for (const through of ["2026-07-01", "2027-06-30"]) {
    const result = snapshotEvidence(offlineSnapshot(undefined, { through }), identity, through);
    assert.equal(result.status, "observed");
    assert.equal(result.through, through);
  }
});

test("Offline skater evidence checks workload and denominators without consulting private fields", () => {
  const secret = { ...skaterSample };
  for (const field of ["name", "ratings", "potential", "overall", "abilities", "trueSkill"]) {
    Object.defineProperty(secret, field, {
      get() {
        throw Error("Read private " + field);
      },
    });
  }
  const result = snapshotEvidence(offlineSnapshot([null, secret]), identity, snapshotDate);
  assert.equal(result.grade, null);
  assert.equal(result.positionGroup, "F");
  assert.deepEqual(result.observations.attemptsPer60, {
    kind: "observed rate",
    value: 20,
    denominator: 18000,
    support: "descriptive",
    grade: null,
  });
  assert.equal(
    snapshotEvidence(offlineSnapshot([{ ...skaterSample, seconds: 17999 }]), identity, snapshotDate)
      .observations.attemptsPer60.support,
    "sparse",
  );
  for (const seconds of [0, -1, 4.5, null, Infinity]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot([{ ...skaterSample, seconds }]), identity, snapshotDate),
      missingSnapshotEvidence("workload"),
    );
  }
  for (const attempts of [99, 101, null, "100"]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot([{ ...skaterSample, attempts }]), identity, snapshotDate),
      missingSnapshotEvidence("attempt breakdown"),
    );
  }
});

test("Offline goalie save rate uses shots faced and missing models stay unavailable", () => {
  const goalie = { ...identity, position: "G" };
  const row = {
    ...skaterSample,
    position: "G",
    shots: 300,
    goals: 28,
    xGoals: 34,
    model: "synthetic",
    modeledAttempts: 375,
  };
  const read = (changes = {}) =>
    snapshotEvidence(offlineSnapshot([{ ...row, ...changes }]), goalie, snapshotDate);
  assert.equal(read().grade, null);
  assert.deepEqual(read().observations.saveFraction, {
    kind: "observed rate",
    value: 272 / 300,
    denominator: 300,
    support: "descriptive",
    grade: null,
  });
  assert.deepEqual(read().observations.goalsSavedVsExpectedPer100, {
    kind: "contextual model",
    model: "synthetic",
    value: 2,
    denominator: 300,
    support: "descriptive",
    grade: null,
  });
  assert.equal(read({ shots: 299 }).observations.saveFraction.support, "sparse");
  assert.equal(read({ xGoals: 0 }).observations.goalsSavedVsExpectedPer100.value, -2800 / 300);
  for (const changes of [
    { model: "" },
    { modeledAttempts: 299 },
    { modeledAttempts: null },
    { xGoals: 400 },
  ])
    assert.deepEqual(
      read(changes).observations.goalsSavedVsExpectedPer100,
      missingSnapshotEvidence("expected goals"),
    );
  for (const xGoals of [undefined, null, -1, NaN, Infinity]) {
    assert.deepEqual(
      read({ xGoals }).observations.goalsSavedVsExpectedPer100,
      missingSnapshotEvidence("expected goals"),
    );
  }
  for (const changes of [{ shots: 0, goals: 0 }, { goals: 301 }, { goals: 0.1 }, { goals: null }]) {
    assert.deepEqual(read(changes), missingSnapshotEvidence("workload"));
  }
});

test("Reject a row with scope conflicting with the authorized snapshot", () => {
  for (const changes of [
    { year: 2024 },
    { season: 2025 },
    { through: "2027-02-01" },
    { playoffs: true },
    { stage: "playoffs" },
    { situation: "all" },
    { league: "AHL" },
    { source: "other" },
  ]) {
    assert.deepEqual(
      snapshotEvidence(offlineSnapshot([{ ...skaterSample, ...changes }]), identity, snapshotDate),
      missingSnapshotEvidence("scope"),
    );
  }
});
