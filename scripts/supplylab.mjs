// Compares the players a new league starts with and those drafts supply in the long run, by place in
// the league: the best 96 forwards, the next 96 and so on. If the two differ, lineups drift.
// Clubs are not simulated, so these are not line averages. leaguelab has those.
// node scripts/supplylab.mjs [--classes=100] [--seed=1] [--draft.base=67.5] [--growth.bloomTo=86]
const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["core", "create", "growth", "season", "scale"].map((n) => import(f + n + ".mts")),
  )),
);
let classes = 100,
  seed = 1;
for (const a of process.argv.slice(2)) {
  const [, key, v] = a.match(/^--([\w.]+)=(.+)$/) ?? [];
  if (key === "classes") classes = +v;
  else if (key === "seed") seed = +v;
  else if (/^(draft|growth)\.\w+$/.test(key ?? "")) {
    const [group, name] = key.split(".");
    if (!(name in x[group])) throw Error(`${key} is not in scale.mts.`);
    x[group][name] = +v;
  } else throw Error(`Unknown option ${a}`);
}
const all = (l) => Object.values(l.players);
const kind = (p) => ({ C: "F", W: "F", D: "D", G: "G" })[x.group(p.position)];
/** Averages of each block of players, best first. A row is an overall and how many players it stands for. */
function blocks(rows, size, n) {
  const sorted = rows.sort((a, b) => b[0] - a[0]);
  const out = [];
  let i = 0,
    left = sorted[0]?.[1] ?? 0;
  for (let b = 0; b < n; b++) {
    let need = size,
      sum = 0;
    while (need > 1e-9 && i < sorted.length) {
      const take = Math.min(need, left);
      sum += take * sorted[i][0];
      need -= take;
      left -= take;
      if (left <= 1e-9) left = sorted[++i]?.[1] ?? 0;
    }
    out.push(Math.round((sum / (size - need)) * 10) / 10);
  }
  return out;
}
const table = (rows) => ({
  forwards: blocks(rows.F, 96, 5),
  defence: blocks(rows.D, 64, 4),
  goalies: blocks(rows.G, 32, 2),
  rated90: Math.round(
    [...rows.F, ...rows.D, ...rows.G].reduce((n, r) => n + (r[0] >= 90) * r[1], 0),
  ),
});
const fresh = { F: [], D: [], G: [] },
  later = { F: [], D: [], G: [] };
const starts = 6;
for (let i = 0; i < starts; i++)
  for (const p of all(x.createLeague({ ...x.defaultConfig(), seed: seed + i })))
    if (p.status !== "pool") fresh[kind(p)].push([x.overall(p), 1 / starts]);

const per = 25;
for (let i = 0; i < classes / per; i++) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: seed + 50 + i });
  l.players = {};
  for (let c = 0; c < per; c++) x.makeClass(l, 2026);
  const clubs = l.clubs.filter((c) => c.id !== l.user);
  all(l).forEach((p, k) =>
    Object.assign(p, { status: "minors", clubId: clubs[k % clubs.length].id }),
  );
  const stays = new Map(all(l).map((p) => [p.id, 1]));
  for (let y = 2026; y < 2048; y++) {
    l.season = y;
    l.date = x.seasonDates(y).open;
    for (const p of all(l)) {
      const age = x.ageOf(l, p);
      // The yearly chance to retire, as in clubs.mts
      if (age > 33) {
        const quits = (age - 33) * 0.11 - (x.quality(p) - x.rated.useful) * 0.028;
        stays.set(p.id, stays.get(p.id) * (1 - Math.max(0, Math.min(0.95, quits))));
      }
      if (age >= 19) later[kind(p)].push([x.overall(p), stays.get(p.id) / classes]);
    }
    for (const [date, share] of Object.entries(x.growthDays(y))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    x.reconsider(l);
  }
}
const show = (name, t) =>
  console.log(
    name.padEnd(12),
    ...Object.entries(t).map(([k, v]) => `${k} ${[v].flat().join(" ")}  `),
  );
show("new league", table(fresh));
show("from drafts", table(later));
