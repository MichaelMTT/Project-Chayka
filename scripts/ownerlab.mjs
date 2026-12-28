// node scripts/ownerlab.mjs from the repository root with the supplied assets.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import fs from "node:fs";
const f = "./src/renderer/sim/franchise/",
  x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "art",
        "create",
        "market",
        "core",
        "storage",
        "lines",
        "season",
        "office",
        "records",
        "postseason",
      ].map((k) => import(pathToFileURL(resolve(f + k + ".mts")))),
    )),
  );
const tables = Object.fromEntries(
  ["clubs", "teams", "players", "ratings", "coaches", "nations"].map((k) => [
    k,
    fs.readFileSync("Chayka Assets/data/" + k + ".csv", "utf8"),
  ]),
);
const art = x.artFrom(tables),
  teams = x.localTeams(art, x.looksFor(art, 32));

const results = [];
for (const seed of [1, 2, 3, 4]) {
  const c = { ...x.defaultConfig(), seed },
    ids = x.createLeague(c).clubs.map((k) => k.id);
  for (const id of ids) {
    const l = x.createLeague(c, id, teams),
      o = l.office,
      club = x.clubOf(l, id);
    const [g, profit, extra] = o.goals;
    const options = Array.from({ length: 21 }, (_, i) => (60 + 5 * i) / 100).map((price) => ({
      price,
      value: x.result(x.forecast(l, price)),
      ...x.gateAt(l, price),
    }));
    const best = options.reduce((a, b) => (a.value >= b.value ? a : b));
    const at = options[8];
    const own = x.roster(l, id),
      farm = x.roster(l, id, "minors");
    const row = {
      seed,
      club: club.short,
      plan: club.plan,
      goal: x.goalText(g),
      primary: g.kind,
      target: profit.target,
      third: extra.kind,
      ask: extra.target,
      under23: own.filter((p) => x.ageOf(l, p) <= 22).length,
      market: x.market(l),
      usual: x.usualPrice(l),
      fans: at.crowd,
      forecast: at.value,
      policy: o.sales ? x.policyFor(l, o.sales.mode) : undefined,
      optimal: best.price,
      best: best.value,
      gain: best.value - at.value,
      farm: farm.length,
      farmPay: farm.reduce((v, p) => v + x.hit(p), 0),
      cap: x.payroll(l, id).used,
      staff: x.payroll(l, id).staff,
      budget: x.staffBudget(l),
    };
    x.setGoals(l);
    row.recalculated = o.goals[1].target;
    row.revisedThird = o.goals[2].target;
    results.push(row);
  }
}

console.log({
  starts: results.length,
  inconsistent: results.filter((a) => a.target !== a.recalculated || a.ask !== a.revisedThird)
    .length,
  changedFinancialTarget: results.filter((a) => a.target !== a.recalculated).length,
  conflict: results.filter(
    (a) =>
      (a.plan === "Contending" && a.primary === "place") ||
      (a.plan === "Rebuilding" && a.primary !== "place"),
  ).length,
  blockedYouth: results.filter((a) => a.third === "young" && !a.under23).length,
  delegated: Object.fromEntries(
    ["Access", "Renewals", "Premium"].map((p) => [p, results.filter((r) => r.policy === p).length]),
  ),
  prices: new Set(results.map((r) => r.optimal)).size,
  overBudget: results.filter((r) => r.staff > r.budget).length,
});
