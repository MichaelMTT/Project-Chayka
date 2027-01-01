import {
  ageOf,
  clamp,
  clubOf,
  daysBetween,
  group,
  hit,
  overall,
  quality,
  roll,
  shortDate,
  tell,
} from "./core.mts";
import { roleAdjustment } from "./roleTrust.mts";
import { worth } from "./create.mts";
import { form, service, titles, trait } from "./form.mts";
import { outcome, pointsOf } from "./eras.mts";
import { friendsOf, minds, settleTrades } from "./friends.mts";
import { costs, leadersOf, leadOf, still, type Letters } from "./leaders.mts";
import { activeMentor } from "./mentors.mts";
import { letDown, promiseHelp } from "./promises.mts";
import type { League, Player } from "./types.mts";
import { rated } from "./scale.mts";

/** `help` says what the club can do about a complaint, `note` what it is based on. */
export type Reason = { label: string; by: number; help?: string; note?: string };
export const moraleOf = (p: Player) => Math.round(p.morale ?? 60);
export const moodText = (v: number) =>
  v >= 75 ? "Very happy" : v >= 60 ? "Happy" : v >= 45 ? "Content" : v >= 33 ? "Unhappy" : "Angry";

/** What a player cares about most. Fixed for each player, invented and not saved. */
export type Nature =
  "Ambitious" | "Competitive" | "Loyal" | "Easy-going" | "Hot-headed" | "Balanced";
export const natures: Record<Nature, string> = {
  Ambitious: "Cares most about ice time and the role.",
  Competitive: "Cares most about winning.",
  Loyal: "Values a home and years with one club.",
  "Easy-going": "Takes setbacks lightly.",
  "Hot-headed": "Feels everything more strongly.",
  Balanced: "Weighs everything about the same.",
};
const byNature: Nature[] = [
  "Ambitious",
  "Competitive",
  "Loyal",
  "Easy-going",
  "Hot-headed",
  "Balanced",
];
export const natureOf = (p: Player) => byNature[Math.floor(trait(p.id, 95) * byNature.length)];
/** What a reason is about, so that each player can weigh it differently */
type About = "role" | "club" | "home" | "other";
const weight = (nature: Nature, about: About, by: number) =>
  nature === "Hot-headed"
    ? 1.3
    : nature === "Easy-going" && by < 0
      ? 0.6
      : (nature === "Ambitious" && about === "role") ||
          (nature === "Competitive" && about === "club") ||
          (nature === "Loyal" && about === "home")
        ? 1.5
        : 1;

/** Club games a role is judged by. With fewer since the last check, the one before counts too. */
const ENOUGH = 5;
const place = (p: Player) => p.status + " " + p.clubId;
/** The start of the season, for players nothing is remembered about yet */
const opening = (p: Player) => ({ date: "", at: place(p), gp: 0, toi: 0 });
/** Remembers where games and ice time stand, so a role can be judged by what happened since. */
export function markRole(l: League, p: Player, only = false) {
  const s = l.stats[p.id];
  const mark = { date: l.date, at: place(p), gp: s?.gp ?? 0, toi: Math.round(s?.toi ?? 0) };
  p.marks = only ? [mark] : [...(p.marks ?? [opening(p)]).slice(-3), mark];
}
/** Games and ice time lately, or null when it is too early to tell. `dates` are the club's games. */
function lately(l: League, p: Player, dates: string[]) {
  const s = l.stats[p.id];
  // Without marks the season counts from its start: a new career, or one from before they existed.
  const marks = p.marks ?? [opening(p)];
  for (const m of [...marks].reverse()) {
    if (m.at !== place(p)) return null;
    const club = dates.filter((d) => d >= m.date).length;
    if (club < ENOUGH) continue;
    // A mark from last season says nothing about this one, which starts at 0.
    const old = m.date <= dates[0];
    return {
      club,
      gp: (s?.gp ?? 0) - (old ? 0 : m.gp),
      toi: (s?.toi ?? 0) - (old ? 0 : m.toi),
    };
  }
  return null;
}

