/**
 * Records games from one engine version so later work can prove that version still plays them the
 * same way. Usage: node scripts/engine-fixtures.mjs <engine module> <export> [suffix]
 * Never overwrites: a recording is evidence, so a changed engine needs a new version instead.
 */
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
/** Everything a recording keeps about one finished game. */
export async function record(engine, setup, log) {
  const s = await engine.open(setup, log);
  const events = [],
    frames = [];
  let count = 0,
    states = 0;
  const motion = createHash("sha256");
  for (let done = false; !done;) {
    const b = await s.advance(s.time + 60);
    events.push(...b.events);
    states += b.states.length;
    for (const f of b.frames) {
      motion.update(Buffer.from(f.motion.buffer, f.motion.byteOffset, f.motion.byteLength));
      motion.update(JSON.stringify([f.t, f.period, f.clock, f.onIce, f.puck, f.carrier]));
      if (count++ % 3000 === 0) frames.push({ ...f, motion: [...f.motion] });
    }
    done = b.done;
  }
  const { events: _, ...report } = s.report();
  s.close();
  return {
    report,
    events: { count: events.length, sha256: sha(events), sample: events.slice(0, 5) },
    frames: { count, sha256: motion.digest("hex"), sample: frames },
    states,
  };
}
async function play(engine, setup, plan) {
  const s = await engine.open(setup),
    log = [];
  for (const [at, side, command] of plan) {
    await s.advance(at);
    const r = await s.send(side, command);
    if (r.status === "accepted") log.push({ at: r.at, side, command });
  }
  while (!(await s.advance(s.time + 120)).done);
  s.close();
  return log;
}
async function main([file, name, suffix = ""]) {
  const engine = (await import(pathToFileURL(resolve(file)).href))[name];
  const { createLeague, defaultConfig } = await import("../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../src/renderer/sim/franchise/lines.mts");
  const league = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 31,
  });
  const setups = league.schedule.map((g) => setupFor(league, g));
  const find = async (ok, change = (s) => s) => {
    for (const s of setups) {
      const setup = change(structuredClone(s));
      if (ok(await engine.result(setup))) return setup;
    }
    throw Error("No game fits");
  };
  const a = setups[3];
  const plan = [
    [0, "away", { type: "tactics", tactics: { powerPlay: "Umbrella" } }],
    [90, "home", { type: "tactics", tactics: { forecheck: "2-1-2", shooting: "Shoot more" } }],
    [90, "home", { type: "matching", rules: [{ unit: "forwards", ours: 0, theirs: 0 }] }],
    [
      400,
      "home",
      {
        type: "instruction",
        playerId: a.teams[0].lines.forwards[0][1],
        instruction: { physical: "Finish checks", shifts: "Short shifts" },
      },
    ],
    [1300, "away", { type: "timeout" }],
    [
      1500,
      "home",
      {
        type: "lines",
        lines: {
          ...a.teams[0].lines,
          forwards: [1, 0, 2, 3].map((k) => a.teams[0].lines.forwards[k]),
        },
      },
    ],
    [2500, "away", { type: "goalie", playerId: a.teams[1].lines.goalies[1] }],
    [3400, "home", { type: "empty-net", pulled: true }],
    [3450, "home", { type: "empty-net", pulled: false }],
  ];
  const cases = {
    coached: [a, await play(engine, a, plan)],
    "power-play": [
      await find((r) => r.finish === "REG" && r.final.teams.every((t) => t.ppGoals > 0)),
      [],
    ],
    overtime: [await find((r) => r.finish === "OT"), []],
    shootout: [await find((r) => r.finish === "SO"), []],
    playoff: [
      await find(
        (r) => r.finish === "OT",
        (s) => ({ ...s, rules: { playoff: true } }),
      ),
      [],
    ],
  };
  for (const [kind, [setup, log]] of Object.entries(cases)) {
    const { id, version } = engine.info;
    const path = resolve("tests/fixtures/engine", `${id}-${version}-${kind}${suffix}.json`);
    if (existsSync(path)) throw Error(path + " exists. Recordings are not replaced.");
    const game = await record(engine, setup, log);
    writeFileSync(path, JSON.stringify({ engine: { id, version }, kind, setup, log, ...game }));
    console.log(kind, game.report.finish, game.report.score, log.length, "commands");
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2));
