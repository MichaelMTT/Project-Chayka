// Plays the live engine and sets its averages beside what NHL 27 produced in docs/validation.
// node scripts/tunelab.mjs [games] [--out=file] [--version=0.3.0] [--abilities=no] [--local] [--leagueSeed=100] [--gameSeed=7001]
import { fork } from "node:child_process";
import { availableParallelism } from "node:os";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const f = "../src/renderer/sim/";
const flag = (n, d) => {
  const at = process.argv.find((a) => a.startsWith(`--${n}=`));
  return at ? at.slice(n.length + 3) : d;
};
const leagueSeed = Number(flag("leagueSeed", 100));
const gameSeed = Number(flag("gameSeed", 7001));
if (![leagueSeed, gameSeed].every((s) => Number.isSafeInteger(s) && s >= 0))
  throw Error("Expected non-negative integer seeds");
async function play({ from, count }) {
  const { createLeague, defaultConfig } = await import(f + "franchise/create.mts");
  const { setupFor } = await import(f + "franchise/lines.mts");
  const { engineFor, engine } = await import(f + "engine/registry.mts");
  const { overallAs } = await import(f + "franchise/core.mts");
  let teams;
  if (process.argv.includes("--local")) {
    const { artFrom, looksFor, localTeams } = await import(f + "franchise/art.mts");
    const data = ["clubs", "players", "ratings", "coaches"].map((key) => [
      key,
      readFileSync("Chayka Assets/data/" + key + ".csv", "utf8"),
    ]);
    const art = artFrom(Object.fromEntries(data));
    const looks = looksFor(art, defaultConfig().clubs);
    teams = looks && localTeams(art, looks);
    if (!teams || teams.some((team) => team.players.some((p) => !p.ratings)))
      throw Error("Expected complete local lineups with ratings");
  }
  const version = flag("version");
  const e = version ? engineFor({ id: engine().info.id, version }) : engine();
  const t = {};
  const add = (k, v) => (t[k] = (t[k] ?? 0) + v);
  const teamShots = [],
    seen = new Map();
  let l;
  for (let i = from; i < from + count; i++) {
    // A new league every 164 games, so one set of generated players cannot decide the result.
    if (!l || i % 164 === 0) {
      l = createLeague(
        { ...defaultConfig(), seed: leagueSeed + Math.floor(i / 164) },
        undefined,
        teams,
      );
      seen.clear();
    }
    const g = l.schedule[i % 164];
    const setup = { ...setupFor(l, g), seed: gameSeed + i };
    if (flag("abilities") === "no")
      for (const t of setup.teams) for (const p of t.players) delete p.abilities;
    const r = await e.result(setup);
    const [h, a] = r.score;
    add("games", 1);
    add("goals", h + a - Number(r.finish === "SO"));
    add("beyondRegulation", Number(r.finish !== "REG"));
    add("shootouts", Number(r.finish === "SO"));
    add("homeWins", Number(h > a));
    add("oneGoal", Number(Math.abs(h - a) === 1));
    for (const x of r.final.teams) {
      add("shots", x.shots);
      teamShots.push(x.shots);
    }
    for (const x of r.events) {
      if (x.type === "goal" && x.strength) {
        const [own, foe] = x.strength.split("v").map(Number);
        const [mine, theirs] = x.side === "home" ? [own, foe] : [foe, own];
        const kind =
          theirs === 6
            ? "into an empty net"
            : mine < theirs
              ? "short"
              : mine === 6
                ? "with an extra attacker"
                : "";
        if (kind) add("goals " + kind, 1);
      }
      if (x.type === "penalty") add("call " + x.infraction, 1);
    }
    r.final.teams.forEach((x) => {
      add("ppGoals", x.ppGoals ?? x.powerPlay?.[0] ?? 0);
      add("ppChances", x.ppChances ?? x.powerPlay?.[1] ?? 0);
    });
    for (const s of setup.teams) {
      const time = [];
      for (const p of s.players) {
        const q = r.final.players[p.id];
        if (!q?.toi) continue;
        if (p.position === "G") {
          add("sa", q.sa);
          add("ga", q.ga);
          continue;
        }
        const d = p.position.endsWith("D");
        for (const k of [
          "g",
          "a",
          "sog",
          "attempts",
          "hits",
          "blocks",
          "pim",
          "xg",
          "giveaways",
          "takeaways",
          "fow",
        ]) {
          add(k, q[k]);
          if (d) add("d-" + k, q[k]);
        }
        time.push([d, q.toi / 60]);
        const key = `${d ? "D" : "F"}${Math.min(92, Math.max(72, Math.floor(overallAs(p.ratings, p.position) / 4) * 4))}`;
        add(key + " gp", 1);
        add(key + " pts", q.g + q.a);
        add(key + " g", q.g);
      }
      for (const d of [true, false])
        time
          .filter((x) => x[0] === d)
          .map((x) => x[1])
          .sort((x, y) => y - x)
          .forEach((v, k) => add((d ? "dt" : "ft") + k, v / 2));
    }
  }
  return { t, teamShots };
}
if (process.send)
  process.on("message", async (job) => process.send(await play(job), () => process.exit()));
