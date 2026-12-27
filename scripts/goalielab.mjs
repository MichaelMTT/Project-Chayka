// How many games starters play, over regular seasons with the stand-in engine.
// node scripts/goalielab.mjs [seeds] [--local]
// --local reads the lineups in Chayka Assets below the folder it is started from.
import { existsSync, readFileSync } from "node:fs";
import { quickEngine } from "./quick.mjs";

const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(["art", "core", "create", "season"].map((n) => import(f + n + ".mts")))),
);
const local = process.argv.includes("--local"),
  seeds = Number(process.argv[2]) || 3;
let teams;
const config = x.defaultConfig();
if (local) {
  const at = (key) => `Chayka Assets/data/${key}.csv`;
  if (!existsSync(at("players"))) throw Error("Start this where the Chayka Assets folder is.");
  const art = x.artFrom(
    Object.fromEntries(
      ["clubs", "players", "ratings", "coaches"].map((k) => [k, readFileSync(at(k), "utf8")]),
    ),
  );
  teams = x.localTeams(art, x.looksFor(art, config.clubs));
}
const all = [],
  mine = [],
  most = [],
  many = [];
for (let seed = 1; seed <= seeds; seed++) {
  let l = x.createLeague({ ...config, seed }, undefined, teams);
  for (let i = 0; i < 400 && l.phase !== "Playoffs"; i++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, quickEngine, "phase")).league;
  }
  const games = l.clubs.map((c) => {
    const own = Object.entries(l.stats)
      .filter(([id, s]) => s.clubId === c.id && l.players[id].position === "G")
      .map(([, s]) => s.gp);
    return Math.max(...own);
  });
  all.push(...games.filter((_, i) => l.clubs[i].id !== l.user));
  if (process.argv.includes("--list")) console.log([...games].sort((a, b) => a - b).join(" "));
  mine.push(games[l.clubs.findIndex((c) => c.id === l.user)]);
  most.push(Math.max(...games));
  many.push(games.filter((g) => g >= 60).length);
}
all.sort((a, b) => a - b);
const at = (q) => all[Math.floor(q * (all.length - 1))];
console.log(
  `other clubs' first goalie: median ${at(0.5)}, middle half ${at(0.25)} to ${at(0.75)}. Most a season ${most}. With 60 or more ${many}. Yours ${mine}`,
);
