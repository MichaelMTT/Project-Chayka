import { storeLocks } from "./lineLocks.mts";
import { recentlyTraded } from "./friends.mts";
import {
  addDays,
  daysBetween,
  ageOf,
  available,
  clamp,
  clubName,
  group,
  hit,
  logPlayers,
  overall,
  pick,
  roll,
  roster,
  tell,
  yearsLeft,
  quality,
  promise,
} from "./core.mts";
import { cannotMoveDown, clauseStops, usualClause } from "./clauses.mts";
import { seasonDates, worth } from "./create.mts";
import {
  asks,
  surplus,
  availableForTrade,
  isStar,
  buyOut,
  committed,
  contractLimit,
  assignmentSavings,
  canTalk,
  entryDeal,
  needsWaivers,
  recallCost,
  clubsShop,
  dressed,
  swap,
  judge,
  closingMarket,
  lockedPicks,
  payroll,
  toMinors,
  fullBook,
  reserveListBlock,
  pickPrices,
  playerValue,
  project,
  release,
  restricted,
  retainLimit,
  sign,
  standing,
} from "./market.mts";
import { isShopped } from "./rumors.mts";
import { gained, ratingOnly, rosterStrength, strength } from "./lift.mts";
import type { Club, Deal, League, Player } from "./types.mts";
import { rated, prospect } from "./scale.mts";

/** The decisions of clubs run by the computer, and the players who end their careers. */

const others = (l: League) => l.clubs.filter((c) => c.id !== l.user);

/** Chance that a player whose contract is over stops playing. Good players carry on for longer. */
export function quits(l: League, p: Player) {
  const age = ageOf(l, p);
  if (age < 33) return 0;
  return clamp((age - 33) * 0.11 - (quality(p) - rated.useful) * 0.028, age > 41 ? 0.6 : 0, 0.95);
}
/** Runs when contracts end, before the market opens, so nobody counts on a player who is done. */
export function retirements(l: League) {
  const gone: Player[] = [];
  const linked = draftReceiptPlayers(l);
  for (const p of Object.values(l.players)) {
    if (p.status === "retired" || p.status === "pool" || p.contract || p.ahlDeal) continue;
    if (roll(l) >= quits(l, p)) continue;
    if (p.clubId === l.user || quality(p) >= rated.good) gone.push(p);
    retire(l, p, linked);
  }
  if (gone.length)
    tell(
      l,
      "League",
      "Retirements",
      gone
        .sort((a, b) => seasons(b) - seasons(a))
        .slice(0, 12)
        .map((p) => `${p.name} (${ageOf(l, p)})`)
        .join(", ") + ".",
    );
}
const seasons = (p: Player) => p.career.filter((s) => !s.playoffs).length;
/** Scan once per retirement pass. A traded pick can point to a player
 * who never dressed in the NHL. Text and names cannot establish identity. */
export function draftReceiptPlayers(l: League) {
  const ids = new Set<string>();
  for (const rows of [l.moves, l.earlierMoves ?? []])
    for (const m of rows) if (m.asset?.kind === "Draft") ids.add(m.asset.playerId);
  return ids;
}

export function retire(l: League, p: Player, linked = draftReceiptPlayers(l)) {
  for (const bench of [...l.clubs, ...Object.values(l.affiliate.benches)])
    if (bench.lineLocks?.some((x) => x.playerId === p.id))
      storeLocks(
        bench,
        bench.lineLocks.filter((x) => x.playerId !== p.id),
      );
  if (p.career.length || p.minors?.some((s) => s.gp > 0) || l.stats[p.id] || linked.has(p.id))
    Object.assign(p, { status: "retired", clubId: null, contract: null });
  else delete l.players[p.id];
}