/** Things that are the same for a whole club, worked out once for everyone in it */
type Around = {
  place: number;
  /** Would be in the playoffs if the season ended today */
  inside: boolean;
  played: number;
  /** Games won in a row, or lost in a row below 0 */
  streak: number;
  coach: number;
  order: Map<string, number>;
  time: Map<string, number>;
  role: Map<string, ReturnType<typeof lately>>;
  missed: number;
  letters: Letters;
  /** How much better or worse than usual the club is led */
  lead: number;
  /** For close teammates of a leader who sits out while healthy: that leader */
  benched: Map<string, Player>;
};
function around(l: League, clubId: string): Around {
  const pts = new Map(l.clubs.map((c) => [c.id, 0]));
  const dates: string[] = [],
    results: [string, boolean][] = [];
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    if (g.home === clubId || g.away === clubId) dates.push(g.date);
    const [h, a] = g.result.score;
    if (g.home === clubId || g.away === clubId)
      results.push([g.date, h > a === (g.home === clubId)]);
    const { finish } = g.result;
    pts.set(g.home, pts.get(g.home)! + pointsOf[outcome(l.config, h, a, finish)]);
    pts.set(g.away, pts.get(g.away)! + pointsOf[outcome(l.config, a, h, finish)]);
  }
  const mine = pts.get(clubId)!;
  const ahead = [...pts.values()].filter((v) => v > mine).length;
  dates.sort();
  let streak = 0;
  for (const [, won] of results.sort(([x], [y]) => (x < y ? 1 : -1))) {
    if (streak && won !== streak > 0) break;
    streak += won ? 1 : -1;
  }
  const order = new Map<string, number>(),
    time = new Map<string, number>();
  const own = Object.values(l.players).filter(
    (p) => p.clubId === clubId && (p.status === "club" || p.status === "minors"),
  );
  const role = new Map(own.map((p) => [p.id, lately(l, p, dates)]));
  for (const kind of ["C", "W", "D", "G"]) {
    const list = own.filter((p) => group(p.position) === kind);
    const rank = (into: Map<string, number>, value: (p: Player) => number) =>
      [...list].sort((a, b) => value(b) - value(a)).forEach((p, i) => into.set(p.id, i));
    rank(order, overall);
    // Ice time a game, so nobody drops for missing some. Goalies share the games instead.
    rank(time, (p) => {
      const r = role.get(p.id);
      return r ? r.toi / Math.max(1, kind === "G" ? r.club : r.gp) : 0;
    });
  }
  // Seasons in a row without a playoff place, from the final tables
  let missed = 0;
  for (const h of l.history) {
    const at = h.standings.findIndex((r) => r.clubId === clubId);
    if (at < l.config.playoffClubs) break;
    missed++;
  }
  const letters = leadersOf(l, clubOf(l, clubId)),
    benched = new Map<string, Player>();
  const out = [letters.captain, ...letters.alternates]
    .map((id) => l.players[id ?? ""])
    .filter((p) => p && sitsOut(p, order.get(p.id) ?? 0, role.get(p.id) ?? null));
  if (out.length)
    for (const [id, close] of friendsOf(l, clubId)) {
      const leader = out.find((p) => close.some((f) => f.id === p.id));
      if (leader) benched.set(id, leader);
    }
  return {
    place: ahead / Math.max(1, l.clubs.length - 1),
    inside: dates.length >= 20 && ahead < l.config.playoffClubs,
    played: dates.length,
    streak,
    coach: l.staff.find((s) => s.clubId === clubId && s.role === "Head coach")?.rating ?? 45,
    order,
    time,
    role,
    missed,
    letters,
    benched,
    lead: leadOf(l, clubOf(l, clubId)),
  };
}
/** Whether a club has been out of the playoffs for years and is not heading there now */
const noHope = (a: Around) => a.missed >= 2 && !a.inside;
export const outOfIt = (l: League, clubId: string) => noHope(around(l, clubId));
const spots = { C: 4, W: 8, D: 6, G: 2 } as const;
const top = { C: 2, W: 4, D: 2, G: 1 } as const;
/** From this many wins or losses in a row on, everyone notices */
const STREAK = 4;
const SITS = "Hardly plays";
/** Good enough for the lineup and healthy, but left out of most games. Goalies share theirs. */
const sitsOut = (p: Player, should: number, role: ReturnType<typeof lately>) =>
  !!role &&
  !p.injury &&
  !p.suspension &&
  p.status === "club" &&
  p.position !== "G" &&
  should < spots[group(p.position)] &&
  role.gp / role.club < 0.5;
