// What the roster assistant does for the user's club. Every club takes a turn as the user's.
// node scripts/rosterlab.mjs [phase seeds] [--local]
// --local reads the lineups in Chayka Assets below the folder it is started from.
import { existsSync, readFileSync } from "node:fs";
import { quickEngine as quick } from "./quick.mjs";

const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["art", "core", "create", "lines", "market", "season"].map((n) => import(f + n + ".mts")),
  )),
);
const local = process.argv.includes("--local");
const seeds = Number(process.argv[2]) || 20;
const unit = (p) => (p.position === "G" ? "G" : /D$/.test(p.position) ? "D" : "F");
const career = (more) => {
  const config = { ...x.defaultConfig(), ...more };
  if (!local) return x.createLeague(config);
  const at = (key) => `Chayka Assets/data/${key}.csv`;
  if (!existsSync(at("players"))) throw Error("Start this where the Chayka Assets folder is.");
  const art = x.artFrom(
    Object.fromEntries(
      ["clubs", "players", "ratings", "coaches"].map((k) => [k, readFileSync(at(k), "utf8")]),
    ),
  );
  return x.createLeague(config, undefined, x.localTeams(art, x.looksFor(art, config.clubs)));
};

// Opening day: whom would the assistant put on waivers, and is somebody worse still there?
let waived = 0,
  clubs = 0,
  worse = 0,
  best = 0,
  days = 0;
for (const seed of [1, 2, 3]) {
  const base = career({ seed });
  base.date = x.seasonDates(base.season).open;
  for (const club of base.clubs) {
    const l = x.assistantRoster({ ...base, user: club.id });
    const out = l.waivers.filter((w) => w.clubId === club.id).map((w) => l.players[w.playerId]);
    const stay = x.roster(l, club.id).filter((p) => x.available(l, p));
    days++;
    waived += out.length;
    clubs += Number(out.length > 0);
    for (const p of out) {
      best = Math.max(best, x.overall(p));
      worse += Number(stay.some((q) => unit(q) === unit(p) && x.overall(q) < x.overall(p)));
    }
  }
}
console.log(
  `opening day, ${days} clubs: ${waived} on waivers at ${clubs} clubs, best ${best}, ${worse} better than one who stays`,
);

// A whole regular season in one go, as "To the end of this phase" plays it.
let regulars = 0,
  wire = 0,
  stops = 0,
  asked = 0;
for (let seed = 1; seed <= seeds; seed++) {
  let l = x.assistantRoster(
    career({ seed, ...(local || { clubs: 8, playoffClubs: 4, games: 82 }) }),
  );
  l = (await x.advance(l, quick, "phase")).league;
  const seen = new Set();
  const watch = (now) => {
    for (const w of now.waivers)
      if (w.clubId === now.user && !seen.has(w.playerId + w.date)) {
        seen.add(w.playerId + w.date);
        wire++;
        regulars += Number(top.has(w.playerId));
      }
  };
  const start = x.roster(l, l.user).sort((a, b) => x.quality(b) - x.quality(a));
  const need = { G: 2, D: 6, F: 12 };
  const top = new Set(
    Object.keys(need)
      .flatMap((k) => start.filter((p) => unit(p) === k).slice(0, need[k]))
      .map((p) => p.id),
  );
  for (let i = 0; i < 300 && l.phase === "Regular season"; i++) {
    l = (await x.advance(l, quick, "phase", watch)).league;
    if (l.phase !== "Regular season") break;
    stops++;
    const before = new Set(l.waivers.map((w) => w.playerId));
    const next = x.assistantRoster(l);
    if (JSON.stringify(next.waivers) === JSON.stringify(l.waivers) && x.blocker(next)) {
      console.log(`seed ${seed} stuck on ${l.date}: ${x.blocker(next).text}`);
      break;
    }
    asked += next.waivers.filter((w) => !before.has(w.playerId)).length;
    l = next;
    watch(l);
  }
}
console.log(
  `${seeds} seasons: ${wire} on waivers, ${regulars} of them regulars. Stopped ${stops} times, ${asked} waived when asked`,
);