/** Clubs deal with their expiring contracts best player first, so stars are not lost to depth. */
export function keepOwn(l: League) {
  for (const club of others(l)) {
    const own = Object.values(l.players).filter((p) => p.clubId === club.id);
    const next = own.filter(
      (p) => p.contract && (p.contract.years > 1 || p.contract.next) && p.status === "club",
    );
    let pay = committed(l, club.id, 1),
      count = next.length;
    // What the lineup would miss without each of them. A starting goalie comes before a winger.
    const now = own.filter((p) => p.status === "club");
    const missed = new Map(
      now.map((p) => [
        p.id,
        gained(
          now.filter((q) => group(q.position) === group(p.position)),
          p,
        ),
      ]),
    );
    const rank = (p: Player) => (ratingOnly.has(club.id) ? 0 : (missed.get(p.id) ?? 0));
    for (const p of own.sort((a, b) => rank(b) - rank(a) || quality(b) - quality(a))) {
      if (p.status === "rights") {
        const ready = ageOf(l, p) >= 19 || promise(p) >= prospect.early;
        if (ready && promise(p) >= prospect.sign && !fullBook(l, club.id))
          sign(l, p, club.id, asks(l, p, club.id));
        continue;
      }
      if (p.contract?.years !== 1 || p.contract.next) continue;
      const age = ageOf(l, p),
        ovr = quality(p);
      if (p.status === "minors") {
        if (age <= late.until && promise(p) >= prospect.keep)
          sign(l, p, club.id, asks(l, p, club.id), true);
        continue;
      }
      // The best players mostly stay. Depth is replaced more often, and older players still more.
      let keep = restricted(l, p) ? 0.9 : clamp(0.42 + (ovr - rated.regular) * 0.04, 0.2, 0.82);
      if (age > 33) keep -= 0.2;
      // Unhappy players walk, and those at home mostly stay.
      keep += ((p.morale ?? 60) - 60) * 0.006 + (p.home === club.id ? 0.12 : 0);
      if (p.request) continue;
      if (club.plan === "Rebuilding" && age > 28) keep -= 0.25;
      const ask = asks(l, p, club.id);
      // Leave room for arbitration, offer sheets and testing unrestricted free agency.
      if (l.config.nhlRules) {
        if (restricted(l, p)) keep = Math.min(keep, 0.8);
        else if (isStar(p) && club.plan !== "Rebuilding") keep = clamp(keep, 0.75, 0.86);
      }
      const rest = Math.max(0, l.config.roster - 3 - count) * l.config.minimum * 1.5;
      if (roll(l) >= keep || pay + ask.salary + rest > l.config.cap * 0.97) continue;
      sign(
        l,
        p,
        club.id,
        {
          ...ask,
          ...(wantsClause(l, p, ask.years) && { clause: usualClause(p) }),
        },
        true,
      );
      pay += ask.salary;
      count++;
    }
  }
}
/** Players drafted late need longer. Clubs wait for them, and look for the ones others gave up on. */
export const late = {
  /** Last age at which a club keeps or signs a player for what he may become */
  until: 25,
  /** Contracts from which a club has no place for one more, of the 50 it may have */
  full: 46,
  /** Points of quality a young player may be behind a veteran and still win the place at camp */
  start: 1,
} as const;
/** Clubs sign young free agents who can still become regulars, for their affiliates. */
export function giveChances(l: League) {
  const count = new Map(others(l).map((c) => [c.id, 0]));
  for (const p of Object.values(l.players))
    if (p.contract && count.has(p.clubId!)) count.set(p.clubId!, count.get(p.clubId!)! + 1);
  const list = Object.values(l.players)
    .filter((p) => p.status === "free" && ageOf(l, p) <= late.until && promise(p) >= rated.regular)
    .sort((a, b) => promise(b) - promise(a));
  for (const p of list) {
    // Of the clubs that can pay, the one with the most places left has the most to offer.
    const to = [...count.keys()]
      .filter((id) => count.get(id)! < late.full)
      .sort((a, b) => count.get(a)! - count.get(b)!)
      .find((id) => {
        const cap = payroll(l, id);
        return !reserveListBlock(l, cap) && asks(l, p, id).salary <= cap.space;
      });
    if (!to) continue;
    sign(l, p, to, { salary: asks(l, p, to).salary, years: 2 });
    p.status = "minors";
    count.set(to, count.get(to)! + 1);
  }
}
/** The order in which a club gives out its places at camp. A close call goes to the young player. */
export const campRank = (l: League, p: Player) =>
  quality(p) + (ageOf(l, p) <= late.until && promise(p) - quality(p) > late.start ? late.start : 0);
export const wantsClause = (l: League, p: Player, years: number) =>
  quality(p) >= rated.leading && ageOf(l, p) >= 27 && years >= 3 && roll(l) < 0.45;

