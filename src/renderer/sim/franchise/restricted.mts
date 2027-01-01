import {
  roster,
  careerGames,
  addDays,
  ageOf,
  clamp,
  clubName,
  clubOf,
  logPlayers,
  money,
  overall,
  pick,
  roll,
  shortDate,
  tell,
  quality,
} from "./core.mts";
import { seasonDates, worth } from "./create.mts";
import {
  lineupVacancies,
  asks,
  entryDeal,
  interest,
  lockedPicks,
  maxSalary,
  payroll,
  sheetTerm,
  fullBook,
  reserveListBlock,
  sheetPickValue,
  playerValue,
  release,
  restricted,
  sign,
} from "./market.mts";
import { points, savePct } from "./records.mts";
import type { Hearing, League, Player, Sheet } from "./types.mts";
import { rated } from "./scale.mts";

/**
 * Summer rules for players whose contract ended before they turned 27. Their club keeps the
 * rights until camp. They can go to arbitration, or sign an offer sheet with another club.
 */
export const summerDates = (season: number) => {
  const { market, camp } = seasonDates(season);
  return {
    file: addDays(market, 4),
    hearings: addDays(market, 19),
    settle: addDays(market, 52),
    camp,
  };
};
export const isRestricted = (l: League, p: Player) =>
  p.status === "rights" && !!p.clubId && !entryDeal(p) && restricted(l, p);
const change = (l: League, edit: (n: League) => void) => {
  const n = structuredClone(l);
  edit(n);
  return n;
};
const hearingOf = (l: League, id: string) => l.hearings.find((h) => h.playerId === id);
const sheetOf = (l: League, id: string) => l.sheets.find((s) => s.playerId === id);

// Arbitration
export function canArbitrate(l: League, p: Player): string | null {
  if (!isRestricted(l, p)) return "Only restricted free agents go to arbitration.";
  if (hearingOf(l, p.id)) return "A hearing is already set.";
  if (fullBook(l, p.clubId!)) return "The limit is 50 contracts.";
  if (sheetOf(l, p.id)) return "The player has signed an offer sheet.";
  if (l.date >= summerDates(l.season).hearings) return "The filing period is over.";
  const games = careerGames(l, p);
  if (ageOf(l, p) < 23 && games < l.config.games * 2) return "Not enough experience to file.";
  return null;
}
function file(l: League, p: Player, by: "club" | "player") {
  const ask = asks(l, p, p.clubId!).salary;
  const round = (n: number) => Math.max(l.config.minimum, Math.round(n / 25000) * 25000);
  l.hearings.push({
    filedBy: by,
    playerId: p.id,
    clubId: p.clubId!,
    date: addDays(summerDates(l.season).hearings, l.hearings.length % 10),
    club: round(ask * 0.85),
    // Nobody can be awarded more than the highest salary there is.
    player: Math.min(maxSalary(l), round(ask * 1.18)),
  });
  logPlayers(
    l,
    p,
    "Arbitration",
    `${by === "club" ? "Club files" : "Player files"}: ${p.name}`,
    p.clubId!,
  );
  if (p.clubId === l.user && by === "player")
    tell(
      l,
      "Contract",
      `${p.name} files for arbitration`,
      `The hearing is on ${shortDate(hearingOf(l, p.id)!.date)}. You can still agree on a deal before it.`,
      p.id,
    );
}
export function fileArbitration(l: League, playerId: string) {
  const p = l.players[playerId],
    stop = p.clubId === l.user ? canArbitrate(l, p) : "That player is not yours.";
  if (stop) throw Error(stop);
  return change(l, (n) => file(n, n.players[playerId], "club"));
}
/** What the user's club argues for at the hearing */
export function arbitrationOffer(l: League, playerId: string, salary: number) {
  const h = hearingOf(l, playerId);
  if (!h || h.clubId !== l.user || h.award) throw Error("There is no hearing to prepare for.");
  if (!Number.isFinite(salary) || salary < l.config.minimum || salary > h.player)
    throw Error(`Argue for something from ${money(l.config.minimum)} to ${money(h.player)}.`);
  return change(l, (n) => (hearingOf(n, playerId)!.club = Math.round(salary)));
}
/** The arbitrator starts from the player's worth and last season, and stays between the two sides. */
export function decide(l: League, h: Hearing) {
  const p = l.players[h.playerId],
    s = l.stats[p.id];
  const fair = asks(l, p, h.clubId).salary;
  const form =
    !s || s.gp < 10
      ? 0.96
      : p.position === "G"
        ? clamp(1 + ((savePct(s) ?? 0.9) - 0.9) * 4, 0.9, 1.12)
        : clamp(0.92 + (points(s) / s.gp) * (/D$/.test(p.position) ? 0.3 : 0.2), 0.92, 1.12);
  // An unserious number from the club counts against it.
  const cheek = h.club < fair * 0.7 ? 1.06 : 1;
  const value = clamp(fair * form * cheek * (0.95 + roll(l) * 0.1), h.club, h.player);
  return {
    salary: Math.min(maxSalary(l), Math.round(value / 25000) * 25000),
    years: ageOf(l, p) >= 25 ? 1 : 2,
  };
}
/** Above this the club may walk away and lose the player. */
export const walkAway = (l: League) => l.config.cap * 0.05;
function settleAward(l: League, h: Hearing, accept: boolean) {
  const p = l.players[h.playerId];
  l.hearings = l.hearings.filter((x) => x !== h);
  if (accept) return sign(l, p, h.clubId, h.award!);
  release(p);
  logPlayers(
    l,
    p,
    "Arbitration",
    `${p.name} released after a ${money(h.award!.salary)} award`,
    h.clubId,
  );
  if (h.clubId === l.user)
    tell(l, "Contract", `${p.name} is a free agent`, "You refused the award.", p.id);
}
export function answerAward(l: League, playerId: string, accept: boolean) {
  const h = hearingOf(l, playerId);
  if (!h?.award || h.clubId !== l.user) throw Error("There is no award to answer.");
  if (!accept && h.award.salary < walkAway(l))
    throw Error(`Awards under ${money(walkAway(l))} are binding.`);
  return change(l, (n) => settleAward(n, hearingOf(n, playerId)!, accept));
}

