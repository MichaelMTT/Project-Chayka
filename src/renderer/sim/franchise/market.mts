import {
  daysBetween,
  available,
  ageOf,
  clamp,
  clubName,
  clubOf,
  group,
  healthy,
  hit,
  logMove,
  money,
  onReserve,
  onWaivers,
  overall,
  pick,
  roll,
  roster,
  shortDate,
  addDays,
  tell,
} from "./core.mts";
import { extra } from "./abilities.mts";
import { awardsOf, form, service, titles, trait } from "./form.mts";
import { newStart } from "./morale.mts";
import {
  addCondition,
  badTerms,
  chance,
  laterPick,
  termChoices,
  termsText,
} from "./conditions.mts";
import { seasonDates, worth } from "./create.mts";
import { repairLines } from "./lines.mts";
import type { Deal, League, Pick, Player } from "./types.mts";

/** Every action takes a career and returns a changed copy, or throws the reason it is not allowed. */
const change = (l: League, edit: (next: League) => void) => {
  const next = structuredClone(l);
  edit(next);
  return next;
};

// Salary cap
/** The most a player in the minors takes off the cap */
export const buried = 1_150_000;
export function payroll(l: League, clubId: string) {
  const waived = new Set(l.waivers.map((w) => w.playerId)),
    away = addDays(l.date, 24),
    reserve = addDays(l.date, 7);
  let base = 0,
    stash = 0,
    retained = 0,
    relief = 0,
    count = 0;
  // Called for every club every day, so everything comes from one pass.
  for (const id in l.players) {
    const p = l.players[id];
    if (p.contract?.retained)
      for (const r of p.contract.retained) if (r.clubId === clubId) retained += r.amount;
    if (p.clubId !== clubId) continue;
    // Someone on waivers counts as sent down already, or the calendar could never move on.
    if (p.status === "club" && !waived.has(id)) {
      base += hit(p);
      if (!p.injury || p.injury.until < reserve) count++;
      // Long-term injuries give relief once the player is out for 24 more days.
      if (p.injury && p.injury.until > away) relief += hit(p);
    } else if (p.status === "club" || p.status === "minors") stash += Math.max(0, hit(p) - buried);
  }
  const dead = l.dead.reduce((n, d) => n + (d.clubId === clubId ? d.amount : 0), 0);
  const used = base + stash + dead + retained - relief;
  return {
    active: base,
    minors: stash,
    dead,
    retained,
    relief,
    used,
    space: l.config.cap - used,
    count,
    staff: l.staff.reduce((n, s) => n + (s.clubId === clubId ? s.salary : 0), 0),
  };
}
/** How many players a club needs at each position to dress a team */
export const dressed = { G: 2, D: 6, C: 4, W: 8 } as const;
/**
 * Players past the roster limit who can be sent down. A club with many short injuries may go over the
 * limit, because everyone who is left has to play.
 */
export function spare(l: League, clubId: string) {
  const over = payroll(l, clubId).count - l.config.roster;
  if (over <= 0) return 0;
  const fit = roster(l, clubId).filter((p) => available(l, p));
  const extra = (Object.keys(dressed) as (keyof typeof dressed)[]).reduce(
    (n, g) => n + Math.max(0, fit.filter((p) => group(p.position) === g).length - dressed[g]),
    0,
  );
  return Math.min(over, extra);
}
/** Salary a club still pays for players it traded away */
export const keptBy = (l: League, clubId: string) =>
  Object.values(l.players).flatMap((p) =>
    (p.contract?.retained ?? [])
      .filter((r) => r.clubId === clubId)
      .map((r) => ({ playerId: p.id, ...r })),
  );
export const retainLimit = { share: 0.5, contracts: 3, perPlayer: 2, cap: 0.15 };
const kept = (p: Player, share: number) => Math.round((hit(p) * share) / 1000) * 1000;
/** Committed salary for later seasons, for the cap outlook. */
export const committed = (l: League, clubId: string, ahead: number) =>
  Object.values(l.players)
    .filter(
      (p) => p.clubId === clubId && p.contract && p.contract.years > ahead && p.status === "club",
    )
    .reduce(
      (n, p) =>
        n +
        p.contract!.salary -
        (p.contract!.retained ?? [])
          .filter((r) => r.years > ahead)
          .reduce((m, r) => m + r.amount, 0),
      0,
    ) +
  keptBy(l, clubId)
    .filter((r) => r.years > ahead)
    .reduce((n, r) => n + r.amount, 0) +
  l.dead.filter((d) => d.clubId === clubId && d.years > ahead).reduce((n, d) => n + d.amount, 0);

export const restricted = (l: League, p: Player) => ageOf(l, p) < 27;

