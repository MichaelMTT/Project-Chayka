const assert = require("node:assert/strict");
const { mkdtemp, readFile, readdir, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { test } = require("node:test");

const helpers = import("../../scripts/nhl-roster-refresh.mjs");

function player(id, firstName = "Test", lastName = "Skater", birthDate = "2000-01-02") {
  return { id, firstName: { default: firstName }, lastName: { default: lastName }, birthDate };
}

function roster(...players) {
  return { forwards: players, defensemen: [], goalies: [] };
}

async function makeCache(t) {
  const directory = await mkdtemp(join(tmpdir(), "chayka-nhl-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("current roster validation rejects truncation and incomplete identity", async () => {
  const { normalizeTeam } = await helpers;
  assert.throws(() => normalizeTeam({ forwards: [] }, "DET", "roster"), /missing defensemen/);
  assert.throws(() => normalizeTeam(roster(), "DET", "roster"), /empty current roster/);
  assert.throws(() => normalizeTeam(roster(player(0)), "DET", "roster"), /invalid player ID/);
  assert.throws(
    () => normalizeTeam(roster(player(1, "Test", "Skater", "2026-02-30")), "DET", "roster"),
    /invalid roster identity/,
  );
  assert.deepEqual(normalizeTeam(roster({ id: 3 }), "DET", "prospects"), [
    { id: 3, givenName: null, familyName: null, name: null, birthDate: null },
  ]);
});

test("stable IDs, duplicate identities and same-name aliases stay distinct", async () => {
  const { compareSnapshots, normalizeTeam } = await helpers;
  const team = (code, ...players) => ({
    team: code,
    players: normalizeTeam(roster(...players), code, "roster"),
  });
  const report = compareSnapshots(
    { teams: [team("DET", player(1, "Jose"), player(2), player(6)), team("NJD", player(3))] },
    {
      kind: "roster",
      teams: [
        team(
          "DET",
          player(3, "Test", "Skater", "2001-01-02"),
          player(4),
          player(5, "José"),
          player(6),
        ),
        team("NJD", player(1, "José"), player(6)),
      ],
    },
  );
  assert.deepEqual(
    report.additions.map(({ id }) => id),
    [4, 5],
  );
  assert.deepEqual(
    report.removals.map(({ id }) => id),
    [2],
  );
  assert.deepEqual(report.moves, [{ id: 1, from: "DET", to: "NJD", name: "José Skater" }]);
  assert.deepEqual(report.aliases, [{ id: 1, before: "Jose Skater", after: "José Skater" }]);
  assert.deepEqual(
    report.birthDateChanges.map(({ id }) => id),
    [3],
  );
  assert.deepEqual(report.duplicateIds, [{ id: 6, teams: ["DET", "NJD"], rows: 2 }]);
  assert.deepEqual(
    report.possibleDuplicateIdentities.map(({ ids }) => ids),
    [
      [4, 6],
      [5, 1],
    ],
  );
});

test("refresh caches matching scope, rate limits, and preserves previous snapshot on failure", async (t) => {
  const { refresh } = await helpers;
  const cache = await makeCache(t);
  const calls = [];
  let time = new Date("2026-12-30T10:00:00Z");
  const options = {
    cache,
    selected: ["NJD", "DET"],
    clock: () => time,
    pause: async (ms) => calls.push(ms),
  };
  let moved = false;
  const fetcher = async (url) => {
    calls.push(url);
    const det = url.includes("/DET/");
    return Response.json(
      det
        ? roster(player(2), ...(!moved ? [player(1)] : []))
        : roster(player(3), ...(moved ? [player(1)] : [])),
    );
  };
  const first = await refresh({ ...options, fetcher });
  assert.equal(first.baselineAt, null);
  assert.equal(first.stableIds, 3);
  assert.deepEqual(calls, [
    "https://api-web.nhle.com/v1/roster/DET/current",
    500,
    "https://api-web.nhle.com/v1/roster/NJD/current",
  ]);
  assert.equal((await readdir(cache)).length, 1);

  const second = await refresh({ ...options, fetcher });
  assert.equal(second.fetched, 0);
  assert.equal(second.cacheHits, 2);
  assert.equal(calls.length, 3);
  assert.equal((await readdir(cache)).length, 1);

  time = new Date("2026-12-30T17:00:00Z");
  await assert.rejects(
    refresh({
      ...options,
      fetcher: async (url) =>
        url.includes("/DET/") ? fetcher(url) : new Response(null, { status: 429 }),
    }),
    /429/,
  );
  assert.equal((await readdir(cache)).length, 1);
  moved = true;
  const next = await refresh({ ...options, fetcher });
  assert.equal(next.baselineAt, first.capturedAt);
  assert.equal(next.moves[0].id, 1);
  assert.equal((await readdir(cache)).length, 2);
  const [file] = await readdir(cache);
  assert.doesNotMatch(await readFile(join(cache, file), "utf8"), /headshot|salary|contract/i);

  const after = await refresh({ ...options, selected: ["NJD"], fetcher });
  assert.equal(after.baselineAt, null);
  assert.equal(after.moves.length, 0);
});

test("prospect feed has an isolated baseline and no inferred moves or rights", async (t) => {
  const { refresh } = await helpers;
  const cache = await makeCache(t);
  const selected = ["NJD"];
  await refresh({ cache, selected, fetcher: async () => Response.json(roster(player(1))) });
  const report = await refresh({
    cache,
    selected,
    kind: "prospects",
    fetcher: async (url) => {
      assert.equal(url, "https://api-web.nhle.com/v1/prospects/NJD");
      return Response.json(roster({ id: 2, lastName: "Skater" }));
    },
  });
  assert.equal(report.baselineAt, null);
  assert.deepEqual(report.moves, []);
  assert.deepEqual(report.unknownIdentity, [
    { id: 2, team: "NJD", missingName: true, missingBirthDate: true },
  ]);
});

test("cache paths must be absolute and outside the source checkout", async () => {
  const { refresh } = await helpers;
  const options = { selected: ["DET"], fetcher: () => assert.fail("must not run") };
  await assert.rejects(refresh({ ...options, cache: "cache" }), /absolute directory/);
  await assert.rejects(
    refresh({ ...options, cache: resolve("scripts", "missing-cache") }),
    /outside Git worktrees/,
  );
});

test("offline roster review compares dated snapshots without implicit requests or writes", async (t) => {
  const { refresh } = await helpers;
  const cache = await makeCache(t);
  const selected = ["NJD"];
  t.mock.method(globalThis, "fetch", () => assert.fail("unexpected network request"));
  await assert.rejects(refresh({ cache, selected }), /No offline NHL snapshot/);
  for (const id of [1, 2]) {
    await refresh({
      cache,
      selected,
      fresh: true,
      clock: () => new Date(Date.UTC(2026, 10, id)),
      fetcher: async () => Response.json(roster(player(id))),
    });
  }
  const before = await readdir(cache);
  const report = await refresh({ cache, selected });
  assert.equal(report.fetched, 0);
  assert.equal(report.cacheHits, 1);
  assert.deepEqual(
    report.additions.map((p) => p.id),
    [2],
  );
  assert.deepEqual(
    report.removals.map((p) => p.id),
    [1],
  );
  await assert.rejects(refresh({ cache, selected, fresh: true }), /authorized source adapter/);
  assert.deepEqual(await readdir(cache), before);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});