// Offer sheets
/** Rounds the signing club gives up, by yearly salary as a share of the cap */
const tiers: [number, number[]][] = [
  [0.016, []],
  [0.0245, [3]],
  [0.049, [2]],
  [0.0735, [1, 3]],
  [0.098, [1, 2, 3]],
  [0.1225, [1, 1, 2, 3]],
  [1, [1, 1, 1, 2]],
];
export const compensation = (l: League, salary: number) =>
  tiers.find(([top]) => salary <= l.config.cap * top)![1];
/** What a sheet costs by salary: up to `to` a season, these rounds */
export const sheetCosts = (l: League) =>
  tiers.map(([top, rounds]) => ({ to: top < 1 ? l.config.cap * top : null, rounds }));
export const roundsText = (rounds: number[]) =>
  rounds.length
    ? [1, 2, 3]
        .map((r) => [r, rounds.filter((x) => x === r).length])
        .filter(([, n]) => n)
        .map(([r, n]) => `${n > 1 ? n + " × " : ""}round ${r}`)
        .join(", ")
    : "No picks";
/** The club's own next picks that pay for a sheet. Null when it has traded one of them away. */
export function sheetPicks(l: League, clubId: string, salary: number): string[] | null {
  const locked = lockedPicks(l),
    used = new Set<string>();
  for (const round of compensation(l, salary)) {
    const k = l.picks
      .filter(
        (x) =>
          x.round === round &&
          x.original === clubId &&
          x.owner === clubId &&
          x.year > l.season + 1 &&
          !locked.has(x.id) &&
          !used.has(x.id),
      )
      .sort((a, b) => a.year - b.year)[0];
    if (!k) return null;
    used.add(k.id);
  }
  return [...used];
}
const promised = (l: League, clubId: string) =>
  l.sheets.filter((s) => s.to === clubId).reduce((n, s) => n + s.salary, 0);