/** A drafted player who has never been under contract signs an entry-level deal. */
export const entryDeal = (p: Player) =>
  p.status === "rights" && !!p.drafted && !p.growth.length && !p.career.length;

// Contract talks
export type Ask = {
  salary: number;
  years: number;
  reason: string;
  /** What moves the price away from the rating alone, as shares of it */
  parts: { label: string; by: number }[];
};
/** Everything besides the rating that changes what a player asks a club for */
function priceParts(l: League, p: Player, clubId: string, own: boolean) {
  const parts: Ask["parts"] = [];
  const add = (label: string, by: number) =>
    void (Math.abs(by) >= 0.005 && parts.push({ label, by }));
  const age = ageOf(l, p),
    club = clubOf(l, clubId),
    mood = p.morale ?? 60;
  const gift = clamp(extra(p) * 0.075, -0.12, 0.2);
  add(gift > 0 ? "Special abilities" : "Few special abilities for the rating", gift);
  const shape = form(l, p);
  if (Math.abs(shape) > 0.4) add(shape > 0 ? "Strong season" : "Poor season", shape * 0.05);
  const won = awardsOf(l, p.id);
  if (won.length)
    add(
      won.length > 1 ? "Recent awards" : `Award: ${won[0].name}`,
      Math.min(0.15, won.length * 0.06),
    );
  // How much home and loyalty count differs between players.
  const heart = 0.5 + trait(p.id, 33);
  if (p.home === clubId) add("Hometown discount", -0.08 * heart);
  if (own) {
    const years = service(p);
    if (years >= 4 && mood >= 58) add("Loyal to the club", -Math.min(0.07, years * 0.012) * heart);
    if (mood < 48) add("Unhappy with the club", (48 - mood) * 0.008);
  } else add("New club", 0.05);
  if (age >= 31 && club.plan === "Contending" && !titles(l, p)) add("Chance to win a title", -0.07);
  if (age > 28 && club.plan === "Rebuilding") add("The club is rebuilding", 0.08);
  return parts;
}
export function asks(l: League, p: Player, clubId: string): Ask {
  const age = ageOf(l, p),
    own = p.clubId === clubId;
  const ovr = overall(p) + (age < 25 ? Math.min(3, (p.potential - overall(p)) * 0.35) : 0);
  const parts = entryDeal(p) ? [] : priceParts(l, p, clubId, own);
  let salary = worth(ovr, l.config) * (1 + parts.reduce((n, x) => n + x.by, 0));
  // Unsigned players lower their price week by week after the market opens.
  if (p.status === "free") {
    const opened = seasonDates(l.phase === "Free agency" ? l.season : l.season - 1).market;
    const weeks = Math.max(0, daysBetween(opened, l.date) / 7);
    const late = clamp(1.03 - weeks * 0.045, 0.4, 1);
    salary *= late;
    if (late < 1) parts.push({ label: "Still unsigned", by: late - 1 });
  }
  if (entryDeal(p))
    return {
      salary: Math.max(l.config.minimum, Math.round((l.config.cap * 0.0095) / 25000) * 25000),
      years: 3,
      reason: "Entry-level contract",
      parts,
    };
  // Good players want long deals, but few run past the age of 37.
  const wish = ovr >= 87 ? 8 : ovr >= 84 ? 7 : ovr >= 80 ? 5 : ovr >= 76 ? 3 : 2;
  const years = clamp(Math.min(wish, age < 24 ? 3 : 8, 38 - age), 1, 8);
  // The cap rises during a long deal, and agents count on part of that.
  salary *= 1 + ((l.config.capGrowth ?? 0) / 100) * (years - 1) * 0.3;
  return {
    salary: Math.max(l.config.minimum, Math.round(salary / 25000) * 25000),
    years,
    reason: own
      ? restricted(l, p)
        ? "Restricted free agent when this deal ends"
        : "Can leave when this deal ends"
      : "Free agent",
    parts,
  };
}
/** Picks promised in a pending offer sheet or a conditional trade. They cannot be traded again. */
export const lockedPicks = (l: League) =>
  new Set([
    ...l.sheets.flatMap((s) => s.picks),
    ...l.conditions.flatMap((c) => (c.otherwise ? [c.pick, c.otherwise] : [c.pick])),
  ]);