/** Each summer a club may pay to be rid of one deal that is far above what the player is worth. */
/** Share of the cap in buyouts at which a computer club looks for another way out */
export const mostDead = 0.12;
export function clubsBuyOut(l: League) {
  for (const club of others(l)) {
    const bad = roster(l, club.id)
      .filter(
        (p) =>
          yearsLeft(p) <= 3 &&
          ageOf(l, p) >= 29 &&
          hit(p) > l.config.cap * 0.03 &&
          hit(p) > worth(quality(p), l.config) * 2.2,
      )
      .sort((a, b) => hit(b) - hit(a))[0];
    const { space, dead } = payroll(l, club.id);
    if (!bad || space > l.config.cap * 0.25 || dead > l.config.cap * mostDead || roll(l) < 0.4)
      continue;
    buyOut(l, bad);
  }
}

// Trades between other clubs
/** The overall of the last player who dresses at each position */
const lastDressed = (l: League, clubId: string) => {
  const own = roster(l, clubId);
  return Object.fromEntries(
    (["G", "D", "C", "W"] as const).map((kind) => [
      kind,
      own
        .filter((q) => group(q.position) === kind)
        .map(quality)
        .sort((a, b) => b - a)[dressed[kind] - 1] ?? 60,
    ]),
  );
};
function tryTrade(l: League) {
  const recent = recentlyTraded(l);
  const table = standing(l),
    place = (id: string) => table.indexOf(id) / table.length;
  const played = l.schedule.some((g) => g.result),
    season = l.phase === "Regular season";
  const near = season && l.date > addDays(seasonDates(l.season).deadline, -21);
  const clubs = others(l);
  const seller = pick(l, near && played ? clubs.filter((c) => place(c.id) < 0.45) : clubs);
  const buyer = pick(
    l,
    clubs.filter((c) => c !== seller && (!near || !played || place(c.id) > 0.45)),
  );
  if (!seller || !buyer) return false;
  const goalies = roster(l, seller.id).filter((p) => p.position === "G").length;
  const level = lastDressed(l, buyer.id);
  const choices = roster(l, seller.id).filter(
    (p) =>
      !recent.has(p.id) &&
      availableForTrade(l, p) &&
      (!l.config.nhlRules ||
        !isStar(p) ||
        p.request ||
        isShopped(l, p) ||
        (near && yearsLeft(p) === 1) ||
        (seller.plan === "Rebuilding" && ageOf(l, p) >= 30 && yearsLeft(p) <= 2)) &&
      !clauseStops(l, p, buyer.id) &&
      available(l, p) &&
      (p.position !== "G" || goalies > 2) &&
      quality(p) - level[group(p.position)] >= (l.config.nhlRules ? 1 : 3) &&
      // Near the deadline, sellers move players whose contracts are about to end.
      (isShopped(l, p) ||
        (near
          ? yearsLeft(p) === 1 && !restricted(l, p)
          : !!p.request || ageOf(l, p) > 22 || quality(p) < promise(p) - 8)),
  );
  if (!choices.length) return false;
  // Players who asked to leave go first.
  const unhappy = choices.filter((p) => p.request || isShopped(l, p));
  const depth = l.config.nhlRules
    ? choices.filter((p) => !isStar(p) && (yearsLeft(p) === 1 || quality(p) < rated.leading))
    : [];
  const target = pick(
    l,
    unhappy.length
      ? unhappy
      : depth.length
        ? depth
        : l.config.nhlRules
          ? choices
          : choices.sort((a, b) => quality(b) - quality(a)).slice(0, 8),
  );
  return negotiate(l, buyer, seller, target, recent);
}