const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
const plural = { C: "centres", W: "wingers", D: "defensemen", G: "goalies" } as const;
/** Share of the gloom about losing that leaders carry, and what they mean to young players */
const STEADY = 0.5,
  YOUNG = 10;
/** Where morale would be without any reason */
const USUAL = 51;
/** Under this, a regular may ask for a trade, and from `stays` on the request is dropped */
const limits = { asks: 16, stays: 42 } as const;
/** Why a player feels this way. The points, added to USUAL, are where morale is heading. */
export function moraleReasons(l: League, p: Player, a = p.clubId ? around(l, p.clubId) : null) {
  const out: Reason[] = [];
  const nature = natureOf(p);
  const add = (
    label: string,
    points: number,
    help?: string,
    about: About | "usage" = "other",
    note?: string,
  ) => {
    const adjustment = about === "usage" && points < 0 ? roleAdjustment(l, p) : 0;
    const by =
      Math.round(points * weight(nature, about === "usage" ? "role" : about, points)) + adjustment;
    if (adjustment && p.clubId === l.user)
      note = [
        note,
        adjustment < 0
          ? "Recent deployment has worn down patience with this role."
          : "Recent deployment has softened this concern.",
      ]
        .filter(Boolean)
        .join(" ");
    if (by) out.push({ label, by, ...(by < 0 && help && { help }), ...(note && { note }) });
  };
  if (!a || !p.clubId) return out;
  const kind = group(p.position),
    age = ageOf(l, p),
    club = clubOf(l, p.clubId);
  if (a.played >= 10)
    add(
      a.place < 0.5 ? "The club is winning" : "The club is losing",
      (0.5 - a.place) * 50,
      "Win more games.",
      "club",
    );
  if (Math.abs(a.streak) >= STREAK)
    add(
      a.streak > 0 ? `${a.streak} wins in a row` : `${-a.streak} losses in a row`,
      Math.sign(a.streak) * Math.min(12, Math.abs(a.streak) + 2),
      "Win the next game.",
      "club",
    );
  // Good leaders carry part of what losing does to a room. Without them it weighs more.
  const down = out.reduce((n, r) => n + Math.min(0, r.by), 0);
  const listen = "Give the letters to stronger leaders.";
  add(
    a.lead > 0 ? "The leaders keep the room together" : "Nobody keeps the room together",
    -down * STEADY * a.lead,
    listen,
  );
  if (age <= 22)
    add(a.lead > 0 ? "Learns from the leaders" : "Misses strong leaders", YOUNG * a.lead, listen);
  const mentor = activeMentor(l, p);
  if (mentor) out.push({ label: `Learns from ${mentor.name}`, by: 4 });
  if (a.letters.captain === p.id) add("Wears the C", 5, "", "role");
  else if (a.letters.alternates.includes(p.id)) add("Wears an A", 2, "", "role");
  add(
    "Lost the captaincy",
    -costs.lost * still(l, club.leaders?.lost?.[p.id]),
    "Time heals this.",
    "role",
  );
  // Each trade counts once for a player, so whoever minds it already does not miss the captain too.
  const { left } = club.leaders ?? {},
    felt = new Map<string, number>(),
    // Selling is the same complaint again for a veteran who already sees no chance to win here.
    hopeless = age >= 30 && noHope(a) && !titles(l, p);
  let counted = false;
  for (const t of club.trades ?? []) {
    const f = t.by[p.id];
    // A friend who came back is not missed.
    if (!f || (f.why !== "buying" && l.players[f.id]?.clubId === club.id)) continue;
    const name = l.players[f.id]?.name ?? "a friend",
      label =
        f.why === "friend"
          ? `Misses ${name}`
          : f.why === "selling"
            ? "Thinks the club is selling"
            : f.why === "buying"
              ? "Likes that the club is buying"
              : `Questions the trade of ${name}`;
    if (left && f.why !== "buying" && t.sent.includes(left.id)) counted = true;
    if (f.why === "selling" && hopeless) continue;
    felt.set(label, clamp((felt.get(label) ?? 0) + minds[f.why] * still(l, t.date), -12, 12));
  }
  for (const [label, points] of felt)
    add(
      label,
      -points,
      "Time heals this.",
      label.startsWith("Misses") ? "home" : label.startsWith("Questions") ? "other" : "club",
    );
  const leader = a.benched.get(p.id);
  if (leader) add(`Wants ${leader.name} back in the lineup`, -4, `Play ${leader.name}.`);
  if (left && left.id !== p.id && !counted)
    add("The captain is gone", -costs.left * still(l, left.date), "Time heals this.");
  const should = a.order.get(p.id) ?? 0,
    does = a.time.get(p.id) ?? 0,
    role = a.role.get(p.id);
  if (p.status === "minors") {
    if (should < spots[kind])
      add("Belongs in the NHL lineup, not with the affiliate", -32, "Call the player up.", "role");
    else if (age >= 26) add("Stuck with the affiliate", -12, "Call the player up.", "role");
  } else if (role && !p.injury && !p.suspension) {
    if (sitsOut(p, should, role)) add(SITS, -30, "Put the player in the lineup.", "usage");
    else if (should < top[kind] && does >= top[kind] * 2)
      add(
        kind === "G"
          ? "Disagrees with the coach about starts"
          : "Disagrees with the coach about ice time",
        -20,
        kind === "G" ? "Give the goalie more starts." : "Move the player to a higher line or pair.",
        "usage",
        (kind === "G"
          ? `Played ${role.gp} of the last ${role.club} games.`
          : `${Math.round(role.toi / 60 / Math.max(1, role.gp))} minutes a game lately, ${nth(does + 1)} among the club's ${plural[kind]}.`) +
          ` Rated ${should ? nth(should + 1) + " best" : "the best"}.`,
      );
    else if (does < top[kind]) add("Has a big role", 12, "", "role");
    else if (does < should - 1) add("Plays more than expected", 9, "", "role");
  }
  if (p.contract && !p.contract.entry) {
    const fair = hit(p) / worth(quality(p), l.config);
    // Only when something can be done: talks open in the last season, and a signed extension settles it.
    if (fair < 0.55 && quality(p) >= rated.good && p.contract.years === 1 && !p.contract.next)
      add("Feels underpaid", -14, "Offer a new contract.");
    else if (fair > 1.15) add("Well paid", 6);
  }
  if (p.home === p.clubId) add("Plays for his home club", 9, "", "home");
  if (service(p) >= 5) add("Settled with the club", 6, "", "home");
  if (hopeless)
    add(
      "Wants a chance to win",
      -9 - Math.min(3, a.missed) * 3,
      "Get into a playoff place.",
      "club",
    );
  else if (age >= 30 && a.missed < 2 && !titles(l, p)) {
    if (club.plan === "Contending") add("Has a chance to win", 8, "", "club");
  }
  add(
    a.coach >= 60 ? "Likes the coaching" : "Doubts the coaching",
    (a.coach - 62) * 0.3,
    "Hire a better head coach.",
  );
  const shape = form(l, p);
  if (Math.abs(shape) > 0.8)
    add(
      shape > 0 ? "Having a strong season" : "Having a poor season",
      shape * 7,
      kind === "G"
        ? "Improve the defence in front of the goal."
        : does < top[kind]
          ? "Try other linemates."
          : "Give the player more ice time or better linemates.",
    );
  if (p.promise?.warned) add("Waits for what you promised", -8, promiseHelp(p.promise));
  if (letDown(l, p, p.clubId)) add("The club broke a promise", -14);
  const until = l.talks[p.id]?.until ?? "";
  if (until > l.date)
    add("Contract talks broke down", -12, `Talks can start again after ${shortDate(until)}.`);
  return out;
}
/** Where morale is heading while these reasons last */
export const moraleGoal = (reasons: Reason[]) =>
  clamp(USUAL + reasons.reduce((n, r) => n + r.by, 0), 5, 98);