export type Reply = { answer: "accept" | "counter" | "reject"; text: string; ask: Ask };
/** Shown before sending, so the user knows how an offer compares with what the player wants. */
export function interest(
  l: League,
  p: Player,
  clubId: string,
  offer: { salary: number; years: number; noTrade?: boolean },
) {
  const ask = asks(l, p, clubId);
  const pay = offer.salary / ask.salary;
  const term = Math.abs(offer.years - ask.years) * (entryDeal(p) ? 0.1 : 0.022);
  return { ask, score: pay - term + (offer.noTrade ? 0.03 : 0) };
}
export function canTalk(l: League, p: Player, clubId: string): string | null {
  if (p.status === "retired" || p.status === "pool") return "This player cannot sign.";
  if (p.clubId && p.clubId !== clubId)
    return p.status === "rights"
      ? "Another club holds this player's rights."
      : "This player is under contract with another club.";
  if (l.sheets.some((s) => s.playerId === p.id)) return "The player has signed an offer sheet.";
  if (l.hearings.some((h) => h.playerId === p.id && h.award))
    return "The arbitrator has decided this contract.";
  if (p.clubId === clubId && p.contract && p.request)
    return "The player has asked for a trade and will not talk about a new contract.";
  if (p.clubId === clubId && p.contract && p.contract.years > 1)
    return "Extensions open in the last season of a contract.";
  if ((l.talks[p.id]?.until ?? "") > l.date)
    return `Talks are off until ${shortDate(l.talks[p.id].until)}.`;
  return null;
}
export function offerContract(
  l: League,
  playerId: string,
  offer: { salary: number; years: number; noTrade: boolean },
): { league: League; reply: Reply } {
  const clubId = l.user,
    p = l.players[playerId];
  const stop = canTalk(l, p, clubId);
  if (stop) throw Error(stop);
  if (!Number.isInteger(offer.years) || offer.years < 1 || offer.years > 8)
    throw Error("A contract runs from 1 to 8 years.");
  if (!Number.isFinite(offer.salary) || offer.salary < l.config.minimum)
    throw Error(`The minimum salary is ${money(l.config.minimum)}.`);
  if (offer.salary > l.config.cap * 0.2)
    throw Error("One player cannot take more than 20% of the cap.");
  const extension = p.clubId === clubId && !!p.contract;
  const cap = payroll(l, clubId);
  if (!extension && !entryDeal(p)) {
    if (offer.salary > cap.space)
      throw Error(`That is ${money(offer.salary - cap.space)} over your cap space.`);
    if (cap.count >= l.config.roster)
      throw Error("Your roster is full. Send someone down or make a trade first.");
  }
  const { ask, score } = interest(l, p, clubId, offer);
  if (score >= 0.97) {
    const league = change(l, (n) => sign(n, n.players[playerId], clubId, offer, extension));
    return { league, reply: { answer: "accept", ask, text: `${p.name} accepts.` } };
  }
  const league = change(l, (n) => {
    const t = (n.talks[playerId] ??= { rounds: 0, until: "" });
    t.rounds++;
    if (score < 0.72 || t.rounds >= 4) {
      t.until = addDays(n.date, score < 0.72 ? 14 : 7);
      t.rounds = 0;
    }
  });
  const ended = (league.talks[playerId].until ?? "") > l.date;
  return {
    league,
    reply: ended
      ? {
          answer: "reject",
          ask,
          text:
            score < 0.72
              ? `${p.name}'s agent ends talks. The offer was too far from ${money(ask.salary)} for ${ask.years} years.`
              : `${p.name}'s agent wants a break from talks.`,
        }
      : {
          answer: "counter",
          ask,
          text: `${p.name} asks for ${money(ask.salary)} a year over ${ask.years} year${ask.years > 1 ? "s" : ""}.`,
        },
  };
}
export function sign(
  l: League,
  p: Player,
  clubId: string,
  offer: { salary: number; years: number; noTrade?: boolean },
  extension = false,
) {
  const entry = entryDeal(p),
    retained = extension ? p.contract?.retained : undefined;
  p.contract = {
    salary: offer.salary,
    years: offer.years + Number(extension),
    noTrade: !!offer.noTrade,
    entry,
    ...(retained && { retained }),
  };
  if (!extension) {
    p.clubId = clubId;
    p.status = entry ? "minors" : "club";
    freshNumber(l, p);
    newStart(p);
  }
  delete l.talks[p.id];
  l.hearings = l.hearings.filter((h) => h.playerId !== p.id);
  l.sheets = l.sheets.filter((s) => s.playerId !== p.id);
  const text = `${p.name}, ${offer.years} year${offer.years > 1 ? "s" : ""} at ${money(offer.salary)}`;
  logMove(l, extension ? "Extension" : "Signing", text, clubId);
  if (clubId === l.user)
    tell(l, "Contract", `${p.name} ${extension ? "extends" : "signs"}`, text + ".", p.id);
}
function freshNumber(l: League, p: Player) {
  const used = new Set(
    Object.values(l.players)
      .filter((q) => q !== p && q.clubId === p.clubId)
      .map((q) => q.number),
  );
  // An organisation with more players than numbers shares one.
  for (let i = 0; i < 97 && used.has(p.number); i++) p.number = 2 + (p.number % 97);
}
export const buyoutCost = (p: Player) => ({
  amount: Math.round((hit(p) * 2) / 3 / 2 / 25000) * 25000,
  years: p.contract!.years * 2,
});
/** Buys a player out. Clubs that kept part of the salary share the cost in the same way. */
export function buyOut(l: League, p: Player) {
  l.dead.push({ clubId: p.clubId!, playerId: p.id, ...buyoutCost(p) });
  for (const r of p.contract!.retained ?? [])
    l.dead.push({
      clubId: r.clubId,
      playerId: p.id,
      amount: Math.round(r.amount / 3 / 1000) * 1000,
      years: r.years * 2,
    });
  release(p);
}
export function buyout(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.clubId !== l.user || !p.contract)
    throw Error("That player is not under contract with you.");
  return change(l, (n) => {
    const q = n.players[playerId],
      cost = buyoutCost(q);
    logMove(
      n,
      "Buyout",
      `${q.name}, ${money(cost.amount)} a season for ${cost.years} seasons`,
      n.user,
    );
    buyOut(n, q);
  });
}
export function release(p: Player) {
  Object.assign(p, { clubId: null, status: "free", contract: null });
}

