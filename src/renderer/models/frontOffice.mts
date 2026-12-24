import type { League, Player } from "../types";

/*
 * Blue Line calculations. The curves below were fitted to the trade value bars NHL 27 shows
 * for 287 skaters on 11 clubs, and to the asset values stored with each club's trading block.
 * One point is 1% of the in-game bar. The game's own accept or decline code was not recovered.
 */
type Curve = [overall: number, points: number][];
const SKATER: Curve = [
  [60, 2], [76, 2.3], [78, 4], [80, 5], [81, 7.5], [82, 9.2], [83, 12.5], [84, 14.8], [85, 19.8],
  [86, 21.5], [87, 25], [88, 30], [89, 31], [90, 34], [91, 57], [92, 75], [93, 85], [94, 91], [96, 96], [99, 100],
];
const GOALIE: Curve = [
  [60, 2], [74, 3], [76, 5], [78, 9], [80, 11], [82, 16], [83, 20], [85, 26], [87, 33], [90, 50], [93, 80], [97, 100],
];
/** Asking prices by overall, medians of 279 stored asks. */
const MARKET: Record<"F" | "D" | "G", Curve> = {
  F: [[70, 0.95], [75, 1.1], [78, 1.6], [80, 1.9], [82, 2.7], [83, 3.2], [84, 4.3], [85, 6.4], [86, 7.4], [87, 7.9], [89, 10.1], [93, 11], [97, 12.5]],
  D: [[70, 0.95], [75, 1.5], [80, 1.85], [82, 2.8], [84, 3.4], [85, 6], [86, 6.7], [88, 7.6], [91, 9.5], [95, 11.5]],
  G: [[70, 0.95], [78, 1.65], [80, 1.8], [82, 2.8], [84, 5.2], [85, 5.7], [87, 8.3], [92, 10.5]],
};
const PICK_POINTS = [0, 10, 2, 1, 0.5, 0.5, 0.5, 0.5];

function read(curve: Curve, at: number) {
  if (at <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x, y] = curve[i], [px, py] = curve[i - 1];
    if (at <= x) return py + ((y - py) * (at - px)) / (x - px);
  }
  return curve[curve.length - 1][1];
}

export const group = (p: Player) =>
  p.position === "G" ? "G" : p.position === "LD" || p.position === "RD" ? "D" : "F";

export function ageOn(p: Player, d: League) {
  const now = d.overview.simulationDate, born = p.bio.birth;
  if (!now || !born) return null;
  return +now.slice(0, 4) - +born.slice(0, 4) - Number(now.slice(5) < born.slice(5));
}

/** Prospects never fall below a floor set by their potential. The floor fades by age 27. */
function floor(potential: string | null, age: number, overall: number) {
  const p = potential ?? "";
  const level = p === "Franchise" ? (overall >= 88 ? 97 : 60)
    : p === "Elite" ? 28.5
      : /^Top 6 F|^Top 4 D|Starter/.test(p) ? 10.5
        : /^Top 9 F|^Top 6 D|Backup|Fringe/.test(p) ? 4.2 : 2;
  return level * Math.min(1, Math.max(0, (27 - age) / 4));
}

export function playerValue(p: Player, d: League) {
  const overall = p.bio.overall;
  if (overall == null) return null;
  const age = ageOn(p, d) ?? 27;
  const decline = age <= 32 ? 1 : age === 33 ? 0.9 : age === 34 ? 0.86 : age <= 36 ? 0.77 : 0.62;
  const now = read(group(p) === "G" ? GOALIE : SKATER, overall) * decline;
  return Math.round(Math.max(now, floor(p.bio.potential, age, overall), 2) * 10) / 10;
}

export type Pick = { row: number; year: number; round: number; original: number; owner: number; overall: number };
export const pickValue = (pick: Pick, firstYear: number) =>
  Math.round((PICK_POINTS[pick.round] ?? 0.5) * (pick.year > firstYear + 1 ? 0.85 : 1) * 10) / 10;