function negotiate(
  l: League,
  buyer: Club,
  seller: Club,
  target: Player,
  recent: Set<string>,
  market?: ReturnType<typeof closingMarket>,
) {
  const closing = !!market;
  const review = market?.review ?? ((d: Deal) => judge(l, d));
  const deal: Deal = {
    id: "d" + ++l.serial,
    date: l.date,
    clubs: [buyer.id, seller.id],
    players: [[], [target.id]],
    picks: [[], []],
  };
  const price = playerValue(l, target, seller.id);
  const locked = lockedPicks(l);
  const pricePick = pickPrices(l);
  const pieces = [
    ...l.picks
      .filter((k) => k.owner === buyer.id && !locked.has(k.id))
      .map((k) => ({ pick: true, id: k.id, v: pricePick(k, seller.id) })),
    ...Object.values(l.players)
      .filter(
        (p) =>
          p.clubId === buyer.id &&
          !recent.has(p.id) &&
          availableForTrade(l, p) &&
          (!l.config.nhlRules || !isStar(p) || p.request) &&
          ["club", "minors", "rights"].includes(p.status) &&
          !clauseStops(l, p, seller.id) &&
          (p.position !== "G" || p.status !== "club"),
      )
      .map((p) => ({ pick: false, id: p.id, v: playerValue(l, p, seller.id) })),
  ].filter((x) => x.v > 0.4 && x.v < price * 1.3);
  const cap = payroll(l, buyer.id);
  // A pending UFA can move with salary kept by the seller. Cover only
  // the larger of the buyer's shortfall and the seller's floor constraint.
  // The normal verdict still checks both limits, existing retentions and clauses.
  const salary = hit(target);
  const sending = closing ? payroll(l, seller.id) : null;
  const room = sending ? Math.max(0, sending.used + sending.relief - l.config.floor) : Infinity;
  const short = salary - Math.min(Math.max(0, cap.space), room);
  const canKeep = closing && yearsLeft(target) === 1 && !restricted(l, target);
  const share = (amount: number) =>
    amount > 0 && salary > 0 ? Math.ceil((100 * amount) / salary) / 100 : 0;
  let difference = short;
  if (
    (!closing && (salary > cap.space || cap.count >= l.config.roster)) ||
    (closing && short > 0 && (!canKeep || share(short) > retainLimit.share))
  ) {
    const back = roster(l, buyer.id)
      .filter(
        (p) =>
          p.position !== "G" &&
          !recent.has(p.id) &&
          availableForTrade(l, p) &&
          (!l.config.nhlRules || !isStar(p) || p.request) &&
          !clauseStops(l, p, seller.id) &&
          available(l, p) &&
          short - hit(p) <= (canKeep ? salary * retainLimit.share : 0) &&
          playerValue(l, p, seller.id) < price * 1.1,
      )
      .sort((a, b) => quality(a) - quality(b));
    if (!back.length) return false;
    const outgoing = closing ? back[0] : pick(l, back.slice(0, 4));
    deal.players[0].push(outgoing.id);
    difference -= hit(outgoing);
  }
  if (canKeep && difference > 0) deal.retain = { [target.id]: share(difference) };
  // Add the piece that comes closest to a fair price, at most three times.
  for (let i = 0; i < 4; i++) {
    const v = review(deal);
    if (v.problems.some((p) => !p.startsWith("Add something"))) return false;
    if (v.ok) {
      const paid = review({
        ...deal,
        clubs: [seller.id, buyer.id],
        players: [deal.players[1], deal.players[0]],
        picks: [deal.picks[1], deal.picks[0]],
      });
      // The buyer's side: worth it when what arrives is close to what leaves.
      if (paid.get < paid.give * 0.8) return false;
      // Nobody gives up a future to end up with a weaker lineup.
      if (!ratingOnly.has(buyer.id)) {
        const { after } = project(l, deal);
        const upgrade = strength(after, buyer.id) - strength(l, buyer.id);
        // A rental can improve a bottom pair or fourth line by a fraction
        // of a goal. Only consider that depth for a modest return.
        const availableStrength = (league: League) =>
          rosterStrength(roster(league, buyer.id).filter((q) => available(league, q)));
        if (
          upgrade < 1 &&
          (!closing ||
            upgrade < 0 ||
            (upgrade === 0 && availableStrength(after) <= availableStrength(l)) ||
            deal.picks[0].some((id) => l.picks.find((k) => k.id === id)!.round <= 2) ||
            deal.players[0].some((id) => promise(l.players[id]) >= rated.good))
        )
          return false;
      }
      swap(l, deal);
      if (quality(target) >= rated.star)
        tell(
          l,
          "League",
          `${target.name} traded`,
          `${clubName(seller)} send ${target.name} to ${clubName(buyer)}.`,
          target.id,
        );
      return true;
    }
    if (i === 3) return false;
    const used = new Set([...deal.players[0], ...deal.picks[0]]);
    const gap = (v.need - v.get) / 0.82 ** used.size;
    const next = pieces
      .filter((x) => !used.has(x.id))
      .sort((a, b) => Math.abs(a.v - gap * 1.05) - Math.abs(b.v - gap * 1.05))[0];
    if (!next) return false;
    (next.pick ? deal.picks : deal.players)[0].push(next.id);
  }
  return false;
}
// Near the cutoff a selling club calls teams that can actually use the
// player. A failed negotiation need not exhaust the other interested clubs.
function deadlineCalls(l: League, days: number) {
  const market = closingMarket(l);
  const chances = market.chances;
  const clubs = others(l);
  const recent = recentlyTraded(l);
  const buyers = clubs.filter((c) => chances.get(c.id)! >= 0.5);
  const targets = clubs
    .flatMap((seller) => {
      const odds = chances.get(seller.id)!;
      if (odds >= 0.5) return [];
      const own = roster(l, seller.id);
      const goalies = own.filter((p) => p.position === "G").length;
      return own
        .filter((p) => {
          if (
            recent.has(p.id) ||
            !available(l, p) ||
            !availableForTrade(l, p) ||
            (p.position === "G" && goalies <= 2)
          )
            return false;
          const rental = yearsLeft(p) === 1 && !restricted(l, p);
          const veteran = ageOf(l, p) >= 30 && yearsLeft(p) <= 2 && !isStar(p) && !p.contract?.next;
          // A club out of the race can listen on a veteran with one
          // more season. Keep developing and newly extended players.
          const extra =
            ageOf(l, p) >= 25 &&
            !p.contract?.next &&
            !isStar(p) &&
            own.filter((q) => group(q.position) === group(p.position) && quality(q) > quality(p))
              .length >= dressed[group(p.position)];
          if (!rental && !veteran && !extra && !isShopped(l, p) && !p.request) return false;
          // Contenders on the bubble have more reason to wait. Most discussions
          // can wait for deadline day when no further offers can arrive tomorrow.
          const willingness = 1 - odds * (seller.plan === "Rebuilding" ? 1 : 2);
          const sellerInterest =
            rental || p.request || extra || isShopped(l, p) || seller.plan === "Rebuilding"
              ? 1
              : 1 - odds;
          return roll(l) < (sellerInterest * willingness) / (1 + days) ** 2;
        })
        .map((p) => ({ seller, p, priority: roll(l) }));
    })
    .sort((a, b) => a.priority - b.priority);
  for (const { seller, p } of targets) {
    if (p.clubId !== seller.id || p.status !== "club" || !available(l, p) || recent.has(p.id))
      continue;
    const calls = buyers
      .flatMap((buyer) => {
        if (clauseStops(l, p, buyer.id)) return [];
        const same = roster(l, buyer.id).filter((q) => group(q.position) === group(p.position));
        const gain = gained(
          same.filter((q) => available(l, q)),
          p,
        );
        if (gain <= 0) return [];
        const fit =
          chances.get(buyer.id)! *
          (buyer.plan === "Contending" ? 1.2 : buyer.plan === "Building" ? 1 : 0.8);
        return [{ buyer, score: gain * fit * (0.75 + roll(l) * 0.5) }];
      })
      .sort((a, b) => b.score - a.score);
    for (const { buyer } of calls.slice(0, 3)) {
      if (negotiate(l, buyer, seller, p, recent, market)) {
        for (const id of recentlyTraded(l)) recent.add(id);
        break;
      }
    }
  }
}