// Waivers and the affiliate
export function needsWaivers(l: League, p: Player) {
  const games = p.career.reduce((n, s) => n + s.gp, 0) + (l.stats[p.id]?.gp ?? 0);
  return !p.contract?.entry && (ageOf(l, p) >= 23 || games >= 160);
}
export function sendDown(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.clubId !== l.user || p.status !== "club") throw Error("That player is not on your roster.");
  if (!healthy(l, p)) throw Error("An injured player stays on the roster.");
  if (l.waivers.some((w) => w.playerId === playerId)) throw Error("Already on waivers.");
  return change(l, (n) => toMinors(n, n.players[playerId]));
}
export function toMinors(l: League, p: Player) {
  if (needsWaivers(l, p)) {
    l.waivers.push({ playerId: p.id, clubId: p.clubId!, date: l.date, claims: [] });
    logMove(l, "Waivers", `${p.name} placed on waivers`, p.clubId!);
  } else {
    p.status = "minors";
    logMove(l, "Assignment", `${p.name} sent to the affiliate`, p.clubId!);
  }
}
export function callUp(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.clubId !== l.user || p.status !== "minors")
    throw Error("That player is not with your affiliate.");
  const cap = payroll(l, l.user);
  if (cap.count >= l.config.roster) throw Error("Your roster is full.");
  if (hit(p) > cap.space + Math.max(0, hit(p) - buried))
    throw Error("There is not enough cap space.");
  return change(l, (n) => {
    n.players[playerId].status = "club";
    logMove(n, "Recall", `${p.name} recalled`, n.user);
  });
}
export function claim(l: League, playerId: string) {
  const w = l.waivers.find((x) => x.playerId === playerId);
  if (!w || w.clubId === l.user) throw Error("That player cannot be claimed.");
  const cap = payroll(l, l.user);
  if (hit(l.players[playerId]) > cap.space) throw Error("There is not enough cap space.");
  if (cap.count >= l.config.roster) throw Error("Your roster is full.");
  return change(l, (n) => {
    const x = n.waivers.find((y) => y.playerId === playerId)!;
    x.claims = x.claims.includes(n.user)
      ? x.claims.filter((c) => c !== n.user)
      : [...x.claims, n.user];
  });
}
/** Runs once a day. The claiming club with the worst record gets the player. */
export function settleWaivers(l: League, worstFirst: string[]) {
  for (const w of l.waivers.filter((x) => x.date < l.date)) {
    const p = l.players[w.playerId];
    if (p.clubId !== w.clubId || !p.contract) continue;
    const kind = group(p.position);
    for (const id of worstFirst) {
      if (id === w.clubId || id === l.user || w.claims.includes(id)) continue;
      const same = roster(l, id).filter((q) => group(q.position) === kind);
      const weakest = Math.min(...same.map(overall));
      const cap = payroll(l, id);
      if (
        overall(p) > weakest + 2 &&
        hit(p) < cap.space &&
        cap.count < l.config.roster &&
        hit(p) < worth(overall(p), l.config) * 1.2
      )
        w.claims.push(id);
    }
    const winner = worstFirst.find(
      (id) =>
        w.claims.includes(id) &&
        payroll(l, id).count < l.config.roster &&
        payroll(l, id).space >= hit(p),
    );
    if (winner) {
      p.clubId = winner;
      p.status = "club";
      freshNumber(l, p);
      logMove(
        l,
        "Waiver claim",
        `${p.name} claimed by ${clubName(clubOf(l, winner))}`,
        w.clubId,
        winner,
      );
      if ([w.clubId, winner].includes(l.user))
        tell(
          l,
          "Club",
          winner === l.user ? `${p.name} claimed` : `${p.name} lost on waivers`,
          `${clubName(clubOf(l, winner))} claimed ${p.name}.`,
          p.id,
        );
    } else {
      p.status = "minors";
      logMove(l, "Assignment", `${p.name} cleared waivers`, w.clubId);
      if (w.clubId === l.user)
        tell(l, "Club", `${p.name} cleared waivers`, "Assigned to the affiliate.", p.id);
    }
  }
  l.waivers = l.waivers.filter((x) => x.date >= l.date);
}