export const marketSalary = (p: Player) =>
  Math.round((read(MARKET[group(p)], p.bio.overall ?? 70) * 1e6) / 5000) * 5000;

/**
 * Points a contract adds. In the measured bars an expensive deal cost nothing visible,
 * while a cheap one with years left added a little. Cap room is checked separately.
 */
export function contractSwing(p: Player) {
  if (p.statusCode !== 0 || !(p.salary > 0)) return 0;
  const surplus = (marketSalary(p) - p.salary) / 1e6 - 1;
  return Math.round(Math.max(0, surplus) * 0.1 * Math.min(5, p.term) * 10) / 10;
}

export type Side = { club: number; players: Player[]; picks: Pick[] };
export const clubPayroll = (d: League, club: number) =>
  d.players.filter((p) => p.team === club && p.statusCode === 0).reduce((n, p) => n + p.salary, 0);
export const signedBy = (d: League, club: number) =>
  d.players.filter((p) => p.owner === club && p.statusCode === 0);

export const CLAUSES = ["No clause", "M-NTC", "M-NTC + NMC", "NTC", "NMC"];
export const clauseNow = (p: Player) => p.file.clauses[0] ?? 0;

/** How well an asset answers what the other club lists on its trading block. */
function interest(d: League, club: number, p: Player) {
  const years = ageOn(p, d);
  return d.office.block.some((item) => item.team === club && item.kind === "wants" && item.position === group(p)
    && (!item.ages || (years !== null && years >= item.ages[0] && years <= item.ages[1]))
    && Math.abs(item.value / 10 - (playerValue(p, d) ?? 0)) <= Math.max(4, item.value / 40));
}
const shopped = (d: League, club: number, p: Player) =>
  d.office.block.some((item) => item.team === club && item.kind === "offers" && item.playerId === p.playerId);

const form = (d: League, club: number) => {
  const r = d.overview.season.records.find((row) => row.team === club);
  const played = r ? r.wins + r.losses + r.otl : 0;
  return r && played ? r.points / (2 * played) : 0.5;
};
/** Protected players leave when they are unhappy, or for a clearly better club. */
export const waives = (p: Player, d: League, from: number, to: number) =>
  (p.file.morale?.overall ?? 60) < 50 || form(d, to) - form(d, from) >= 0.15;

export const nhlClubs = (d: League) =>
  [...new Set([...d.overview.season.records.map((r) => r.team), ...d.overview.season.openingTeams])]
    .filter((id) => d.teams[id]).sort((a, b) => d.teams[a].localeCompare(d.teams[b]));

export type Line = { label: string; points: number; note?: string };
export type Verdict = {
  outcome: "accept" | "close" | "decline";
  receives: number;
  gives: number;
  reasons: string[];
  /** Matters the trading club cannot settle, such as a no-movement clause. */
  warnings: string[];
  incoming: Line[];
  outgoing: Line[];
};