/** Quiet for most of the season, busy before the deadline, around the draft and when the market opens. */
export function clubsTrade(l: League) {
  const { deadline, draft, market } = seasonDates(l.season);
  const within = (day: string, days: number) => l.date <= day && l.date > addDays(day, -days);
  if (
    l.phase === "Regular season" &&
    l.config.nhlRules &&
    l.config.clubIdentity &&
    l.config.tradeDeadline &&
    within(deadline, 3) &&
    l.schedule.some((g) => g.result)
  ) {
    deadlineCalls(l, daysBetween(l.date, deadline));
    return;
  }
  let deals = 0;
  if (l.phase === "Regular season") {
    if (l.date > deadline && l.config.tradeDeadline) return;
    deals = within(deadline, 3) ? 5 : within(deadline, 14) ? 0.9 : 0.12;
  } else if (l.phase === "Draft") deals = within(draft, 3) ? 3 : 0.3;
  else if (l.phase === "Free agency") deals = l.date < addDays(market, 10) ? 1.2 : 0.15;
  if (l.config.nhlRules) deals *= (2.35 * l.clubs.length) / 32;
  let left = Math.floor(deals) + Number(roll(l) < deals % 1);
  for (let i = 0; i < left * 12 && left > 0; i++) if (tryTrade(l)) left--;
}