// Trades
export function playerValue(l: League, p: Player, forClub: string, cost = hit(p)) {
  const age = ageOf(l, p),
    ovr = overall(p) + extra(p) * 0.5;
  const plan = clubOf(l, forClub).plan;
  const future =
    age < 26
      ? (p.potential - ovr) * (plan === "Rebuilding" ? 0.55 : plan === "Contending" ? 0.25 : 0.4)
      : 0;
  const decline = Math.max(0, age - 30) * (plan === "Rebuilding" ? 1.1 : 0.6);
  let value = Math.exp((ovr + future - decline - 60) / 8.5) * (p.position === "G" ? 0.8 : 1);
  if (p.contract) {
    const surplus = (worth(ovr, l.config) - cost) / l.config.cap;
    value += surplus * 120 * Math.min(4, p.contract.years) ** 0.5;
    if (p.contract.years === 1 && !restricted(l, p) && plan !== "Contending") value *= 0.7;
  }
  if (!healthy(l, p)) value *= 0.75;
  // Everyone knows the club has to move a player who asked to leave.
  if (p.request) value *= 0.85;
  return Math.max(0, value);
}
export function pickValue(l: League, k: Pick, forClub: string) {
  const table = standing(l);
  const place = table.findIndex((id) => id === k.original);
  const early = k.year === l.season + 1 ? 1.35 - (0.7 * place) / Math.max(1, table.length - 1) : 1;
  const wait = 0.9 ** Math.max(0, k.year - l.season - 1);
  const plan = clubOf(l, forClub).plan;
  return (
    ([0, 11, 4.4, 2.4, 1.5, 1, 0.7, 0.5][k.round] ?? 0.5) *
    early *
    wait *
    (plan === "Rebuilding" ? 1.2 : plan === "Contending" ? 0.85 : 1)
  );
}
/** Worst record first */
export function standing(l: League) {
  const pts = new Map(l.clubs.map((c) => [c.id, 0]));
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    const [h, a] = g.result.score;
    const win = h > a ? g.home : g.away,
      lose = h > a ? g.away : g.home;
    pts.set(win, pts.get(win)! + 2);
    if (g.result.finish !== "REG") pts.set(lose, pts.get(lose)! + 1);
  }
  return [...pts].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}
