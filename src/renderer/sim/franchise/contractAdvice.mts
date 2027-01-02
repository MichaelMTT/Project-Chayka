import { isYou } from "./coach.mts";
import { ageOf, clamp, money } from "./core.mts";
import {
  affiliateMaximum,
  affiliateMinimum,
  affiliateSalary,
  canTalk,
  signedPayroll,
  contractLimit,
  entryDeal,
  extensionCounter,
  offerLimit,
  payroll,
  reserveListBlock,
  seekingNhl,
  talksWith,
  twoWayEligible,
  validateOffer,
} from "./market.mts";
import { salaryFor, type Terms } from "./negotiate.mts";
import { offersTo } from "./offers.mts";
import { projections } from "./projections.mts";
import { capForecast } from "./salaryCap.mts";
import { AVERAGE } from "./staff.mts";
import { tradeFitsAt } from "./tradeFit.mts";
import { rolesAt } from "./tradeRole.mts";
import type { League, Player } from "./types.mts";
import { viewerKnowledge, visibleOverall } from "./viewerKnowledge.mts";
import { wantsOf, wantText } from "./wants.mts";

export type ContractAdvice = {
  coach: string;
  scout: string;
  adviser: string;
  evidence: string;
  impact: string;
  warning?: string;
  terms: Terms | null;
  range: [number, number] | null;
  blocked: string | null;
};

// Same position and career stage. Use public NHL salaries, never internal trade value.
function comparables(l: League, p: Player) {
  const age = ageOf(l, p);
  const prices = Object.values(l.players)
    .flatMap((q) =>
      q.id !== p.id &&
      q.position === p.position &&
      q.contract &&
      q.status === "club" &&
      Math.abs(ageOf(l, q) - age) <= 2
        ? [q.contract.salary]
        : [],
    )
    .sort((a, b) => a - b);
  const i = Math.floor(prices.length / 2);
  const median = prices.length
    ? (prices[i] + prices[Math.floor((prices.length - 1) / 2)]) / 2
    : null;
  const deal = p.contract
    ? `Current NHL pay ${money(p.contract.salary)}. `
    : p.ahlDeal
      ? "AHL-only deal. An NHL signing replaces it. "
      : "";
  return {
    median,
    evidence:
      deal +
      (median
        ? `${prices.length} NHL peers at ${p.position} within two years of age. Median ${money(median)}.`
        : "No same-position NHL peers within two years of age."),
  };
}

function assessments(l: League, p: Player) {
  const staff = l.staff.filter((s) => s.clubId === l.user && s.years > 0 && !isYou(s));
  const coach =
    staff.find((s) => s.role === "Head coach") ?? staff.find((s) => s.role === "Assistant coach");
  const scout = staff.some((s) => s.role === "Scout");
  const view = viewerKnowledge(l, p);
  const fit = tradeFitsAt(l, l.user, [p.id])(p);
  const role = rolesAt(l, l.user, (q) => visibleOverall(l, q))(p).text;
  const need = fit.need.startsWith("Opening");
  const style = fit.signals[0];
  const fitText = style
    ? `${fit.label} (${style.metric.toLowerCase()}, ${fit.confidence.toLowerCase()} confidence).`
    : "System fit unknown.";
  const usage =
    role === "Extra"
      ? "Depth minutes. Consider regular AHL work."
      : role === "Unconfirmed"
        ? "Review usage before promising minutes."
        : "Plan regular rotation minutes.";
  const trusted = coach && coach.rating >= AVERAGE;
  const assessment = coach
    ? `${coach.name} · ${role}. ${fit.need}. ` +
      (trusted ? `${usage} ${fitText}` : "Tentative role. Check usage and system fit.")
    : `No available coach. ${fit.need}.`;
  // Only signed club players get the same projection shown on their player card.
  const own = !view && scout && p.clubId === l.user && p.contract ? projections(l)(p) : null;
  const knowledge = own?.confidence
    ? "Club projection as of " +
      l.date +
      " \u00b7 " +
      own.range.join("-") +
      ", " +
      own.confidence.toLowerCase() +
      " confidence."
    : !view
      ? "Club player. Use the roster evaluation."
      : view.label === "?"
        ? "No reliable estimate yet."
        : `${view.date ?? "Public stats as of " + l.date} · ${view.label}, ${view.confidence.toLowerCase()} confidence. ${view.peak === "?" ? "Ceiling unknown." : "Projected " + view.peak + "."}`;
  return {
    coach: assessment,
    scout: (scout ? "" : "No active scout. ") + knowledge,
    depth: !!trusted && role === "Extra" && !need,
    need,
    trusted: !!trusted && (!view || (scout && view.label !== "?" && view.confidence !== "Low")),
  };
}