/** The strongest complaint and what helps, as text */
function complaint(reasons: Reason[]) {
  const worst = [...reasons].sort((a, b) => a.by - b.by)[0];
  if (!worst || worst.by >= 0)
    return { why: "Unhappy with the club", text: "Unhappy with the club." };
  return {
    why: worst.label,
    text: [worst.label + ".", worst.note, worst.help].filter(Boolean).join(" "),
  };
}
/** Runs every Monday. In a month, morale moves about two thirds of the way to where the reasons point. */
export function settleMorale(l: League) {
  settleTrades(l);
  const clubs = new Map(l.clubs.map((c) => [c.id, around(l, c.id)]));
  for (const p of Object.values(l.players)) {
    if (p.status !== "club" && p.status !== "minors") {
      delete p.marks;
      continue;
    }
    const reasons = moraleReasons(l, p, clubs.get(p.clubId!));
    const last = p.marks?.at(-1),
      sits = reasons.some((r) => r.label === SITS),
      // Being left out hurts at once, and the user hears about it the first time.
      news = sits && !last?.sits;
    // After the season the last weeks keep counting until camp.
    if (l.phase === "Regular season") {
      markRole(l, p);
      if (sits) p.marks!.at(-1)!.sits = true;
    }
    const days = last?.date ? clamp(daysBetween(last.date, l.date), 1, 31) : 7,
      month = days / 30;
    const now = (p.morale ?? 60) - (news ? 6 : 0);
    p.morale = Math.round((now + (moraleGoal(reasons) - now) * (1 - 0.35 ** month)) * 10) / 10;
    const { why, text } = complaint(reasons);
    if (p.request) {
      if (p.morale < limits.stays) continue;
      delete p.request;
      if (p.clubId === l.user)
        tell(l, "Club", `${p.name} wants to stay`, "The trade request is withdrawn.", p.id);
    } else if (
      p.morale < limits.asks &&
      quality(p) >= rated.regular &&
      p.contract &&
      roll(l) < 1 - 0.7 ** month
    ) {
      p.request = { date: l.date, reason: why };
      if (p.clubId === l.user)
        tell(
          l,
          "Trade",
          `${p.name} asks for a trade`,
          `${text} The player will not discuss a new contract while this stands, and clubs know they can offer less.`,
          p.id,
        );
      else if (quality(p) >= rated.star)
        tell(
          l,
          "Trade",
          `${p.name} asks ${clubOf(l, p.clubId).short} for a trade`,
          `${why}.`,
          p.id,
        );
    } else if (
      p.clubId === l.user &&
      quality(p) >= rated.regular &&
      (news || (p.morale < 40 && now >= 40))
    )
      tell(l, "Club", `${p.name} is unhappy`, text, p.id);
  }
}
/** A change of scene settles most complaints. */
export function newStart(p: Player) {
  p.morale = Math.max(62, p.morale ?? 60);
  // What happened elsewhere does not count here.
  p.marks = [];
  delete p.usageTrust;
  delete p.promise;
  delete p.plan;
  delete p.request;
}
