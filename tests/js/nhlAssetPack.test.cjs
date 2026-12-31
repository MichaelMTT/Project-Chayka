const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

test("32-club pack refresh, offline reuse, failed refresh and prior-version recovery", async (t) => {
  const { updatePack, openPack } = await import("../../scripts/nhl-asset-pack.mjs");
  const { nhlClubs } = await import("../../scripts/nhl-roster-refresh.mjs");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "chayka-pack-"));
  t.after(() => fs.rm(dir, { force: true, recursive: true }));
  const local = path.join(dir, "art"),
    directory = path.join(dir, "profile");
  await fs.mkdir(path.join(local, "data"), { recursive: true });
  await fs.writeFile(path.join(local, "face.png"), "fixture");
  await fs.writeFile(
    path.join(local, "data/players.csv"),
    "game_id,first_name,last_name,birth_date,portrait_file\n42,Test,Number1,2000-01-01,face.png\n43,Test,Number2,2000-01-01,\n44,Test,Number2,2000-01-01,\n",
  );
  let calls = 0,
    broken = false,
    now = new Date("2026-12-30T12:00:00Z");
  const urlLogo = "https://assets.nhle.com/logos/nhl/svg/TOR_light.svg";
  const fetcher = async (url) => {
    calls++;
    const team = url.split("/").find((i) => nhlClubs.includes(i));
    if (url.endsWith("/standings/now"))
      return Response.json({
        standings: nhlClubs.map((code) => ({
          teamAbbrev: { default: code },
          teamName: { default: code },
          teamLogo: urlLogo,
        })),
      });
    if (broken && team === "TOR") return new Response(null, { status: 503 });
    const base = nhlClubs.indexOf(team) + 1;
    const id = url.includes("/prospects/") ? base + 100 : base;
    const row = {
      id,
      firstName: { default: "Test" },
      lastName: { default: "Number" + id },
      birthDate: "2000-01-01",
      headshot: id === 1 ? "https://assets.nhle.com/mugs/a.png" : "https://elsewhere.example/a.png",
    };
    return Response.json({ forwards: [row], defensemen: [], goalies: [] });
  };
  const options = { directory, local, fetcher, clock: () => now, pause: async () => {} };
  const first = await updatePack(options);
  assert.equal(calls, 65);
  assert.equal(first.payload.coverage.clubs, 32);
  assert.equal(first.payload.coverage.active, 32);
  const { nhl } = await import("../../scripts/league-nhl.mjs");
  const reader = require("../../src/main/chayka-art-pack.cjs");
  assert.deepEqual((await nhl(dir, first.file)).payload, first.payload);
  assert.equal(reader.artworkMetadata(directory).players.length, 32);
  const invalid = path.join(dir, "unsupported.json");
  const payload = { ...first.payload, schema: 2 };
  await fs.writeFile(
    invalid,
    JSON.stringify({ payload, manifest: { ...first.manifest, sha256: reader.digest(payload) } }),
  );
  assert.equal(reader.readPackFile(invalid), null);
  await assert.rejects(nhl(dir, invalid), /Invalid offline NHL asset pack/);
  assert.equal(first.payload.coverage.listedProspects, 32);
  assert.equal(first.payload.coverage.activeLocalPortraitsPresent, 1);
  assert.equal(first.payload.coverage.activeHeadshotReferences, 1);
  assert.equal(first.payload.coverage.activeAmbiguous, 1);
  assert.equal(first.payload.players.find((x) => x.nhlId === 1).match.chaykaId, "42");
  assert.equal(first.payload.players.find((x) => x.nhlId === 2).match.chaykaId, null);
  assert.equal((await updatePack(options)).file, first.file);
  assert.equal((await openPack(directory)).manifest.sha256, first.manifest.sha256);
  assert.equal(calls, 65);
  now = new Date("2026-12-30T20:00:00Z");
  broken = true;
  await assert.rejects(updatePack(options), /503/);
  assert.equal((await openPack(directory)).file, first.file);
  broken = false;
  const second = await updatePack(options);
  assert.notEqual(second.file, first.file);
  await fs.writeFile(second.file, "corrupt");
  assert.equal((await openPack(directory)).file, first.file);
});

test("NHL aliases follow only official dated redirects for the requested club", async () => {
  const { officialJsonResponse } = await import("../../scripts/nhl-roster-refresh.mjs");
  const origin = "https://api-web.nhle.com";
  const seen = [];
  const fetcher = async (url) => {
    seen.push(url);
    return seen.length === 1
      ? new Response(null, { status: 307, headers: { location: "/v1/roster/ANA/20262027" } })
      : Response.json({});
  };
  const alias = origin + "/v1/roster/ANA/current";
  assert.equal((await officialJsonResponse(fetcher, alias)).status, 200);
  assert.deepEqual(seen, [alias, origin + "/v1/roster/ANA/20262027"]);
  for (const location of [
    "/v1/roster/BOS/20262027",
    "https://other.example/v1/roster/ANA/20262027",
  ]) {
    await assert.rejects(
      officialJsonResponse(
        async () => new Response(null, { status: 307, headers: { location } }),
        alias,
      ),
      /Unexpected/,
    );
  }
});