export function canSheet(l: League, p: Player, clubId: string): string | null {
  if (l.phase !== "Free agency") return "Offer sheets are open from July 1 until camp.";
  if (!isRestricted(l, p) || p.clubId === clubId)
    return "Offer sheets are for other clubs' restricted free agents.";
  if (fullBook(l, clubId)) return "The limit is 50 contracts.";
  const block = reserveListBlock(l, payroll(l, clubId));
  if (block) return block;
  if (hearingOf(l, p.id)) return "The player has chosen arbitration.";
  if (sheetOf(l, p.id)) return "The player has already signed an offer sheet.";
  if ((l.talks[p.id]?.until ?? "") > l.date)
    return `Talks are off until ${shortDate(l.talks[p.id].until)}.`;
  return null;
}
type Terms = { salary: number; years: number };
function openSheet(l: League, p: Player, to: string, t: Terms, picks: string[]) {
  const sheet: Sheet = {
    id: "o" + ++l.serial,
    playerId: p.id,
    from: p.clubId!,
    to,
    salary: t.salary,
    years: t.years,
    until: addDays(l.date, 7),
    picks,
  };
  l.sheets.push(sheet);
  const text = `${p.name} signs an offer sheet with ${clubName(clubOf(l, to))}: ${t.years} year${t.years > 1 ? "s" : ""} at ${money(t.salary)}`;
  logPlayers(l, p, "Offer sheet", text, sheet.from, to);
  if (sheet.from === l.user)
    tell(
      l,
      "Contract",
      `Offer sheet for ${p.name}`,
      `${text}. Match it by ${shortDate(addDays(sheet.until, -1))} or take the picks. No answer means they leave.`,
      p.id,
    );
}
/** How much more than the asking price it takes to leave a club that holds the rights */
const nudge = 1.04;
export function offerSheet(
  l: League,
  playerId: string,
  t: Terms,
): { league: League; accepted: boolean; text: string } {
  const p = l.players[playerId],
    stop = canSheet(l, p, l.user);
  if (stop) throw Error(stop);
  if (!Number.isInteger(t.years) || t.years < 1 || t.years > sheetTerm(l))
    throw Error(`An offer sheet runs from 1 to ${sheetTerm(l)} years.`);
  if (!Number.isFinite(t.salary) || t.salary < l.config.minimum)
    throw Error(`The minimum salary is ${money(l.config.minimum)}.`);
  if (t.salary > l.config.cap * 0.2)
    throw Error("One player cannot take more than 20% of the cap.");
  const cap = payroll(l, l.user),
    room = cap.space - promised(l, l.user);
  if (t.salary > room) throw Error(`That is ${money(t.salary - room)} over your cap space.`);
  if (cap.count + l.sheets.filter((s) => s.to === l.user).length >= l.config.roster)
    throw Error("Your roster is full.");
  const picks = sheetPicks(l, l.user, t.salary);
  if (!picks)
    throw Error(
      `This salary costs ${roundsText(compensation(l, t.salary)).toLowerCase()} and you no longer own those picks.`,
    );
  const { score, ask } = interest(l, p, l.user, t);
  if (score < nudge)
    return {
      accepted: false,
      text: `${p.name} says no. It would take about ${money(ask.salary * nudge)} for ${ask.years} years.`,
      league: change(l, (n) => (n.talks[playerId] = { rounds: 0, until: addDays(n.date, 5) })),
    };
  return {
    accepted: true,
    text: `${p.name} signs. ${clubName(clubOf(l, p.clubId))} have a week to match.`,
    league: change(l, (n) => openSheet(n, n.players[playerId], n.user, t, picks)),
  };
}
const withDeal = (p: Player, t: Terms): Player => ({
  ...p,
  contract: { ...t, entry: false },
});
const cost = (l: League, picks: string[], clubId: string) =>
  picks.reduce(
    (n, id) =>
      n +
      sheetPickValue(
        l,
        l.picks.find((k) => k.id === id)!,
        clubId,
      ),
    0,
  );
