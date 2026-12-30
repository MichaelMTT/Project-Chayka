// With the supplied tables, pass clean checkouts of the revision being optimized and pre-M32.
// node scripts/m24lab.mjs <unchanged checkout> <pre-M32 checkout> [CSV directory]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";
import { plain } from "../src/renderer/sim/franchise/art.mts";
import { birthdays, opening } from "../src/renderer/sim/franchise/opening2026.mts";
import { viewOf } from "../src/renderer/sim/franchise/affiliate.mts";
import { validBenchLines } from "../src/renderer/sim/franchise/affiliateCheck.mts";
import { available, clubOf, roster } from "../src/renderer/sim/franchise/core.mts";
import { lineProblems, repairLines } from "../src/renderer/sim/franchise/lines.mts";
import { shortOf } from "../src/renderer/sim/franchise/market.mts";
import { checkLeague } from "../src/renderer/sim/franchise/storage.mts";

const [base, before, data = "Chayka Assets/data"] = process.argv.slice(2);
assert.ok(base && before, "Pass the unchanged checkout and the one before M32.");
const tables = Object.fromEntries(
  ["clubs", "teams", "nations", "players", "ratings", "coaches"].map((k) => [
    k,
    readFileSync(path.join(data, k + ".csv"), "utf8"),
  ]),
);
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
async function build(root) {
  const load = (name) =>
    import(pathToFileURL(path.resolve(root, "src/renderer/sim/franchise", name + ".mts")).href);
  const [art, create, core] = await Promise.all(["art", "create", "core"].map(load));
  const kit = art.artFrom(tables);
  const teams = art.localTeams(kit, art.looksFor(kit, 32));
  assert.equal(teams?.length, 32);
  const classic = teams.map(({ current, ...team }) => team);
  return {
    teams,
    start: (cfg, mode) =>
      create.createLeague(
        { ...create.defaultConfig(), ...cfg },
        undefined,
        mode === "generated" ? undefined : mode === "classic" ? classic : teams,
      ),
    strength: (l) => mean(l.clubs.map((c) => core.averageOverall(l, c.id))),
  };
}
const main = await build(base),
  current = await build("."),
  original = await build(before);
assert.ok(
  main.teams.every((t) => t.current?.length) && current.teams.every((t) => t.current?.length),
);
assert.ok(original.teams.every((t) => !t.current));
const key = (p) => plain(p.name) + p.birth;
const clubs = new Map(current.teams.flatMap((t) => t.current.map((p) => [key(p), t.look.short])));
assert.equal(clubs.size, opening.size);

function rows(text) {
  const [header, ...data] = parseCsv(text);
  return data.map((row) => Object.fromEntries(header.map((k, i) => [k, row[i]])));
}
const groups = ["nhl", "ahl", "echl"];
const players = rows(tables.players).filter(
  (p) => p.legend !== "1" && groups.includes(plain(p.league)),
);
const id = (p) => p.game_id + "-" + p.birth_date;
const name = (p) => plain(p.first_name + p.last_name);
const profile = (p) => id(p) + "-" + p.portrait_id;
const ratings = new Set(rows(tables.ratings).map(profile));
const graded = new Set(
  players
    .filter((p) => ratings.has(profile(p)))
    .map((p) => name(p) + (birthdays[p.game_id] ?? p.birth_date)),
);
assert.deepEqual(
  groups.map((g) => players.filter((p) => plain(p.league) === g).length),
  [760, 749, 686],
);
assert.equal(graded.size, 760);
assert.equal(new Set(players.map(id)).size, players.length);
assert.equal(new Set(players.map((p) => name(p) + p.birth_date)).size, players.length);

const seeds = [26, 27, 28];
for (const seed of seeds) {
  for (const [options, mode] of [
    [{}],
    [{ variation: "Slight", roster: 20 }],
    [{ variation: "Large", roster: 26 }],
    [{ games: 28, draftRounds: 3 }],
    [{}, "classic"],
    [{}, "generated"],
    [{ clubs: 8, playoffClubs: 4, games: 28 }, "generated"],
  ]) {
    const cfg = { seed, ...options };
    assert.ok(
      JSON.stringify(main.start(cfg, mode)) === JSON.stringify(current.start(cfg, mode)),
      "Career changed for " + JSON.stringify({ cfg, mode }),
    );
  }
  const l = checkLeague(JSON.parse(JSON.stringify(current.start({ seed }))));
  const own = Object.values(l.players).filter((p) => p.clubId);
  assert.equal(new Set(own.map(key)).size, own.length);
  const farm = viewOf(l);
  for (const club of l.clubs) {
    const active = roster(l, club.id),
      minors = roster(l, club.id, "minors");
    for (const p of [...active, ...minors]) {
      assert.equal(clubs.get(key(p)), club.short);
      assert.equal(!!p.estimatedRating, !graded.has(key(p)));
    }
    for (const list of [active, minors])
      assert.equal(shortOf(list.filter((p) => available(l, p))), null, club.short);
    assert.deepEqual(lineProblems(l, club.id, club.lines), []);
    const lines = repairLines(farm, clubOf(farm, club.id)).lines;
    assert.ok(validBenchLines(lines));
    const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
    assert.equal(dressed.size, 20);
    for (const id of dressed)
      assert.ok(
        minors.some((p) => p.id === id && available(l, p)),
        club.short,
      );
  }
  const strength = current.strength(l);
  const previous = original.strength(original.start({ seed }));
  assert.ok(Math.abs(strength - previous) <= 0.3);
  console.log({
    seed,
    players: own.length,
    estimated: own.filter((p) => p.estimatedRating).length,
    strength,
    previous,
  });
}

// Rotate the three builds so each gets equal time in each position. Keep timing out of CI.
const runs = { main: [], current: [], original: [] };
const builds = { main, current, original };
const order = Object.keys(builds);
for (let i = -6; i < 30; i++) {
  for (const name of order) {
    const start = performance.now();
    const l = builds[name].start({ seed: seeds[(i + 6) % 3] });
    const ms = performance.now() - start;
    if (i >= 0) runs[name].push(ms);
    assert.equal(l.clubs.length, 32);
  }
  order.push(order.shift());
  if ((i + 6) % 3 === 2) order.reverse();
}
for (const [name, times] of Object.entries(runs)) {
  times.sort((a, b) => a - b);
  console.log(name, mean(times.slice(14, 16)).toFixed(2), "ms median");
}