/** Exchange depth only when a full book prevents an ordinary emergency signing.
 * Never commit the GM's assets, a protected pick or an automatic extra cut. */
export function exchangeDepth(l: League, from: string, fits: (p: Player) => boolean) {
  if (
    l.level ||
    from === l.user ||
    (!fullBook(l, from) && !reserveListBlock(l, payroll(l, from))) ||
    l.phase !== "Regular season" ||
    (l.config.tradeDeadline && l.date >= seasonDates(l.season).deadline)
  )
    return false;
  // In a shortage, consider an established depth piece even if teammates still remember a previous trade. Never immediately flip or return him.
  const recent = new Set(
      l.clubs.flatMap((c) =>
        (c.trades ?? [])
          .filter((t) => addDays(t.date, 30) > l.date || c.id === from)
          .flatMap((t) => t.sent),
      ),
    ),
    locked = lockedPicks(l);
  const depth = (id: string) =>
    surplus(roster(l, id).filter((p) => available(l, p))).filter(
      (p) =>
        !p.promise && !recent.has(p.id) && availableForTrade(l, p) && quality(p) < rated.leading,
    );
  const picks = l.picks
    .filter((p) => p.owner === from && p.round >= 5 && !locked.has(p.id))
    .sort((a, b) => b.round - a.round || a.year - b.year);
  for (const p of depth(from).reverse()) {
    if (fits(p)) continue;
    for (const { id, trades } of others(l)) {
      if (id === from || trades?.some((t) => t.sent.includes(p.id)) || clauseStops(l, p, id))
        continue;
      for (const q of depth(id).filter(fits)) {
        if (clauseStops(l, q, from)) continue;
        for (const pick of [undefined, ...picks]) {
          const deal: Deal = {
            id: "d" + (l.serial + 1),
            date: l.date,
            clubs: [from, id],
            players: [[p.id], [q.id]],
            picks: [pick ? [pick.id] : [], []],
          };
          const v = judge(l, deal);
          if (
            !v.ok ||
            v.auto.length ||
            v.get > v.give * 1.3 ||
            v.caps.some((x) => x.after.floorShortfall || x.after.space < 0)
          )
            continue;
          l.serial++;
          swap(l, deal);
          return true;
        }
      }
    }
  }
  return false;
}

/** Find a cheaper player at the same position. The receiving club must
 * accept the deal under the normal cap, roster, clause and value checks. */
export function capTrade(l: League, from: string, candidates: Player[]) {
  if (!candidates.length) return false;
  const gap = -payroll(l, from).space;
  const recent = recentlyTraded(l);
  const options = others(l)
    .filter((c) => c.id !== from)
    .flatMap(({ id }) => {
      const room = payroll(l, id).space;
      if (room <= 0) return [];
      const returns = roster(l, id).filter(
        (q) =>
          available(l, q) &&
          !recent.has(q.id) &&
          !clauseStops(l, q, from) &&
          availableForTrade(l, q),
      );
      return candidates.flatMap((p) => {
        if (recent.has(p.id) || clauseStops(l, p, id)) return [];
        return returns.flatMap((q) => {
          const saved = hit(p) - hit(q);
          if (saved <= 0 || saved > room || group(p.position) !== group(q.position)) return [];
          const loss = quality(p) - quality(q);
          return loss > 0 ? [{ p, q, id, saved, loss }] : [];
        });
      });
    });
  // Cover as much of the shortfall as possible with the smallest lineup loss.
  options.sort((a, b) => Math.min(gap, b.saved) - Math.min(gap, a.saved) || a.loss - b.loss);
  for (const { p, q, id } of options.slice(0, 12)) {
    const deal: Deal = {
      id: "d" + (l.serial + 1),
      date: l.date,
      clubs: [from, id],
      players: [[p.id], [q.id]],
      picks: [[], []],
    };
    if (!judge(l, deal).ok) continue;
    l.serial++;
    swap(l, deal);
    return true;
  }
  return false;
}