export type Verdict = {
  ok: boolean;
  problems: string[];
  give: number;
  get: number;
  need: number;
  text: string;
};
/** clubs[0] proposes, clubs[1] answers. */
export function judge(l: League, d: Deal): Verdict {
  const problems: string[] = [];
  const [a, b] = d.clubs;
  if (
    l.config.tradeDeadline &&
    l.phase === "Regular season" &&
    l.date > seasonDates(l.season).deadline
  )
    problems.push("The trade deadline has passed.");
  if (l.phase === "Playoffs") problems.push("Trades are closed during the playoffs.");
  if (a === b) problems.push("Choose another club.");
  if (!d.players.flat().length && !d.picks.flat().length)
    problems.push("Add something to the trade.");
  const share = (id: string) => d.retain?.[id] ?? 0;
  /** What the new club would pay, and what the old one keeps */
  const cost = (id: string) => hit(l.players[id]) - kept(l.players[id], share(id));
  const locked = lockedPicks(l);
  [0, 1].forEach((i) => {
    const owner = d.clubs[i];
    for (const id of d.players[i]) {
      const p = l.players[id];
      if (p.clubId !== owner || !["club", "minors", "rights"].includes(p.status))
        problems.push(`${p.name} is no longer with ${clubOf(l, owner).short}.`);
      if (p.contract?.noTrade && !p.request) problems.push(`${p.name} has a no-trade clause.`);
      if (l.waivers.some((w) => w.playerId === id)) problems.push(`${p.name} is on waivers.`);
      if (l.sheets.some((s) => s.playerId === id) || l.hearings.some((h) => h.playerId === id))
        problems.push(`${p.name}'s next contract is being decided.`);
      const before = p.contract?.retained ?? [];
      if (before.some((r) => r.clubId === d.clubs[1 - i]))
        problems.push(
          `${clubOf(l, d.clubs[1 - i]).short} still pay part of ${p.name}'s salary and cannot take them back.`,
        );
      if (share(id) < 0 || share(id) > retainLimit.share || (share(id) && !p.contract))
        problems.push(`At most half of ${p.name}'s salary can be kept.`);
      if (share(id) && before.length >= retainLimit.perPlayer)
        problems.push(`Two clubs already pay part of ${p.name}'s salary.`);
    }
    const keeping = d.players[i].filter(share).map((id) => kept(l.players[id], share(id)));
    const already = keptBy(l, owner);
    if (keeping.length && already.length + keeping.length > retainLimit.contracts)
      problems.push(
        `${clubOf(l, owner).short} can keep salary on ${retainLimit.contracts} players at most.`,
      );
    const keptPay = keeping.reduce((n, v) => n + v, 0);
    if (
      keptPay &&
      already.reduce((n, r) => n + r.amount, 0) + keptPay > l.config.cap * retainLimit.cap
    )
      problems.push(
        `${clubOf(l, owner).short} can keep at most ${money(l.config.cap * retainLimit.cap)} of salary.`,
      );
    for (const id of d.picks[i]) {
      if (l.picks.find((k) => k.id === id)?.owner !== owner)
        problems.push("A pick has already moved.");
      if (locked.has(id)) problems.push("A pick is promised in another deal.");
      const k = l.picks.find((x) => x.id === id),
        t = d.terms?.[id];
      const bad = k && t && badTerms(l, k, t, owner, new Set([...locked, ...d.picks.flat()]));
      if (bad) problems.push(bad);
    }
    const cap = payroll(l, owner);
    const moving = (ids: string[]) =>
      ids.map((id) => l.players[id]).filter((p) => p.status === "club");
    const out = moving(d.players[i]),
      into = moving(d.players[1 - i]);
    const paysOut = out.reduce((n, p) => n + hit(p), 0) - keptPay,
      paysIn = into.reduce((n, p) => n + cost(p.id), 0);
    const count = cap.count - out.length + into.length;
    if (count > l.config.roster)
      problems.push(
        `${clubOf(l, owner).short} would have ${count} players. The limit is ${l.config.roster}.`,
      );
    if (paysIn > paysOut && cap.used - paysOut + paysIn > l.config.cap)
      problems.push(
        `${clubOf(l, owner).short} would be ${money(cap.used - paysOut + paysIn - l.config.cap)} over the cap.`,
      );
    const left = roster(l, owner)
      .filter((p) => !d.players[i].includes(p.id))
      .concat(into);
    const goalies = (list: Player[]) => list.filter((p) => p.position === "G").length;
    if (goalies(left) < 2 && goalies(out) > goalies(into))
      problems.push(`${clubOf(l, owner).short} would have fewer than two goalies.`);
  });
  const value = (i: number, forClub: string) => {
    // Several small pieces do not add up to one star.
    const list = [
      ...d.players[i].map((id) =>
        playerValue(l, l.players[id], forClub, forClub === d.clubs[i] ? undefined : cost(id)),
      ),
      ...d.picks[i].map((id) => {
        const k = l.picks.find((x) => x.id === id)!,
          t = d.terms?.[id],
          full = pickValue(l, k, forClub);
        if (!t) return full;
        const later = t.kind === "lottery" ? laterPick(l, k) : undefined,
          odds = chance(l, t, k);
        // A protected pick is worth less even when it moves, because the best places are cut off.
        return later ? odds * full * 0.85 + (1 - odds) * pickValue(l, later, forClub) : odds * full;
      }),
    ].sort((x, y) => y - x);
    return list.reduce((n, v, k) => n + v * 0.82 ** k, 0);
  };
  // Keeping salary costs the answering club cap space, so it wants something for it.
  const burden = d.players[1].reduce(
    (n, id) =>
      n +
      (kept(l.players[id], share(id)) / l.config.cap) *
        130 *
        Math.min(4, l.players[id].contract?.years ?? 0) ** 0.5,
    0,
  );
  const give = value(1, b) + burden,
    get = value(0, b),
    need = give * 1.04 + 0.3;
  const gap = need - get;
  const text = problems.length
    ? problems[0]
    : gap <= 0
      ? `${clubName(clubOf(l, b))} would accept.`
      : gap < need * 0.12
        ? `Close. ${clubName(clubOf(l, b))} want a little more.`
        : gap < need * 0.4
          ? `${clubName(clubOf(l, b))} want clearly more for this.`
          : `${clubName(clubOf(l, b))} are not interested at this price.`;
  return { ok: !problems.length && gap <= 0, problems, give, get, need, text };
}
/** The smallest single addition that would make the other club say yes. */
export function counter(
  l: League,
  d: Deal,
): { kind: "player" | "pick" | "retain"; id: string; label: string; share?: number } | null {
  const [a, b] = d.clubs;
  // Paying part of the salary costs no asset, so it comes first.
  for (const share of [0.25, 0.5])
    for (const id of d.players[0]) {
      if ((d.retain?.[id] ?? 0) >= share) continue;
      if (judge(l, { ...d, retain: { ...d.retain, [id]: share } }).ok)
        return {
          kind: "retain",
          id,
          share,
          label: `${share * 100}% of ${l.players[id].name}'s salary`,
        };
    }
  const options: { kind: "player" | "pick"; id: string; label: string; v: number }[] = [
    ...l.picks
      .filter((k) => k.owner === a && !d.picks[0].includes(k.id) && !lockedPicks(l).has(k.id))
      .map((k) => ({
        kind: "pick" as const,
        id: k.id,
        label: pickLabel(l, k),
        v: pickValue(l, k, b),
      })),
    ...Object.values(l.players)
      .filter(
        (p) =>
          p.clubId === a &&
          ["club", "minors", "rights"].includes(p.status) &&
          !p.contract?.noTrade &&
          !d.players[0].includes(p.id),
      )
      .map((p) => ({ kind: "player" as const, id: p.id, label: p.name, v: playerValue(l, p, b) })),
  ].sort((x, y) => x.v - y.v);
  for (const o of options) {
    const next = structuredClone(d);
    (o.kind === "player" ? next.players : next.picks)[0].push(o.id);
    if (judge(l, next).ok) return o;
  }
  return null;
}
export const pickLabel = (l: League, k: Pick) =>
  `${k.year} round ${k.round}${k.original === k.owner ? "" : ` (${clubOf(l, k.original).short})`}`;
