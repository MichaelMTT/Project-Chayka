import { hash } from "./affiliate.mts";
import { activeClause, clauseStops, consent } from "./clauses.mts";
import { addDays, ageOf, available, group, hit, roster, yearsLeft } from "./core.mts";
import { seasonDates } from "./create.mts";
import { recentlyTraded } from "./friends.mts";
import { dressed, payroll, restricted } from "./market.mts";
import type { League, Player } from "./types.mts";

type Candidate = {
  buyerId: string;
  targetId: string;
  reason: "Listed" | "Trade request" | "Depth need" | "Deadline rental";
  counterpartIds: string[];
};

const maximum = 12;
const buyersPerTarget = 3;
const ageKnown = (p: Player) => !p.estimatedBirth && Number.isFinite(Date.parse(p.birth));

/** A reported request is a private opening for a conversation, not consent to move. */
function permitsInquiry(l: League, p: Player, other: string) {
  if (clauseStops(l, p, other)) return false;
  const clause = p.request && activeClause(l, p);
  if (!clause) return true;
  const accepted = consent(l, p.id, other);
  return (
    (clause.kind === "M-NTC" && !!clause.clubs && !clause.clubs.includes(other)) ||
    (!!accepted?.yes && l.date <= accepted.until)
  );
}

function openRoster(
  l: League,
  clubId: string,
  recent: ReadonlySet<string>,
  pending: ReadonlySet<string>,
) {
  return roster(l, clubId).filter(
    (p) => !!p.contract && !recent.has(p.id) && !pending.has(p.id) && available(l, p),
  );
}

function publicDeployment(l: League, p: Player) {
  const enough = (s: Player["career"][number] | undefined) =>
    !!s &&
    !s.playoffs &&
    s.season >= l.season - 1 &&
    s.season <= l.season &&
    (p.position === "G" ? s.gp >= 6 && s.sa >= 120 : s.gp >= 10 && s.toi >= s.gp * 9 * 60);
  return enough(l.stats[p.id]) || p.career.some(enough);
}

const pendingTarget = (buyerId: string, targetId: string) => buyerId + "/" + targetId;

/** Shadow candidate search only. Current trade judging and pricing still own every full package. */
export function incomingOfferPriority(l: League): Candidate[] {
  const deadline = seasonDates(l.season).deadline;
  const regular = l.phase === "Regular season";
  if (
    l.level ||
    (!regular && l.phase !== "Free agency") ||
    (regular && l.config.tradeDeadline && l.date > deadline)
  )
    return [];

  const near = regular && l.config.tradeDeadline && l.date >= addDays(deadline, -13);
  const recent = recentlyTraded(l);
  const contested = new Set([...l.sheets, ...l.hearings].map((item) => item.playerId));
  const listed = new Set(l.block);
  const open = new Set(
    l.offers
      .filter((o) => o.date > addDays(l.date, -7) && o.clubs[1] === l.user)
      .flatMap((o) => o.players[1].map((id) => pendingTarget(o.clubs[0], id))),
  );
  const targets = openRoster(l, l.user, recent, contested).map((p) => ({
    p,
    listed: listed.has(p.id),
    requested: !!p.request,
    observed: publicDeployment(l, p),
    salary: hit(p),
    kind: group(p.position) as keyof typeof dressed,
    controlledYouth: ageKnown(p) && ageOf(l, p) <= 25 && yearsLeft(p) > 1,
    rental: near && ageKnown(p) && yearsLeft(p) === 1 && !restricted(l, p),
  }));
  const userSpace = payroll(l, l.user).space;
  const results: { candidate: Candidate; score: number; tie: number }[] = [];

  for (const buyer of l.clubs) {
    if (buyer.id === l.user) continue;
    const buyerSpace = payroll(l, buyer.id).space;
    const counts = { C: 0, W: 0, D: 0, G: 0 };
    for (const p of roster(l, buyer.id)) if (available(l, p)) counts[group(p.position)]++;
    const returns = openRoster(l, buyer.id, recent, contested)
      .filter((p) => permitsInquiry(l, p, l.user))
      .map((p) => ({ p, salary: hit(p) }));

    for (const target of targets) {
      const { p, kind, salary } = target;
      if (open.has(pendingTarget(buyer.id, p.id)) || !permitsInquiry(l, p, buyer.id)) continue;
      const shortage = Math.max(0, dressed[kind] - counts[kind]);
      const thin = counts[kind] === dressed[kind];
      const rental = target.rental && buyer.plan === "Contending" && (shortage > 0 || thin);
      if (!target.listed && !target.requested && !(target.observed && (shortage || thin))) continue;

      const counterpartIds = returns
        .filter(
          ({ p: q, salary: counterSalary }) =>
            (kind !== group(q.position) || target.listed || target.requested) &&
            Math.abs(counterSalary - salary) < l.config.cap * 0.05 &&
            userSpace + salary >= counterSalary &&
            buyerSpace + counterSalary >= salary,
        )
        .sort(
          (a, b) =>
            Math.abs(a.salary - salary) - Math.abs(b.salary - salary) ||
            a.p.id.localeCompare(b.p.id),
        )
        .map(({ p: q }) => q.id);
      if (!counterpartIds.length) continue;

      const youth = target.controlledYouth && buyer.plan !== "Contending";
      const score =
        (target.listed ? 10 : target.requested ? 6 : 0) +
        Math.min(shortage, 2) * 3 +
        Number(thin) +
        Number(rental) * 2 +
        Number(youth) +
        Number(target.observed);
      const reason = target.listed
        ? "Listed"
        : target.requested
          ? "Trade request"
          : rental
            ? "Deadline rental"
            : "Depth need";
      results.push({
        candidate: { buyerId: buyer.id, targetId: p.id, reason, counterpartIds },
        score,
        tie: hash([l.config.seed, l.date, buyer.id, p.id].join("/")),
      });
    }
  }
  results.sort(
    (a, b) =>
      b.score - a.score ||
      a.tie - b.tie ||
      a.candidate.targetId.localeCompare(b.candidate.targetId) ||
      a.candidate.buyerId.localeCompare(b.candidate.buyerId),
  );
  const shortlist: Candidate[] = [];
  const buyers = new Map<string, number>();
  for (const { candidate } of results) {
    const used = buyers.get(candidate.targetId) ?? 0;
    if (used >= buyersPerTarget) continue;
    shortlist.push(candidate);
    buyers.set(candidate.targetId, used + 1);
    if (shortlist.length === maximum) break;
  }
  return shortlist;
}
