// Offers the same share of the asking price to 200 players and counts who signs, asks every club what
// one player would cost it, and plays summers to look at arbitration.
// node scripts/talklab.mjs [--seed=1] [--players=200] [--summers=2]
import { quickEngine } from "./quick.mjs";

const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["core", "create", "market", "negotiate", "restricted", "scouting", "season"].map(
      (n) => import(f + n + ".mts"),
    ),
  )),
);
const flag = (n, d) => +(process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d);
const seed = flag("seed", 1);
const l = x.createLeague({ ...x.defaultConfig(), seed });
const all = Object.values(l.players)
  .filter((p) => p.contract && !p.contract.entry && x.quality(p) >= 74)
  .sort((a, b) => (a.id < b.id ? -1 : 1));
const step = Math.max(1, Math.floor(all.length / flag("players", 200)));
const people = all.filter((_, i) => i % step === 0).slice(0, flag("players", 200));
/** The career as if this player were in the last season of a contract with the user, and nobody else */
const alone = (p) => {
  const q = structuredClone(p);
  Object.assign(q, { clubId: l.user, status: "club", morale: 60 });
  q.contract = { salary: p.contract.salary, years: 1, entry: false };
  return {
    ...l,
    news: [],
    moves: [],
    schedule: [],
    history: [],
    picks: [],
    players: { ...Object.fromEntries(x.roster(l, l.user).map((r) => [r.id, r])), [q.id]: q },
  };
};
const middle = (list, at = 0.5) => [...list].sort((a, b) => a - b)[Math.floor(list.length * at)];
const pct = (n) => (n * 100).toFixed(0) + "%";
const tables = people.map((p) => [p, alone(p)]);
for (const [name, base] of [
  ["the opening demand", (t) => t.demand.salary],
  ["the value of the rating", (t, p) => x.worth(x.quality(p), l.config)],
]) {
  const row = [];
  for (const share of [0.8, 0.85, 0.88, 0.91, 0.94, 0.97, 1, 1.03]) {
    let signed = 0;
    for (const [p, start] of tables) {
      let n = start;
      const t = x.talksWith(n, n.players[p.id]);
      const salary = Math.min(
        l.config.cap * 0.2,
        Math.max(l.config.minimum, Math.round((base(t, p) * share) / 25000) * 25000),
      );
      // The same offer three times, because a counteroffer may come down to it.
      for (let i = 0; i < 3; i++) {
        const r = x.offerContract(n, p.id, { salary, years: t.ask.years });
        n = r.league;
        if (r.reply.answer === "accept") signed++;
        if (r.reply.answer !== "counter") break;
      }
    }
    row.push(`${pct(share)}: ${pct(signed / tables.length)}`);
  }
  console.log(`Sign for a share of ${name}, seed ${seed}. ${row.join(", ")}`);
}
const apart = people.map((p) => {
  const free = { ...p, clubId: null, status: "free", contract: null };
  const price = l.clubs.map(
    (c) =>
      x.asks({ ...l, phase: "Free agency", date: x.seasonDates(l.season).market }, free, c.id)
        .salary,
  );
  return Math.max(...price) / Math.min(...price) - 1;
});
console.log(
  `Dearest against cheapest club: median ${pct(middle(apart))}, a tenth under ${pct(middle(apart, 0.1))}, a tenth over ${pct(middle(apart, 0.9))}. ${pct(apart.filter((v) => v >= 0.1).length / apart.length)} are 10% apart or more`,
);
let g = l;
const seen = new Map();
for (let s = 0; s < flag("summers", 0); s++) {
  // The games do not matter here, so the quick stand-in plays them.
  const year = g.season;
  for (let i = 0; i < 400 && g.season === year; i++) {
    g = (await x.advance(g, quickEngine, g.phase === "Free agency" ? "day" : "month")).league;
    if (g.draft && x.onClock(g)) g = x.runDraft(g, true);
    else if (x.blocker(g)) {
      g = x.assistantRoster(g);
      x.fitCap(g, g.user, (p) => x.waive(g, p));
    }
    g.affiliate.schedule = [];
    for (const m of g.moves) {
      const paid = /awarded \$([\d.]+)M/.exec(m.text);
      if (m.kind === "Arbitration" && paid)
        seen.set(m.date + m.text, { salary: (paid[1] * 1e6) / g.config.cap });
      if (m.kind === "Arbitration" && / released after /.test(m.text)) {
        const p = Object.values(g.players).find((q) => m.text.startsWith(q.name + " "));
        seen.set(m.date + m.text, { left: m.text, quality: p && x.quality(p) });
      }
    }
  }
}
if (flag("summers", 0)) {
  const list = [...seen.values()];
  const pay = list.filter((v) => v.salary).map((v) => v.salary);
  console.log(
    `${pay.length} awards seen, highest ${pct(Math.max(0, ...pay))} of the cap, ${pay.filter((v) => v > 0.2).length} over 20%. ` +
      `Payrolls ${pct(middle(g.clubs.map((c) => x.payroll(g, c.id).used / g.config.cap)))} of the cap in the middle. ` +
      `Released after an award: ${
        list
          .filter((v) => v.left)
          .map((v) => `${v.left} (${v.quality})`)
          .join("; ") || "nobody"
      }`,
  );
}