/** Judge a trade from the other club's chair. `mine` is what your club sends. */
export function judge(d: League, mine: Side, theirs: Side): Verdict {
  const cpu = theirs.club, first = d.overview.year ?? 0;
  const price = (p: Player, arriving: boolean): Line => {
    const base = playerValue(p, d);
    if (base === null) return { label: p.name, points: 0, note: "No rating" };
    const deal = contractSwing(p);
    const wanted = arriving && interest(d, cpu, p), offered = !arriving && shopped(d, cpu, p);
    const factor = wanted ? 1.1 : offered ? 0.92 : 1;
    const note = [wanted && "Fills a need", offered && "On the block", deal >= 0.8 && "Good contract",
      marketSalary(p) - p.salary < -2.5e6 && "Heavy contract"].filter(Boolean).join(" · ");
    return { label: p.name, points: Math.round(Math.max(1, base * factor + deal) * 10) / 10, note: note || undefined };
  };
  const pick = (row: Pick): Line => ({
    label: `${row.year} round ${row.round}`, points: pickValue(row, first),
    note: row.original === row.owner ? undefined : "From " + d.teams[row.original],
  });
  const incoming = [...mine.players.map((p) => price(p, true)), ...mine.picks.map(pick)];
  const outgoing = [...theirs.players.map((p) => price(p, false)), ...theirs.picks.map(pick)];
  const total = (lines: Line[]) => Math.round(lines.reduce((n, l) => n + l.points, 0) * 10) / 10;
  const receives = total(incoming), gives = total(outgoing);
  const reasons: string[] = [], warnings: string[] = [];
  const name = d.teams[cpu];
  let blocked = false;
  const refuse = (text: string) => { blocked = true; reasons.push(text); };

  for (const [side, other] of [[mine, theirs], [theirs, mine]] as const) {
    const leaving = side.players.filter((p) => p.team === side.club), arriving = other.players.filter((p) => p.team === other.club);
    const pay = (list: Player[]) => list.reduce((n, p) => n + p.salary, 0);
    const change = pay(arriving) - pay(leaving), after = clubPayroll(d, side.club) + change;
    if (d.overview.cap && d.overview.capEnabled !== false && change > 0 && after > d.overview.cap) {
      const text = `The ${d.teams[side.club]} would carry an estimated $${(after / 1e6).toFixed(1)}M against the cap.`;
      if (side.club === cpu) refuse(text); else warnings.push(text);
    }
    const contracts = signedBy(d, side.club).length + other.players.length - side.players.length;
    if (contracts > 50 && other.players.length > side.players.length) {
      const text = `The ${d.teams[side.club]} would hold ${contracts} contracts, over the limit of 50.`;
      if (side.club === cpu) refuse(text); else warnings.push(text);
    }
    const goalies = d.players.filter((p) => p.team === side.club && p.position === "G" && p.statusCode === 0).length
      + arriving.filter((p) => p.position === "G").length - leaving.filter((p) => p.position === "G").length;
    if (goalies < 2) {
      const text = `The ${d.teams[side.club]} would be left with ${goalies} NHL goalie${goalies === 1 ? "" : "s"}.`;
      if (side.club === cpu) refuse(text); else warnings.push(text);
    }
    for (const p of side.players) {
      const code = clauseNow(p);
      if (code === 4 || code === 3) {
        if (waives(p, d, side.club, other.club)) warnings.push(`${p.name} has an ${CLAUSES[code]} and agrees to go to the ${d.teams[other.club]}.`);
        else refuse(`${p.name} has an ${CLAUSES[code]} and refuses to go to the ${d.teams[other.club]}.`);
      }
      else if (code) warnings.push(`${p.name} has an ${CLAUSES[code]} covering ${p.file.clauseTeams[0] ?? 0} clubs. The save does not show which ones.`);
    }
  }
  const injured = mine.players.filter((p) => p.injury);
  if (injured.length) warnings.push(`${injured.map((p) => p.name).join(", ")} ${injured.length > 1 ? "are" : "is"} injured.`);

  let outcome: Verdict["outcome"];
  if (!incoming.length || !outgoing.length) {
    outcome = "decline";
    reasons.push("Add at least one asset on each side.");
  } else if (receives >= gives * 0.98) {
    outcome = "accept";
    reasons.push(receives > gives * 1.2 ? `The ${name} would take this at once. You are giving up a lot.` : `The ${name} like the value.`);
  } else if (receives >= gives * 0.85) {
    outcome = "close";
    reasons.push(`The ${name} want a little more. The gap is ${(gives - receives).toFixed(1)} points.`);
  } else {
    outcome = "decline";
    reasons.push(receives < gives * 0.5 ? `The ${name} are not interested. The gap in value is far too large.`
      : `The ${name} feel they give up too much. The gap is ${(gives - receives).toFixed(1)} points.`);
  }
  if (blocked) outcome = "decline";
  return { outcome, receives, gives, reasons, warnings, incoming, outgoing };
}