function settleSheet(l: League, s: Sheet, match: boolean) {
  const p = l.players[s.playerId];
  l.sheets = l.sheets.filter((x) => x !== s);
  if (match) {
    logPlayers(
      l,
      p,
      "Offer sheet",
      `${clubName(clubOf(l, s.from))} match for ${p.name}`,
      s.from,
      s.to,
    );
    if (s.to === l.user)
      tell(l, "Contract", `${p.name} stays put`, "Their club matched your offer sheet.", p.id);
    return sign(l, p, s.from, s);
  }
  for (const id of s.picks) l.picks.find((k) => k.id === id)!.owner = s.from;
  logPlayers(
    l,
    p,
    "Offer sheet",
    `${clubName(clubOf(l, s.from))} let ${p.name} go for ${roundsText(compensation(l, s.salary)).toLowerCase()}`,
    s.from,
    s.to,
  );
  if (s.from === l.user)
    tell(
      l,
      "Contract",
      `${p.name} leaves`,
      `You get: ${roundsText(compensation(l, s.salary)).toLowerCase()}.`,
      p.id,
    );
  sign(l, p, s.to, s);
}
export function answerSheet(l: League, sheetId: string, match: boolean) {
  const s = l.sheets.find((x) => x.id === sheetId);
  if (!s || s.from !== l.user) throw Error("That offer sheet is no longer open.");
  const { space } = payroll(l, l.user);
  if (match && fullBook(l, l.user)) throw Error("The limit is 50 contracts.");
  if (match && s.salary > space)
    throw Error(`You are ${money(s.salary - space)} short of the cap space to match.`);
  return change(l, (n) =>
    settleSheet(
      n,
      n.sheets.find((x) => x.id === sheetId)!,
      match,
    ),
  );
}
const wouldMatch = (l: League, s: Sheet) =>
  !fullBook(l, s.from) &&
  s.salary <= payroll(l, s.from).space &&
  playerValue(l, withDeal(l.players[s.playerId], s), s.from) >= cost(l, s.picks, s.from) * 0.85;

/** Now and then a club with room goes after someone else's player, the user's included. */
function clubsSheet(l: League) {
  const to = pick(l, l.clubs);
  const targets = Object.values(l.players).filter(
    (p) => p.clubId !== to.id && quality(p) >= rated.regular && !canSheet(l, p, to.id),
  );
  if (to.id === l.user || to.plan === "Rebuilding" || !targets.length) return;
  const p = pick(l, targets),
    ask = asks(l, p, to.id);
  const t = {
    salary: Math.round((ask.salary * (1.08 + roll(l) * 0.2)) / 25000) * 25000,
    years: clamp(ask.years, 1, sheetTerm(l)),
  };
  const cap = payroll(l, to.id),
    picks = sheetPicks(l, to.id, t.salary);
  if (
    !picks ||
    t.salary > l.config.cap * 0.2 ||
    t.salary > cap.space - promised(l, to.id) ||
    cap.count >= l.config.roster
  )
    return;
  if (playerValue(l, withDeal(p, t), to.id) > cost(l, picks, to.id))
    openSheet(l, p, to.id, t, picks);
}
/** What the user would lose by not answering: offer sheets, and awards that may be refused */
export const waiting = (l: League) => [
  ...l.sheets
    .filter((s) => s.from === l.user)
    .map((s) => ({ id: s.id, text: `Offer sheet for ${l.players[s.playerId].name}.` })),
  ...l.hearings
    .filter((h) => h.clubId === l.user && h.award && h.award.salary >= walkAway(l))
    .map((h) => ({
      id: "award-" + h.playerId,
      text: `${l.players[h.playerId].name} was awarded ${money(h.award!.salary)}. You can walk away.`,
    })),
];
/** On the day before camp: whose rights the user is about to lose */
export function lastCall(l: League): string {
  if (l.phase !== "Free agency" || addDays(l.date, 1) !== summerDates(l.season).camp) return "";
  const names = Object.values(l.players)
    .filter((p) => p.clubId === l.user && isRestricted(l, p))
    .sort((a, b) => quality(b) - quality(a))
    .map((p) => p.name);
  const shown =
    names.slice(0, 4).join(", ") + (names.length > 4 ? ` and ${names.length - 4} more` : "");
  return names.length
    ? `Camp opens tomorrow. Re-sign your restricted free agents in Contracts & Cap → RFAs today: ${shown}. Choose Advance → One day to give up rights to any of these players still unsigned.`
    : "";
}
// An optional award cannot consume the money needed to dress the rest of
// the team. Use today's committed charges, including prior buyouts, and
// count the returning skater or goalie once against positional vacancies.
function canKeepAward(l: League, p: Player, h: Hearing) {
  const { salary, years } = h.award!;
  // CBA 12.10: no immediate release on a two-year award. The CPU elects
  // to keep both years. A club election or an unknown filing is never waived.
  if (l.config.nhlRules && (h.filedBy !== "player" || years !== 1)) return true;
  if (salary < walkAway(l)) return true;
  if (quality(p) < rated.leading && salary >= worth(quality(p), l.config) * 1.2) return false;
  if (!l.config.nhlRules) return true;
  const club = p.clubId!;
  const missing = lineupVacancies([...roster(l, club), p]);
  return salary + missing * l.config.minimum <= payroll(l, club).space;
}