export function trade(l: League, d: Deal, byUser = true) {
  const verdict = judge(l, d);
  // An offer from another club was already acceptable to them.
  if (byUser ? !verdict.ok : verdict.problems.length) throw Error(verdict.text);
  return change(l, (n) => swap(n, d));
}
export function swap(l: League, d: Deal) {
  const text = [0, 1].map(
    (i) =>
      [
        ...d.players[i].map(
          (id) =>
            l.players[id].name +
            (d.retain?.[id] ? ` (${Math.round(d.retain[id] * 100)}% of salary kept)` : ""),
        ),
        ...d.picks[i].map(
          (id) =>
            pickLabel(
              l,
              l.picks.find((k) => k.id === id)!,
            ) + (d.terms?.[id] ? ` (${termsText(l, d.terms[id])})` : ""),
        ),
      ].join(", ") || "future considerations",
  );
  [0, 1].forEach((i) => {
    for (const id of d.players[i]) {
      const p = l.players[id],
        amount = p.contract ? kept(p, d.retain?.[id] ?? 0) : 0;
      if (amount)
        p.contract!.retained = [
          ...(p.contract!.retained ?? []),
          { clubId: d.clubs[i], amount, years: p.contract!.years },
        ];
      p.clubId = d.clubs[1 - i];
      newStart(p);
      delete l.talks[id];
    }
    for (const id of d.picks[i]) {
      const k = l.picks.find((x) => x.id === id)!,
        t = d.terms?.[id];
      if (t) addCondition(l, k, t, d.clubs[i], d.clubs[1 - i]);
      else k.owner = d.clubs[1 - i];
    }
  });
  d.players.flat().forEach((id) => freshNumber(l, l.players[id]));
  const names = d.clubs.map((id) => clubOf(l, id).short);
  const line = `${names[0]} send ${text[0]} to ${names[1]} for ${text[1]}`;
  logMove(l, "Trade", line, ...d.clubs);
  if (d.clubs.includes(l.user)) tell(l, "Trade", "Trade completed", line + ".");
  for (const id of d.clubs) {
    const club = clubOf(l, id);
    club.lines = repairLines(l, club).lines;
  }
  const moved = new Set(d.players.flat());
  l.offers = l.offers.filter((o) => o.id !== d.id && !o.players.flat().some((id) => moved.has(id)));
}
/** Now and then another club asks about someone on the user's roster. */
export function incomingOffer(l: League) {
  const them = pick(
    l,
    l.clubs.filter((c) => c.id !== l.user),
  );
  const wants = pick(
    l,
    roster(l, l.user).filter((p) => !p.contract?.noTrade),
  );
  if (!wants) return;
  const value = playerValue(l, wants, l.user);
  const options = [
    ...roster(l, them.id)
      .filter((p) => !p.contract?.noTrade && Math.abs(hit(p) - hit(wants)) < l.config.cap * 0.05)
      .map((p) => ({ k: "p", id: p.id, v: playerValue(l, p, l.user) })),
  ].filter((o) => o.v > value * 0.6 && o.v < value * 1.15);
  if (!options.length) return;
  const main = pick(l, options);
  const picks =
    main.v < value
      ? l.picks
          .filter((k) => k.owner === them.id && k.round <= 4 && !lockedPicks(l).has(k.id))
          .sort(
            (a, b) =>
              Math.abs(pickValue(l, a, l.user) - (value - main.v)) -
              Math.abs(pickValue(l, b, l.user) - (value - main.v)),
          )
          .slice(0, 1)
          .map((k) => k.id)
      : [];
  const deal: Deal = {
    id: "d" + ++l.serial,
    date: l.date,
    clubs: [them.id, l.user],
    players: [[main.id], [wants.id]],
    picks: [picks, []],
  };
  // A club short of room to make it fit keeps part of the salary.
  for (const share of [0.25, 0.5])
    if (judge(l, deal).problems.some((p) => p.includes("over the cap")))
      deal.retain = { [main.id]: share };
  // Clubs like to tie a high pick to how the player works out for them.
  for (const id of picks) {
    const k = l.picks.find((x) => x.id === id)!;
    const t = termChoices(l, k, them.id, l.user, [wants.id]);
    if (k.round <= 2 && t.length && roll(l) < 0.4) deal.terms = { [id]: pick(l, t) };
  }
  if (judge(l, deal).problems.length) return;
  l.offers.unshift(deal);
  l.offers.length = Math.min(l.offers.length, 8);
  tell(
    l,
    "Trade",
    `${clubName(them)} make an offer`,
    `They want ${wants.name}. The offer stays open for a week.`,
    wants.id,
  );
}