/** A club over the cap gives a player away to the club he helps most, if one has the room. */
export function handOver(l: League, p: Player) {
  if (!availableForTrade(l, p)) return false;
  const kind = group(p.position),
    from = p.clubId!;
  const to = others(l)
    .filter(
      (c) =>
        c.id !== from &&
        !fullBook(l, c.id) &&
        !reserveListBlock(l, payroll(l, c.id)) &&
        payroll(l, c.id).space > hit(p) + l.config.cap * 0.03,
    )
    .map((c) => ({ c, gain: quality(p) - lastDressed(l, c.id)[kind] }))
    .sort((a, b) => b.gain - a.gain)[0];
  if (!to || to.gain < 2 || hit(p) > worth(quality(p), l.config) * 1.8) return false;
  const last = roster(l, to.c.id)
    .filter((q) => group(q.position) === kind && !q.injury && !cannotMoveDown(l, q))
    .sort((a, b) => quality(a) - quality(b))[0];
  if (payroll(l, to.c.id).count >= l.config.roster) {
    if (!last) return false;
    if (l.config.nhlRules) {
      if (!available(l, last)) return false;
      toMinors(l, last);
    } else last.status = "minors";
  }
  p.clubId = to.c.id;
  p.status = "club";
  logPlayers(l, p, "Waiver claim", `${p.name} claimed by ${clubName(to.c)}`, from, to.c.id);
  return true;
}
function depthContracts(l: League, own: Player[]) {
  return own
    .filter((p) => p.status === "minors" && hit(p) <= l.config.minimum * 1.6)
    .sort((a, b) => promise(a) + quality(a) - promise(b) - quality(b));
}
export function trimClub(l: League, clubId: string, limit = contractLimit) {
  if (l.config.nhlRules) return; // A binding contract cannot be cut to open a slot.
  const own = Object.values(l.players).filter((p) => p.clubId === clubId && p.contract);
  for (const p of depthContracts(l, own).slice(0, Math.max(0, own.length - limit))) {
    release(p);
    logPlayers(l, p, "Release", p.name + " released", clubId);
  }
}
/** Before camp, clubs under the salary floor spend, or take contracts other clubs want to be rid of. */
export function reachFloor(l: League) {
  for (const c of others(l)) {
    for (let i = 0; i < 6 && payroll(l, c.id).used < l.config.floor; i++) clubsShop(l, 1, c.id);
    for (let i = 0; i < 4; i++) {
      const short = l.config.floor - payroll(l, c.id).used;
      if (short <= 0 || !takeContract(l, c.id, short)) break;
    }
  }
}
// An immediate loan and recall must preserve positional cover. Do not
// assume a post-deadline exception or spend the human GM's budget.
export function floorRecall(l: League, id: string) {
  if (
    !l.config.nhlRules ||
    id === l.user ||
    l.level ||
    (l.phase !== "Training camp" && l.phase !== "Regular season") ||
    (l.phase === "Regular season" && l.date >= seasonDates(l.season).deadline)
  )
    return false;
  const cap = payroll(l, id);
  if (!cap.floorShortfall || cap.count > l.config.roster || cap.contracts > contractLimit)
    return false;
  const full = cap.count === l.config.roster;
  const cuts = full
    ? roster(l, id)
        .filter(
          (p) => available(l, p) && !p.promise && !cannotMoveDown(l, p) && !needsWaivers(l, p),
        )
        .sort((a, b) => quality(a) - quality(b))
    : [];
  for (const p of roster(l, id, "minors")
    .filter((p) => p.contract && !p.ahlDeal && available(l, p))
    .sort(
      (a, b) =>
        Number(recallCost(l, b) >= cap.floorShortfall) -
          Number(recallCost(l, a) >= cap.floorShortfall) || quality(b) - quality(a),
    )) {
    const cost = recallCost(l, p);
    const cut = cuts.find(
      (q) =>
        group(q.position) === group(p.position) &&
        cost - recallCost(l, q) >= cap.floorShortfall &&
        quality(q) <= quality(p),
    );
    if (full && !cut) continue;
    const gain = cost - (cut ? recallCost(l, cut) : 0);
    if (gain <= 0 || gain > cap.space) continue;
    if (cut) toMinors(l, cut);
    p.status = "club";
    logPlayers(l, p, "Recall", p.name + " recalled", id);
    return true;
  }
  return false;
}
/** Fill a payroll shortfall with one-year deals. A full roster needs a corresponding cut. */
export function floorSignings(l: League, id: string) {
  if (!l.config.nhlRules) return;
  for (let i = 0; i < 6; i++) {
    const cap = payroll(l, id);
    const short = cap.floorShortfall;
    if (short <= 0 || cap.contracts > contractLimit || cap.count > l.config.roster) return;
    if (cap.contracts === contractLimit || reserveListBlock(l, cap)) {
      if (floorRecall(l, id)) continue;
      return;
    }
    const options = Object.values(l.players)
      .filter(
        (p) =>
          p.status === "free" &&
          !p.contract &&
          !p.clubId &&
          !p.ahlDeal &&
          !p.collegePath &&
          !entryDeal(p, l) &&
          available(l, p) &&
          ageOf(l, p) >= 20,
      )
      .sort((a, b) => quality(b) - quality(a));
    const own = roster(l, id)
      .filter((p) => available(l, p) && !cannotMoveDown(l, p))
      .sort((a, b) => quality(a) - quality(b));
    let signed = false;
    for (const p of options) {
      const cut =
        cap.count >= l.config.roster
          ? (own.find(
              (q) =>
                group(q.position) === group(p.position) &&
                !q.promise &&
                quality(q) < rated.leading &&
                !needsWaivers(l, q),
            ) ??
            own.find(
              (q) =>
                group(q.position) === group(p.position) && !q.promise && quality(q) < rated.leading,
            ))
          : undefined;
      if (cap.count >= l.config.roster && !cut) continue;
      const saved = cut ? assignmentSavings(l, cut) : 0;
      // A waiver frees a spot now but still counts against today's ceiling.
      // Budget for a claim removing the full charge from tomorrow's floor.
      const outgoing = cut && needsWaivers(l, cut) ? hit(cut) : saved;
      const salary = Math.min(
        Math.floor(l.config.cap * 0.2),
        cap.space + saved,
        Math.max(asks(l, p, id).salary, short + outgoing),
      );
      if (salary <= outgoing || salary < asks(l, p, id).salary) continue;
      if (canTalk(l, p, id)) continue;
      if (cut) toMinors(l, cut);
      sign(l, p, id, { salary, years: 1 });
      signed = true;
      break;
    }
    if (!signed) return;
  }
}
function takeContract(l: League, to: string, short: number) {
  const recent = recentlyTraded(l);
  const locked = lockedPicks(l);
  const list = others(l)
    .filter((c) => c.id !== to && payroll(l, c.id).used > l.config.cap * 0.88)
    .flatMap((c) => roster(l, c.id))
    .filter(
      (p) =>
        !recent.has(p.id) &&
        availableForTrade(l, p) &&
        !clauseStops(l, p, to) &&
        p.position !== "G" &&
        available(l, p) &&
        hit(p) > l.config.cap * 0.025 &&
        hit(p) > worth(quality(p), l.config) &&
        hit(p) < short + l.config.cap * 0.05,
    )
    .sort((a, b) => hit(b) - worth(quality(b), l.config) - (hit(a) - worth(quality(a), l.config)));
  for (const p of list.slice(0, 8)) {
    const back = roster(l, to)
      .filter(
        (q) =>
          group(q.position) === group(p.position) &&
          !recent.has(q.id) &&
          availableForTrade(l, q) &&
          !clauseStops(l, q, p.clubId!),
      )
      .sort((a, b) => quality(a) - quality(b))[0];
    // The club that saves the money adds a pick for the trouble.
    const extra = l.picks.find((k) => k.owner === p.clubId && k.round === 3 && !locked.has(k.id));
    if (!back) continue;
    const deal: Deal = {
      id: "d" + ++l.serial,
      date: l.date,
      clubs: [p.clubId!, to],
      players: [[p.id], [back.id]],
      picks: [extra ? [extra.id] : [], []],
    };
    // A floor shortfall does not waive the receiving GM's asking price.
    if (!judge(l, deal).ok) continue;
    swap(l, deal);
    return true;
  }
  return false;
}