/** Runs once a day during free agency. */
export function restrictedDay(l: League, repair?: (clubId: string) => void) {
  const dates = summerDates(l.season);
  // A player whose rights were given up is out of both processes.
  const held = (x: { playerId: string }, clubId: string) => {
    const p = l.players[x.playerId];
    return p?.status === "rights" && p.clubId === clubId;
  };
  l.hearings = l.hearings.filter((h) => held(h, h.clubId));
  l.sheets = l.sheets.filter((s) => held(s, s.from));
  const theirs = () =>
    Object.values(l.players).filter(
      (p) => p.clubId !== l.user && isRestricted(l, p) && !hearingOf(l, p.id) && !sheetOf(l, p.id),
    );
  if (l.date === dates.file)
    for (const p of Object.values(l.players))
      if (
        p.status === "rights" &&
        quality(p) >= rated.replacement &&
        !canArbitrate(l, p) &&
        roll(l) < 0.45
      )
        file(l, p, "player");
  for (const h of [...l.hearings]) {
    if (!h.award && l.date >= h.date) {
      h.award = decide(l, h);
      const p = l.players[h.playerId],
        text = `${money(h.award.salary)} for ${h.award.years} year${h.award.years > 1 ? "s" : ""}`;
      logPlayers(l, p, "Arbitration", `${p.name} awarded ${text}`, h.clubId);
      if (h.clubId !== l.user) {
        const accept = canKeepAward(l, p, h);
        settleAward(l, h, accept);
        if (accept && l.config.nhlRules && payroll(l, h.clubId).space < 0) repair?.(h.clubId);
      } else
        tell(
          l,
          "Contract",
          `Award for ${p.name}: ${text}`,
          h.award.salary < walkAway(l)
            ? "The award is binding."
            : "You have two days to walk away. Otherwise it is binding.",
          p.id,
        );
    } else if (h.award && l.date >= addDays(h.date, 2)) settleAward(l, h, true);
  }
  for (const s of [...l.sheets])
    if (l.date >= s.until) settleSheet(l, s, s.from !== l.user && wouldMatch(l, s));
  if (l.date < dates.settle && roll(l) < 0.12) clubsSheet(l);
  // Everyone else agrees with their club over the summer.
  const last = l.date >= dates.settle;
  for (const p of theirs()) {
    if (!last && roll(l) > 0.06) continue;
    const ask = asks(l, p, p.clubId!);
    if (!fullBook(l, p.clubId!) && ask.salary <= payroll(l, p.clubId!).space)
      sign(l, p, p.clubId!, ask);
    else if (last) {
      logPlayers(l, p, "Release", p.name + " released after restricted negotiations", p.clubId!);
      release(p);
    }
  }
}
