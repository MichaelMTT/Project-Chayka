// Follows the money and the owner of the user's club over many seasons, with the score-only stand-in.
// The assistant runs the club, and in summer the club is run like all the others.
// node scripts/moneylab.mjs [careers] [seasons] [--from=1] [--price=1]
import { quickEngine } from "./quick.mjs";

const flag = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["core", "create", "lines", "market", "office", "scouting", "season"].map(
      (n) => import(f + n + ".mts"),
    ),
  )),
);
const [careers = 4, seasons = 10] = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"))
  .map(Number);
const rows = [],
  met = {},
  young = [],
  bad = [];
for (let i = 0; i < careers; i++) {
  const c = { ...x.defaultConfig(), clubs: 16, playoffClubs: 8, seed: +flag("from", 1) + i };
  const ids = x.createLeague(c).clubs.map((k) => k.id);
  const home = ids[(i * 5) % 16];
  let l = x.createLeague(c, home);
  l = x.setPrice(l, +flag("price", 1));
  for (let s = 0; s < seasons; s++) {
    const year = l.season;
    let paid;
    while (l.season === year) {
      l.affiliate.schedule = [];
      // Nobody signs for the user's club. In summer the user sits elsewhere, so it is run like the others.
      const summer =
        l.phase === "Draft" || (l.phase === "Free agency" && l.date < `${year + 1}-09-12`);
      l.user = summer ? ids.find((id) => id !== home) : home;
      const step =
        l.phase === "Playoffs" ? "phase" : summer || l.phase === "Free agency" ? "week" : "month";
      l = (await x.advance(l, quickEngine, step)).league;
      if (l.phase === "Playoffs") paid ??= structuredClone(l.office.book.out);
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      else if (x.blocker(l)) {
        l = x.assistantRoster(l);
        x.fitCap(l, l.user, (p) => x.waive(l, p));
      }
    }
    l.user = home;
    const b = l.office.past[0],
      { cap } = l.config;
    if (x.balance(b) !== l.office.book.open) bad.push(`${year} does not carry over`);
    if (paid && ["players", "staff", "operations"].some((k) => paid[k] !== b.out[k]))
      bad.push(`${year} paid salaries after the regular season`);
    const r = l.office.reviews[0];
    for (const g of r.goals) {
      const m = (met[g.kind] ??= [0, 0]);
      m[Number(g.met)]++;
      if (g.kind === "young") young.push([g.target, parseInt(g.text)]);
    }
    const table = l.history[0].standings;
    rows.push({
      place: table.findIndex((q) => q.clubId === l.user) + 1,
      result: x.result(b) / cap,
      balance: x.balance(b) / cap,
      crowd: b.crowd / b.gates / x.economy.arena,
      interest: l.office.interest,
      trust: r.trust,
      owner: b.in.owner / cap,
      payout: b.out.payout / cap,
      players: b.out.players / cap,
    });
  }
}
const mean = (a) => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length);
const show = (name, list) =>
  console.log(
    name.padEnd(12),
    ...Object.keys(rows[0]).map((k) => `${k} ${mean(list.map((r) => r[k])).toFixed(3)}`),
  );
show("all", rows);
show(
  "first four",
  rows.filter((r) => r.place <= 4),
);
show(
  "middle",
  rows.filter((r) => r.place > 4 && r.place <= 12),
);
show(
  "last four",
  rows.filter((r) => r.place > 12),
);
console.log(
  "result from",
  Math.min(...rows.map((r) => r.result)).toFixed(3),
  "to",
  Math.max(...rows.map((r) => r.result)).toFixed(3),
);
for (const [k, [no, yes]] of Object.entries(met))
  console.log("goal", k, `${yes} of ${yes + no} met`);
console.log(bad.length ? bad.join("\n") : `The money adds up in ${rows.length} seasons.`);
if (young.length) console.log("young, asked and played:", young.map((y) => y.join("/")).join(" "));