const room = (n: number) => (n < 0 ? `${money(-n)} over cap` : `${money(n)} room`);

/** No changes to talks, player or payroll. Only the existing Send action negotiates. */
export function contractAdvice(l: League, p: Player, counter?: Terms): ContractAdvice {
  const { coach, scout, depth, need, trusted } = assessments(l, p);
  const { median, evidence } = comparables(l, p);
  const cap = payroll(l, l.user);
  const count = (n: number) => `${n}${l.config.nhlRules ? "/" + contractLimit : ""} contracts`;
  const blocked = (reason: string): ContractAdvice => ({
    coach,
    scout,
    evidence,
    adviser: "No new proposal.",
    impact: `Today · ${room(cap.space)}, ${count(cap.contracts)}.`,
    terms: null,
    range: null,
    blocked: reason,
  });
  const stop = canTalk(l, p, l.user);
  if (stop) return blocked(stop);
  if (counter || extensionCounter(l, p))
    return blocked("Use the existing counteroffer or edit the terms.");
  // Free-agent replies are recorded, but unlike extensions the form does not
  // restore their buttons on reopen. Do not replace a live price with advice.
  const last = offersTo(l, p.id)[0];
  if (!p.contract && l.talks[p.id]?.on === l.date && last?.date === l.date && last.want)
    return blocked("Review today's counter in Past offers before editing.");
  const { demand } = talksWith(l, p);
  const entry = entryDeal(p, l);

  const full = cap.count >= l.config.roster;
  const lowerBound = (n: number) =>
    Math.max(
      l.config.minimum,
      Math.min(n, Math.ceil((n * (trusted ? 0.98 : 0.95)) / 25000) * 25000),
    );
  const assign =
    !entry &&
    seekingNhl(p) &&
    twoWayEligible(l, p) &&
    (full || depth || lowerBound(demand.salary) > cap.space);
  const split =
    twoWayEligible(l, p) &&
    (entry || assign || depth || p.status === "minors" || !!p.contract?.minorSalary);
  const max = affiliateMaximum(p, demand.salary, l);
  const minorSalary = split
    ? entry
      ? max
      : clamp(p.contract?.minorSalary ?? affiliateSalary(demand.salary), affiliateMinimum, max)
    : undefined;
  // Reprice the public ask, never the agent's reservation price. A lower peer
  // median supports a modest opening discount only for well-covered positions.
  const target = Math.min(
    offerLimit(l, p),
    salaryFor(demand, 1, demand.years, undefined, entry, undefined, minorSalary),
  );
  const low = Math.max((minorSalary ?? 0) + 1, lowerBound(target));
  const constrained = !entry && !p.contract && !assign && target > cap.space && low <= cap.space;
  const ceiling = constrained ? low : target;
  const discount = low < ceiling && !entry && trusted && !need && median !== null && median <= low;
  const terms: Terms = {
    salary: discount ? low : ceiling,
    years: demand.years,
    twoWay: split,
    ...(split && { minorSalary, assign }),
  };
  // Validate both ends with the very same guard as Send, including direct
  // assignment, the reserve list and the college signing window.
  let warning: string | undefined;
  function projection(offer: Terms) {
    const { pay, assign, entry, extension } = validateOffer(l, p.id, offer);
    const deal = { ...pay, salary: offer.salary, years: offer.years };
    const projected: Player = extension
      ? { ...p, contract: { ...p.contract!, next: deal } }
      : {
          ...p,
          clubId: l.user,
          status: entry || assign ? "minors" : "club",
          contract: { ...deal, entry },
        };
    const after = {
      ...l,
      players: { ...l.players, [p.id]: projected },
      hearings: l.hearings.filter((h) => h.playerId !== p.id),
    };
    const post = payroll(after, l.user);
    if (extension) {
      const forecast = capForecast(l);
      const signed: Player[] = [];
      const space = (forecast ?? l.config.cap) - signedPayroll(after, l.user, 1, signed);
      // A full roster is optional. Keep this scenario separate from signed charges.
      const spots = l.config.roster - signed.length;
      const gap = spots * l.config.minimum - space;
      if (space < 0)
        warning = "Projected " + money(-space) + " over next season's cap on signed deals.";
      else if (spots > 0 && gap > 0)
        warning =
          "Full roster scenario next season \u00b7 " +
          spots +
          (spots === 1 ? " spot" : " spots") +
          " at " +
          money(l.config.minimum) +
          " each would leave you " +
          money(gap) +
          " short.";
      return `Keep ${p.status === "minors" ? "AHL" : "NHL"} assignment. ${count(post.contracts)} today. Next season · ${room(space)} (${forecast === null ? "flat cap assumption" : "forecast"}, signed deals only).`;
    }
    return `${entry || assign ? "AHL" : "NHL"} on signing · ${room(post.space)}, ${count(post.contracts)}.`;
  }
  let impact: string;
  try {
    impact = projection(terms);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    return blocked(e.message);
  }
  let range: [number, number] = [low, ceiling];
  if (low !== ceiling) {
    try {
      validateOffer(l, p.id, { ...terms, salary: terms.salary === low ? ceiling : low });
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      range = [terms.salary, terms.salary];
    }
  }
  const priority = wantText[wantsOf(l, p)[0].want];
  const rationale = warning
    ? "Review next season's cap before sending."
    : constrained
      ? "Open at the lower end to stay under the cap."
      : discount
        ? "Start at the lower end based on peer pay."
        : need
          ? "Prioritize the opening."
          : "Use the requested term.";
  return {
    coach,
    scout,
    evidence,
    impact,
    warning,
    terms,
    range,
    blocked: null,
    adviser: `Agent asks ${money(demand.salary)} × ${demand.years}. Priority · ${priority}. ${rationale} Acceptance uncertain.`,
  };
}