/** The cheapest single asset or pair from your club that turns a no into a yes. */
export function sweetener(d: League, mine: Side, theirs: Side): { players: Player[]; picks: Pick[] } | null {
  if (!theirs.players.length && !theirs.picks.length) return null;
  const first = d.overview.year ?? 0;
  type Asset = { player?: Player; pick?: Pick; cost: number };
  const assets: Asset[] = [
    ...signedBy(d, mine.club).filter((p) => !mine.players.includes(p) && !clauseNow(p) && !p.injury)
      .map((player) => ({ player, cost: playerValue(player, d) ?? 0 })),
    ...d.office.picks.filter((p) => p.owner === mine.club && !mine.picks.some((m) => m.row === p.row))
      .map((pick) => ({ pick, cost: pickValue(pick, first) })),
  ].filter((a) => a.cost > 0).sort((a, b) => a.cost - b.cost);
  const attempt = (extra: Asset[]) => {
    const players = extra.flatMap((a) => a.player ?? []), picks = extra.flatMap((a) => a.pick ?? []);
    return judge(d, { ...mine, players: [...mine.players, ...players], picks: [...mine.picks, ...picks] }, theirs).outcome === "accept"
      ? { players, picks } : null;
  };
  let best: { cost: number; found: { players: Player[]; picks: Pick[] } } | null = null;
  for (const a of assets) {
    const found = attempt([a]);
    if (found) { best = { cost: a.cost, found }; break; }
  }
  const now = judge(d, mine, theirs), gap = now.gives * 0.98 - now.receives;
  let checks = 0;
  for (let i = 0; i < assets.length; i++)
    for (let j = i + 1; j < assets.length; j++) {
      const cost = assets[i].cost + assets[j].cost;
      if (cost < gap * 0.6) continue;
      if ((best && cost >= best.cost) || checks > 400) break;
      checks++;
      const found = attempt([assets[i], assets[j]]);
      if (found) { best = { cost, found }; break; }
    }
  return best?.found ?? null;
}

/** One fair return per club for the assets you want to move, best value first. */
export function findOffers(d: League, mine: Side, clubs: number[]) {
  const offers = clubs.filter((club) => club !== mine.club).flatMap((club) => {
    const found = signedBy(d, club)
      .filter((p) => p.team === club && ![3, 4].includes(clauseNow(p)) && !p.injury && !mine.players.includes(p))
      .map((player) => ({ player, verdict: judge(d, mine, { club, players: [player], picks: [] }) }))
      .filter((o) => o.verdict.outcome === "accept" && o.verdict.gives >= o.verdict.receives * 0.7)
      .sort((a, b) => b.verdict.gives - a.verdict.gives)[0];
    return found ? [{ club, ...found }] : [];
  });
  return offers.sort((a, b) => b.verdict.gives - a.verdict.gives);
}

/* Extension talks ------------------------------------------------------- */
export type Offer = { salary: number; term: number; clauses: number[] };
const CLAUSE_CREDIT = [0, 0.012, 0.035, 0.025, 0.04];
const step = (value: number) => Math.ceil(value / 5000) * 5000;

export const canExtend = (p: Player) => p.statusCode === 0 && p.term === 1 && !p.file.extension;

export function ask(p: Player, d: League) {
  if (p.file.ask) return { ...p.file.ask, stored: true };
  const years = ageOn(p, d) ?? 27;
  return { salary: marketSalary(p), term: years >= 35 ? 1 : years >= 32 ? 3 : years >= 24 ? 5 : 3, stored: false };
}

/** The lowest salary the player signs for with this term and these clauses. */
export function requiredSalary(p: Player, d: League, offer: Terms) {
  const wants = ask(p, d), mood = p.file.morale?.overall ?? 60;
  const morale = Math.max(-0.08, Math.min(0.08, (60 - mood) / 250));
  const length = Math.abs(offer.term - wants.term) * 0.015;
  const credit = offer.clauses.slice(0, offer.term).reduce((n, code) => n + (CLAUSE_CREDIT[code] ?? 0), 0) / offer.term;
  return Math.max(step(wants.salary * (0.95 + morale + length - credit)), d.overview.minimum ?? 0);
}
type Terms = { term: number; clauses: number[] };