else {
  const games = Number(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 984),
    started = Date.now();
  const jobs = [];
  for (let from = 0; from < games; from += 82)
    jobs.push({ from, count: Math.min(82, games - from) });
  const t = {},
    shots = [];
  await Promise.all(
    Array.from({ length: +flag("workers", Math.min(10, availableParallelism() - 2)) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift())
        await new Promise((done, fail) => {
          const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
          c.on("message", (m) => {
            for (const [k, v] of Object.entries(m.t)) t[k] = (t[k] ?? 0) + v;
            shots.push(...m.teamShots);
          });
          c.on("exit", (code) => (code ? fail(Error("A worker failed.")) : done()));
          c.send(job);
        });
    }),
  );
  const n = t.games,
    per = (k) => (t[k] ?? 0) / n;
  const m = shots.reduce((a, b) => a + b, 0) / shots.length;
  const ours = {
    goals: per("goals"),
    shots: per("shots"),
    save: 1 - t.ga / t.sa,
    shotSpread: Math.sqrt(shots.reduce((a, b) => a + (b - m) ** 2, 0) / shots.length),
    attempts: per("attempts"),
    faceoffs: per("fow"),
    ppChances: per("ppChances"),
    ppGoals: per("ppGoals"),
    ppShare: t.ppGoals / t.ppChances,
    shGoals: per("goals short"),
    pim: per("pim"),
    xg: per("xg"),
    hits: per("hits"),
    blocks: per("blocks"),
    giveaways: per("giveaways"),
    takeaways: per("takeaways"),
    assistsPerGoal: t.a / t.g,
    defenceGoals: t["d-g"] / t.g,
    defencePoints: (t["d-g"] + t["d-a"]) / (t.g + t.a),
    defenceAttempts: t["d-attempts"] / t.attempts,
    defenceShots: t["d-sog"] / t.sog,
    defenceHits: t["d-hits"] / t.hits,
    beyondRegulation: per("beyondRegulation"),
    shootouts: per("shootouts"),
    homeWins: per("homeWins"),
    oneGoal: per("oneGoal"),
  };
  const goal = JSON.parse(
    readFileSync(new URL("../docs/validation/nhl27-targets.json", import.meta.url)),
  );
  console.log("".padEnd(18), "ours".padStart(8), "NHL 27".padStart(8));
  for (const [k, v] of Object.entries(ours))
    console.log(k.padEnd(18), v.toFixed(3).padStart(8), String(goal[k]).padStart(8));
  const list = (p, c) => Array.from({ length: c }, (_, i) => +per(p + i).toFixed(1));
  console.log("forward minutes", list("ft", 12).join(" "));
  console.log("defence minutes", list("dt", 6).join(" "));
  for (const k of Object.keys(t)
    .filter((x) => / gp$/.test(x))
    .sort()) {
    const b = k.slice(0, -3);
    console.log(
      b,
      `${t[k]} games, ${(t[b + " pts"] / t[k]).toFixed(3)} points, ${(t[b + " g"] / t[k]).toFixed(3)} goals`,
    );
  }
  for (const k of Object.keys(t)
    .filter((x) => /^(call|goals) /.test(x))
    .sort())
    console.log(k, per(k).toFixed(3));
  console.log(`${n} games, ${Math.round((Date.now() - started) / 1000)}s`);
  if (flag("out"))
    writeFileSync(
      flag("out"),
      JSON.stringify(
        {
          games: n,
          leagueSeed,
          gameSeed,
          local: process.argv.includes("--local"),
          version: flag("version", "current"),
          ours,
          forwardMinutes: list("ft", 12),
          defenceMinutes: list("dt", 6),
        },
        null,
        1,
      ),
    );
}