// Free agents signed by other clubs
export function clubsShop(l: League, tries: number, only?: string) {
  const free = Object.values(l.players)
    .filter((p) => p.status === "free" && ageOf(l, p) >= 20)
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, 160);
  for (let i = 0; i < tries; i++) {
    const club = only ? clubOf(l, only) : pick(l, l.clubs);
    if (club.id === l.user) continue;
    const cap = payroll(l, club.id),
      own = roster(l, club.id);
    const below = cap.used < l.config.floor;
    const spots = l.config.roster - cap.count;
    const depth = Object.fromEntries(
      (["G", "D", "C", "W"] as const).map((g) => [
        g,
        own.filter((p) => group(p.position) === g).sort((a, b) => overall(b) - overall(a)),
      ]),
    );
    let best: Player | undefined,
      top = 0;
    for (const p of free) {
      if (p.status !== "free") continue;
      const g = group(p.position),
        same = depth[g],
        age = ageOf(l, p);
      // What the club gains over the last player who dresses at this position
      let gain = overall(p) - (same[dressed[g] - 1] ? overall(same[dressed[g] - 1]) : 58);
      if (same.length > dressed[g] + 2 && gain < 4) continue;
      if (club.plan === "Rebuilding" && age > 30) gain -= 4;
      // Players and their home club look for each other, some more than others.
      if (gain > 0 && p.home) gain += p.home === club.id ? 5 : -2 * trait(p.id, 33);
      if (gain <= top || (spots <= 0 && gain < 2)) continue;
      const keep = Math.max(0, spots - 1) * l.config.minimum * 1.5;
      if (asks(l, p, club.id).salary > cap.space - keep) continue;
      best = p;
      top = gain;
    }
    if (!best) continue;
    const ask = asks(l, best, club.id);
    const years = clamp(ask.years - Number(roll(l) < 0.35), 1, 8);
    if (spots <= 0) {
      const last = depth[group(best.position)].at(-1);
      if (!last || last.injury || last.contract!.years > 2) continue;
      last.status = "minors";
    }
    sign(l, best, club.id, {
      // A club that has to reach the salary floor pays more.
      salary: below ? Math.round((ask.salary * 1.15) / 25000) * 25000 : ask.salary,
      years,
      noTrade: overall(best) >= 81 && ageOf(l, best) >= 27 && years >= 3 && roll(l) < 0.45,
    });
  }
}