export function answer(p: Player, d: League, offer: Offer) {
  const required = requiredSalary(p, d, offer), wants = ask(p, d), ratio = offer.salary / required;
  const mood = p.file.morale;
  const first = p.name.split(" ")[0];
  const counter: Offer = { salary: required, term: offer.term, clauses: offer.clauses };
  if (ratio >= 1)
    return { outcome: "accept" as const, required, counter: null, cost: 0,
      line: (mood?.management ?? 60) >= 75 ? "I like where this club is going. Let's get it signed." : "That works for me. We have a deal." };
  if (ratio >= 0.93)
    return { outcome: "close" as const, required, counter, cost: 1,
      line: Math.abs(offer.term - wants.term) >= 2 ? `The money is close, but I was hoping for ${wants.term} year${wants.term === 1 ? "" : "s"}.` : "We're close. Come up a little and I'll sign." };
  if (ratio >= 0.78)
    return { outcome: "low" as const, required, counter, cost: 1,
      line: (mood?.team ?? 60) < 50 ? "The team is struggling. You'll need to do better than that to keep me." : "That's below what I think I'm worth." };
  return { outcome: "insulted" as const, required, counter: null, cost: 2,
    line: `${first} ends the meeting. The offer was far below the asking price.` };
}

/* Lineup ---------------------------------------------------------------- */
export type Unit = { title: string; rows: { label: string; slots: string[] }[] };
const rows = (count: number, label: string, make: (n: number) => string[]) =>
  Array.from({ length: count }, (_, i) => ({ label: count > 1 ? `${label} ${i + 1}` : label, slots: make(i + 1) }));
export const UNITS: Unit[] = [
  { title: "Even strength", rows: [
    ...rows(4, "Line", (n) => [`l${n}lw`, `l${n}c`, `l${n}rw`]),
    ...rows(3, "Pair", (n) => [`l${n}ld`, `l${n}rd`]),
    { label: "Goalies", slots: ["g1", "g2"] }] },
  { title: "Power play", rows: [
    ...rows(2, "5 on 4", (n) => ["lw", "c", "rw", "ld", "rd"].map((s) => `pp_${n}${s}`)),
    ...rows(2, "4 on 3", (n) => ["lw", "c", "ld", "rd"].map((s) => `pp4_${n}${s}`))] },
  { title: "Penalty kill", rows: [
    ...rows(3, "4 on 5", (n) => ["lw", "c", "ld", "rd"].map((s) => `pk4_${n}${s}`)),
    ...rows(3, "3 on 5", (n) => ["c", "ld", "rd"].map((s) => `pk3_${n}${s}`))] },
  { title: "4 on 4 and 3 on 3", rows: [
    ...rows(3, "4 on 4", (n) => ["lw", "c", "ld", "rd"].map((s) => `ev4_${n}${s}`)),
    ...rows(3, "3 on 3", (n) => ["c", "ld", "rd"].map((s) => `ev3_${n}${s}`))] },
  { title: "Shootout and extra attackers", rows: [
    { label: "Shootout", slots: ["s1", "s2", "s3", "s4", "s5"] }, { label: "Extra attackers", slots: ["x1", "x2"] }] },
];
export const slotName = (slot: string) => {
  const place = slot.match(/(lw|rw|ld|rd|c)$/)?.[1];
  return place ? place.toUpperCase() : slot.startsWith("g") ? (slot === "g1" ? "Starter" : "Backup")
    : slot.startsWith("s") ? "Shooter " + slot[1] : "Attacker " + slot.slice(1);
};

export function savedLines(d: League, team: number) {
  const slots: Record<string, number> = {};
  for (const row of d.office.lines) if (row.team === team) for (const slot of row.slots) slots[slot] = row.playerId;
  return slots;
}
