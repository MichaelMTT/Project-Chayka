import { addDays, available, clubOf } from "./core.mts";
import { trait } from "./form.mts";
import { startFor, strain } from "./goalies.mts";
import { iceLimits, iceRows, iceTimeOf, withShare } from "./iceTime.mts";
import { lineProblems, repairLines } from "./lines.mts";
import { staffBudget } from "./office.mts";
import { planGames, planOf } from "./plans.mts";
import { promisesNow } from "./promises.mts";
import { asks, hindered, posts, type Terms } from "./staffMarket.mts";
import type { League, Staff } from "./types.mts";
import type { Lines } from "../engine/contract.mts";

const services = {
  "Assistant coach": {
    key: "shift",
    name: "Shift Review",
    benefit:
      "Checks a missed development target against an ice-time change and shows whose minutes would fall.",
  },
  "Goalie coach": {
    key: "rest",
    name: "Rest Window",
    benefit:
      "Compares the two goalies’ recent starts and workload on the second night of consecutive games.",
  },
} as const;

/** A fixed one-in-six chance per eligible person. No career RNG, task or contract effects. */
export function staffBadge(l: League, s: Staff, role = s.role) {
  if ((role !== "Assistant coach" && role !== "Goalie coach") || !posts(s).includes(role))
    return null;
  return trait(`review-v1/${l.config.seed}/${s.id}`, 238) < 1 / 6 ? services[role] : null;
}

/** Preview the actual post and terms being offered. Never treat a hypothetical release as funding. */
export function badgeOffer(l: League, s: Staff, terms: Terms = asks(s)) {
  const badge = staffBadge(l, s, terms.role);
  if (!badge) return null;
  const otherPay = l.staff.reduce(
    (n, x) => n + (x.clubId === l.user && x.id !== s.id ? x.salary : 0),
    0,
  );
  return {
    badge,
    salary: terms.salary,
    years: terms.years,
    remaining: staffBudget(l) - otherPay - terms.salary,
    blocked: hindered(l, s, terms),
  };
}

function shiftReview(l: League, lines: Lines) {
  const club = clubOf(l, l.user),
    current = iceRows(l, club, lines);
  const targets = current
    .flatMap(({ p, target }) => {
      const plan = planOf(l, p),
        last = plan?.last;
      if (
        !last ||
        plan.season !== l.season ||
        last.date < plan.date ||
        last.date > l.date ||
        last.where !== "club" ||
        plan.where !== "club" ||
        last.target === undefined ||
        plan.target !== last.target ||
        last.verdict !== "Short on minutes" ||
        last.there !== planGames ||
        !last.played ||
        target >= last.target ||
        club.instructions[p.id]?.evenStrength
      )
        return [];
      return [
        { p, goal: last.target, observed: last.minutes, played: last.played, date: last.date },
      ];
    })
    .sort((a, b) => b.goal - b.observed - (a.goal - a.observed) || a.p.id.localeCompare(b.p.id));
  if (!targets.length) return null;
  const protectedIds = new Set(
    promisesNow(l)
      .filter((p) => p.promise?.kind === "minutes")
      .map((p) => p.id),
  );
  const ice = iceTimeOf(club);
  for (const { p, goal, observed, played, date } of targets) {
    const group = lines.forwards.some((line) => line.includes(p.id)) ? "forwards" : "defence";
    const index = lines[group].findIndex((line) => line.includes(p.id));
    const prior = current.find((r) => r.p.id === p.id)!;
    const old = ice[group][index];
    // Compare one through four percentage points, stopping at the first target hit.
    let choice = null;
    for (let step = 1; step <= 4; step++) {
      const shares = withShare(ice[group], index, old + step, iceLimits[group]);
      if (shares[index] <= old) break;
      const after = iceRows(l, { ...club, iceTime: { ...ice, [group]: shares } }, lines);
      const proposed = after.find((r) => r.p.id === p.id)!.target;
      if (proposed <= prior.target || proposed > goal + 0.5) break;
      const costs = after
        .map((r, i) => ({ p: r.p, cut: current[i].target - r.target }))
        .filter((r) => r.cut > 0.001)
        .sort((a, b) => b.cut - a.cut);
      if (
        !costs.length ||
        costs.some(
          (r) =>
            protectedIds.has(r.p.id) || planOf(l, r.p) || club.instructions[r.p.id]?.evenStrength,
        )
      )
        break;
      choice = {
        key: "shift" as const,
        date,
        player: p.id,
        goal,
        observed,
        played,
        unit: prior.unit,
        before: prior.target,
        after: proposed,
        fromShare: old,
        toShare: shares[index],
        largestCost: { player: costs[0].p.id, minutes: costs[0].cut },
        affected: costs.length,
      };
      if (proposed >= goal) break;
    }
    if (choice) return choice;
  }
  return null;
}

function restReview(l: League, lines: Lines) {
  const club = clubOf(l, l.user);
  const games = l.schedule.filter((g) => !g.series && (g.home === l.user || g.away === l.user));
  const next = games.find((g) => !g.result && g.date >= l.date);
  if (!next || club.start?.game === next.id || club.workload === "own") return null;
  const yesterday = addDays(next.date, -1),
    from = addDays(next.date, -14);
  const recent = games.filter((g) => g.date >= from && g.date < next.date);
  if (recent.some((g) => !g.result?.goalies) || !recent.length) return null;
  const previous = recent.at(-1)!;
  const starters = recent.map((g) => g.result!.goalies![g.home === l.user ? 0 : 1]);
  const last = starters.at(-1)!;
  if (previous.date !== yesterday || !lines.goalies.includes(last)) return null;
  const other = lines.goalies.find((id) => id !== last);
  if (!other || !lines.goalies.every((id) => available(l, l.players[id]))) return null;
  const automatic = startFor(l, club, next, lines.goalies);
  if (automatic.id !== other) return null;
  const load = (id: string) => ({
    player: id,
    starts: starters.filter((s) => s === id).length,
    strain: strain(l, l.user, id, next.date),
  });
  const rested = load(other),
    prior = load(last);
  if (rested.strain > prior.strain) return null;
  return {
    key: "rest" as const,
    game: next.id,
    date: next.date,
    prior,
    rested,
    reason: automatic.why,
    promised: promisesNow(l).some(
      (p) => p.promise?.kind === "starts" && lines.goalies.includes(p.id),
    ),
  };
}

/** Read-only comparison for an employed specialist. A vacancy, stale ID or ambiguous lead gets no advice. */
export function badgeReview(l: League, staffId: string) {
  if (l.level || l.phase !== "Regular season") return null;
  const s = l.staff.find((x) => x.id === staffId && x.clubId === l.user);
  if (
    !s ||
    s.years <= 0 ||
    l.staff.some((x) => x !== s && x.clubId === l.user && x.role === s.role)
  )
    return null;
  const badge = staffBadge(l, s);
  if (!badge) return null;
  const club = clubOf(l, l.user);
  const lines = club.lines ?? repairLines(l, club).lines;
  if (!lines || lineProblems(l, l.user, lines).length) return null;
  return badge.key === "shift" ? shiftReview(l, lines) : restReview(l, lines);
}
