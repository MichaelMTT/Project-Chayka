// node scripts/tradeLongitudinal.mjs [comma-separated seeds] [seasons] [clubs] [games]
// Observe the actual CPU swap before assets change hands, without shipping a
// simulation callback or trying to infer draft rounds from translated receipts.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";

const root = "../src/renderer/sim/franchise/";
const market = new URL(root + "market.mts", import.meta.url);
const hook = registerHooks({
  load(url, ctx, next) {
    if (url !== market.href) return next(url, ctx);
    const source = readFileSync(market, "utf8");
    const signature = "export function swap(l: League, d: Deal) {";
    assert.equal(source.split(signature).length, 2);
    return {
      shortCircuit: true,
      format: "module-typescript",
      source: source.replace(
        signature,
        signature +
          "\n  globalThis.observeTrade(l,d);\n  executeSwap(l,d);\n  globalThis.checkOwners(l,d);\n}\nfunction executeSwap(l: League,d: Deal) {",
      ),
    };
  },
});
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["market", "create", "season", "core", "storage", "scouting", "transactions"].map(
      (n) => import(root + n + ".mts"),
    ),
  )),
);
const { quickEngine } = await import("./quick.mjs");
hook.deregister();

const [seeds = "26,198", seasons = "2", clubs = "16", games = "42"] = process.argv.slice(2);
assert.ok(seeds.split(",").length <= 4 && seeds.split(",").every((s) => /^\d+$/.test(s)));
assert.ok(
  [1, 2, 3, 4].includes(+seasons) && [8, 16, 32].includes(+clubs) && [28, 42, 84].includes(+games),
);
// Same assets, same date and roster. Only discard last season's finished
// results and expose the new season counter as openCamp will do.
function summer(l) {
  const fresh = { ...l, phase: "Training camp", season: l.season + 1, series: [], schedule: [] };
  const now = x.pickPrices(l),
    camp = x.pickPrices(fresh);
  const picks = l.picks.filter((p) => p.year === fresh.season + 1 && p.round === 1);
  const diff = picks.map((k) => Math.abs(now(k, null) - camp(k, null)));
  return {
    count: picks.length,
    changed: diff.filter((v) => v > 1e-8).length,
    largest: +Math.max(...diff).toFixed(2),
  };
}
const range = (l, wait = 0) => {
  const quote = x.pickPrices(l);
  const prices = l.picks
    .filter((p) => p.round === 1 && p.year === l.season + 1 + wait)
    .map((p) => quote(p, null));
  assert.equal(prices.length, l.clubs.length);
  return [Math.min(...prices), Math.max(...prices)].map((v) => +v.toFixed(2));
};
const tally = (obj, key) => (obj[key] = (obj[key] ?? 0) + 1);
let expected;
globalThis.checkOwners = (s, d) => {
  for (const [i, id] of d.clubs.entries()) {
    const { count, contracts, used, floorShortfall } = x.payroll(s, id);
    const after = expected[i].after;
    assert.deepEqual(
      [count, contracts, used, floorShortfall],
      [after.count, after.contracts, after.used, after.floorShortfall],
    );
  }
  for (const [i, ids] of d.picks.entries())
    for (const id of ids) assert.equal(s.picks.find((p) => p.id === id)?.owner, d.clubs[1 - i]);
  for (const [i, ids] of d.players.entries())
    for (const id of ids) assert.equal(s.players[id].clubId, d.clubs[1 - i]);
};
for (const seed of seeds.split(",").map(Number)) {
  let l = x.createLeague({
    ...x.defaultConfig(),
    seed,
    clubs: +clubs,
    playoffClubs: +clubs / 2,
    games: +games,
  });
  let swaps = 0;
  const picksSeen = new Set();
  for (let i = 0; i < +seasons; i++) {
    const year = l.season;
    const dates = x.seasonDates(year);
    const deadline = dates.deadline;
    const stars = Object.values(l.players).filter(
      (p) => p.status === "club" && x.isStar(p) && p.clubId !== l.user,
    );
    const r = {
      seed,
      year,
      stars: stars.length,
      protected: stars.filter((p) => !x.availableForTrade(l, p)).length,
      first: range(l),
      next: range(l, 1),
      trades: 0,
      when: {},
      rounds: Array(7).fill(0),
      future: 0,
      pickDeals: 0,
      players: 0,
      starsMoved: 0,
      protectedMoved: 0,
      expiring: 0,
      retraded: 0,
      firstCommitted: 0,
      plans: {},
      capRelief: 0,
      need: 0,
      shortAfter: 0,
      highestContracts: 0,
      illegal: 0,
      belowAsk: [],
      deadlineDeals: [],
      deadlineClubs: [],
    };
    globalThis.observeTrade = (s, d) => {
      assert.ok(!d.clubs.includes(s.user));
      r.trades++;
      swaps++;
      const regular = s.phase === "Regular season";
      const window = regular && s.date > x.addDays(deadline, -21);
      tally(
        r.when,
        !regular
          ? s.phase
          : s.date > deadline
            ? "late"
            : s.date === deadline
              ? "deadline"
              : window
                ? "previous20"
                : "early",
      );
      const verdict = x.judge(s, d);
      expected = verdict.caps;
      const result = x.project(s, d).after;
      if (verdict.problems.length) r.illegal++;
      if (!verdict.ok)
        r.belowAsk.push({
          day: s.date,
          missing: +(verdict.need - verdict.get).toFixed(2),
          floor: verdict.caps[1].before.floorShortfall - verdict.caps[1].after.floorShortfall,
        });
      assert.deepEqual(verdict.problems, []);
      for (const [i, ids] of d.picks.entries())
        for (const id of ids) {
          assert.equal(s.picks.find((p) => p.id === id)?.owner, d.clubs[i]);
        }
      const players = d.players.flat().map((id) => s.players[id]);
      r.players += players.length;
      r.starsMoved += players.filter(x.isStar).length;
      r.protectedMoved += players.filter((p) => x.isStar(p) && !x.availableForTrade(s, p)).length;
      if (window) {
        const target = s.players[d.players[1][0]];
        r.deadlineDeals.push({
          date: s.date,
          clubs: d.clubs,
          plans: d.clubs.map((id) => x.clubOf(s, id).plan),
          target: x.overall(target),
          players: players.length,
          active: d.clubs.map((id) => x.payroll(s, id).count),
          rental: x.yearsLeft(target) === 1 && !x.restricted(s, target),
          picks: d.picks.flat().map((id) => s.picks.find((p) => p.id === id).round),
          retained: Object.values(d.retain ?? {}).some((v) => v > 0),
        });
      }
      if (window) r.expiring += players.filter((p) => x.yearsLeft(p) === 1).length;
      if (d.picks.flat().length) r.pickDeals++;
      for (const id of d.picks.flat()) {
        const p = s.picks.find((k) => k.id === id);
        r.rounds[p.round - 1]++;
        if (p.year > x.contractSeason(s) + 1) r.future++;
        if (picksSeen.has(id)) r.retraded++;
        picksSeen.add(id);
      }
      for (const [j, id] of d.clubs.entries()) {
        const { before, after } = verdict.caps[j];
        r.highestContracts = Math.max(r.highestContracts, after.contracts);
        if (before.space < s.config.minimum && after.space > before.space) r.capRelief++;
        const plan = x.clubOf(s, id).plan;
        const incoming = d.players[1 - j].map((pid) => s.players[pid]);
        // This is a depth indicator. Wingers and centres can cover one another.
        const margins = (league) => {
          const active = x.roster(league, id).filter((p) => x.available(league, p));
          return Object.entries(x.dressed).map(([k, n]) => [
            k,
            active.filter((p) => x.group(p.position) === k).length - n,
          ]);
        };
        const gaps = margins(s)
          .filter(([, delta]) => delta <= 0)
          .map(([k]) => k);
        if (incoming.some((p) => gaps.includes(x.group(p.position)))) r.need++;
        if (margins(result).some(([, delta]) => delta < 0)) r.shortAfter++;
        const a = (r.plans[plan] ??= { sides: 0, picks: 0, under25: 0 });
        a.sides++;
        a.picks += d.picks[1 - j].length;
        a.under25 += incoming.filter((p) => x.ageOf(s, p) < 25).length;
      }
    };
    const progress = (s) => {
      if (s.date === deadline) {
        r.deadline = range(s);
        r.deadlineClubs = s.clubs
          .filter((c) => c.id !== s.user)
          .map((c) => {
            const { contracts, count, space, floorShortfall } = x.payroll(s, c.id);
            return { id: c.id, contracts, count, space, floorShortfall };
          });
      }
      if (s.date === dates.open)
        r.openFloorMiss = s.clubs.filter(
          (c) => c.id !== s.user && x.payroll(s, c.id).floorShortfall > 0,
        ).length;
      if (s.date === dates.market) r.summer = summer(s);
      if (s.date === x.addDays(dates.camp, -1)) r.beforeCamp = summer(s);
      if (s.draft && !r.draw) r.draw = range(s);
    };
    progress(l);
    for (let step = 0; step < 160 && l.season === year; step++) {
      l = (await x.advance(l, quickEngine, l.phase === "Free agency" ? "week" : "month", progress))
        .league;
      if (l.draft && x.onClock(l)) {
        l = x.runDraft(l, true);
      } else if (x.blocker(l)) {
        l = x.assistantRoster(l);
        x.fitCap(l, l.user, (p) => x.waive(l, p));
      }
    }
    assert.equal(l.season, year + 1, l.date + " " + x.blocker(l)?.text);
    r.firstCommitted = l.picks.filter(
      (p) => p.year === l.season + 1 && p.round === 1 && p.owner !== p.original,
    ).length;
    assert.equal(r.beforeCamp.count, +clubs);
    const rows = x.transactionRows(l);
    const trades = rows.filter((m) => m.kind === "Trade");
    assert.equal(trades.length, swaps);
    for (const m of trades)
      assert.deepEqual(
        x
          .receiptParts(m)
          .filter((p) => p.id)
          .map((p) => p.id),
        m.participants.map((p) => p.id),
      );
    r.history = rows.length;
    r.archived = l.earlierMoves?.length ?? 0;
    l = x.checkLeague(JSON.parse(JSON.stringify(l)));
    assert.deepEqual(x.transactionRows(l), rows);
    console.log(JSON.stringify(r));
  }
}