// The new limits are set after the playoffs. In July contracts have already
// rolled forward, so looking one year ahead again would drop a season of pay.
export function openingPlan(l: League) {
  if (l.level || !l.config.nhlRules || !["Draft", "Free agency", "Training camp"].includes(l.phase))
    return null;
  const before = l.phase === "Draft";
  const cap = payroll(l, l.user);
  const floor = l.config.floor;
  const projected = before ? signedPayroll(l, l.user, 1) : cap.used + cap.relief;
  if (projected >= floor) return null;
  const summary = { projected, floor, ceiling: l.config.cap, gap: floor - projected };
  if (before) {
    // Rank by disclosed salary at risk, never private potential. Respect
    // current negotiations and let staff validate any new opening terms.
    const ending = Object.values(l.players)
      .filter(
        (p) =>
          p.clubId === l.user &&
          p.status === "club" &&
          p.contract?.years === 1 &&
          !p.contract.next &&
          !canTalk(l, p, l.user),
      )
      .sort((a, b) => b.contract!.salary - a.contract!.salary || a.id.localeCompare(b.id));
    const link = ({ id, name }: Player) => ({ id, name });
    const counter = ending.find((p) => extensionCounter(l, p));
    if (counter) return { ...summary, player: link(counter), action: "Review counter" as const };
    for (const p of ending) {
      const advice = contractAdvice(l, p);
      if (advice.terms && !advice.warning)
        return { ...summary, player: link(p), action: "Review extension" as const };
    }
  }
  const crowded =
    before ||
    cap.count >= l.config.roster ||
    cap.contracts >= contractLimit ||
    !!reserveListBlock(l, cap);
  return {
    ...summary,
    player: null,
    crowded,
    action: crowded ? ("Review payroll" as const) : ("Compare free agents" as const),
  };
}
