import type { MatchReport, MatchSetup, SimulationEngine } from "../engine/contract.mts";
import { affiliateSetup, fileAffiliate, scheduleAffiliates } from "./affiliate.mts";
import { settleConditions } from "./conditions.mts";
import { learnTogether, serveSuspensions } from "./condition.mts";
import {
  addDays,
  ageOf,
  available,
  between,
  clamp,
  clubName,
  clubOf,
  group,
  healthy,
  hit,
  money,
  logMove,
  overall,
  pick,
  roll,
  roster,
  tell,
} from "./core.mts";
import {
  makeClass,
  makePicks,
  makePlayer,
  makeSchedule,
  makeStaff,
  seasonDates,
  worth,
} from "./create.mts";
import { repairLines, setupFor } from "./lines.mts";
import {
  asks,
  buyOut,
  clubsShop,
  entryDeal,
  incomingOffer,
  buried,
  payroll,
  release,
  restricted,
  settleWaivers,
  sign,
  toMinors,
} from "./market.mts";
import { conferenceOf, fileGame, points, savePct, standings } from "./records.mts";
import { restrictedDay } from "./restricted.mts";
import { onClock, openDraft, prospects, runDraft, scoutDay } from "./scouting.mts";
import type { Focus, Game, League, Player, Position, Ratings, Series, Staff } from "./types.mts";

export const gamesOn = (l: League, date: string) => l.schedule.filter((g) => g.date === date);
export const userGame = (l: League) =>
  l.schedule.find((g) => g.date === l.date && !g.result && [g.home, g.away].includes(l.user));
export const nextUserGame = (l: League) =>
  l.schedule.find((g) => !g.result && [g.home, g.away].includes(l.user));

/** Something the user has to settle before the calendar can move. */
export function blocker(l: League): { text: string; page: string } | null {
  if (l.draft && onClock(l))
    return {
      text:
        onClock(l)!.clubId === l.user
          ? "You are on the clock at the draft."
          : "The draft is under way.",
      page: "Scouting",
    };
  if (!userGame(l)) return null;
  const cap = payroll(l, l.user);
  if (cap.count > l.config.roster)
    return {
      text: `Your roster has ${cap.count} players. The limit is ${l.config.roster}.`,
      page: "Roster",
    };
  if (cap.space < 0) return { text: "You are over the salary cap.", page: "Contracts" };
  if (!repairLines(l, clubOf(l, l.user)).lines)
    return { text: "You need 18 skaters and 2 goalies who can play.", page: "Roster" };
  return null;
}
const trainer = (l: League, clubId: string | null) =>
  l.staff.find((s) => s.clubId === clubId && s.role === "Trainer")?.rating ?? 45;
export function recordGame(l: League, game: Game, r: MatchReport, setup?: MatchSetup) {
  const { user } = l;
  fileGame(l, game, r, (days) => addDays(l.date, days), setup);
  if (setup) learnTogether(l, setup);
  for (const id of serveSuspensions(l, game, r)) {
    const p = l.players[id],
      s = p.suspension!;
    logMove(
      l,
      "Suspension",
      `${p.name}, ${s.games} game${s.games > 1 ? "s" : ""} for ${s.reason.toLowerCase()}`,
      p.clubId!,
    );
    if (p.clubId === user)
      tell(l, "Club", `${p.name} is suspended`, `${s.reason}. Out for ${s.games} games.`, id);
  }
  for (const x of r.injuries) {
    const p = l.players[x.player];
    if (!l.config.injuries || !p?.injury) continue;
    const days = Math.max(1, Math.round(x.days * (1.2 - trainer(l, p.clubId) / 250)));
    p.injury.until = addDays(l.date, days);
    if (p.clubId === user)
      tell(l, "Injury", `${p.name} is hurt`, `${x.description}. Out about ${days} days.`, p.id);
  }
  if (game.series) settleSeries(l, game);
  l.engine = r.engine.id;
}
/** Files a game the user watched. */
export function recordWatched(
  l: League,
  gameId: string,
  r: MatchReport,
  setup?: MatchSetup,
): League {
  const n = structuredClone(l);
  const game = n.schedule.find((g) => g.id === gameId);
  if (!game) throw Error("That game is not on the schedule.");
  recordGame(n, game, r, setup);
  return n;
}

export type Target = "day" | "game" | "week" | "month" | "phase";
export async function advance(
  l: League,
  engine: SimulationEngine,
  target: Target,
  progress?: (l: League) => void,
  stopped: () => boolean = () => false,
  played?: Played,
): Promise<{ league: League; note: string }> {
  const n = structuredClone(l);
  if (n.engine && n.engine !== engine.info.id)
    logMove(n, "Engine", `Games now run on ${engine.info.name}`);
  const start = n.date,
    phase = n.phase;
  const end = target === "week" ? addDays(start, 7) : target === "month" ? addDays(start, 30) : "";
  let note = "",
    drawn = performance.now();
  for (let i = 0; i < 400; i++) {
    const stop = blocker(n);
    if (stop) {
      note = stop.text;
      break;
    }
    // Going to the next game must not play today's without the user.
    if (target === "game" && userGame(n)) break;
    await playGames(n, engine, played);
    nextDay(n);
    progress?.(n);
    if (
      target === "day" ||
      (end && n.date >= end) ||
      (target === "phase" && n.phase !== phase) ||
      (target === "game" && userGame(n)) ||
      stopped()
    )
      break;
    if (target === "game" && n.phase !== phase) break;
    // Let the page draw. Timers are slow, so not after every day.
    if (performance.now() - drawn > 60) {
      await new Promise((done) => setTimeout(done));
      drawn = performance.now();
    }
  }
  return { league: n, note };
}
/** Called for each of the user's games, so the interface can keep what a replay needs. */
export type Played = (l: League, game: Game, setup: MatchSetup, report: MatchReport) => void;
export async function playGames(l: League, engine: SimulationEngine, played?: Played) {
  // Nobody plays twice in a day, so the games can run side by side. They are filed in order.
  const today = gamesOn(l, l.date).filter((g) => !g.result);
  const setups = today.map((g) => {
    for (const id of [g.home, g.away]) if (id !== l.user) fitCap(l, id, (p) => waive(l, p));
    return setupFor(l, g);
  });
  const farm = l.affiliate.schedule.filter((g) => g.date === l.date && !g.score);
  const [reports, farmReports] = await Promise.all([
    Promise.all(setups.map((s) => engine.result(s))),
    Promise.all(farm.map((g) => engine.result(affiliateSetup(l, g)))),
  ]);
  farm.forEach((g, i) => fileAffiliate(l, g, farmReports[i]));
  today.forEach((g, i) => {
    recordGame(l, g, reports[i], setups[i]);
    if ([g.home, g.away].includes(l.user)) played?.(l, g, setups[i], reports[i]);
  });
}
function nextDay(l: League) {
  l.date = addDays(l.date, 1);
  const dates = seasonDates(l.season);
  const { date } = l;
  for (const p of Object.values(l.players))
    if (p.injury && p.injury.until <= date) {
      if (p.clubId === l.user)
        tell(
          l,
          "Injury",
          `${p.name} is healthy`,
          `Recovered from: ${p.injury.description.toLowerCase()}.`,
          p.id,
        );
      p.injury = null;
    }
  settleWaivers(
    l,
    standings(l)
      .map((r) => r.clubId)
      .reverse(),
  );
  l.offers = l.offers.filter((o) => o.date > addDays(date, -7));
  scoutDay(l);
  const share = growthDays(l.season)[date];
  if (share) growthDay(l, share);
  if (l.phase === "Regular season") {
    if (date <= dates.deadline && roll(l) < 0.05) incomingOffer(l);
    if (roll(l) < 0.25) clubsShop(l, 3);
    if (date === dates.deadline && l.config.tradeDeadline)
      tell(l, "League", "Trade deadline", "Trades close at the end of today.");
    if (date >= dates.playoffs && l.schedule.every((g) => g.result)) openPlayoffs(l);
  } else if (l.phase === "Playoffs") scheduleSeries(l);
  if (l.phase === "Draft" && date === dates.draft) openDraft(l);
  if (date === addDays(dates.market, -2) && l.phase === "Draft") keepOwn(l);
  if (date === dates.market && l.phase === "Draft") openMarket(l);
  if (l.phase === "Free agency") {
    restrictedDay(l);
    clubsShop(l, date < addDays(dates.market, 10) ? l.clubs.length : 4);
    if (roll(l) < 0.05) incomingOffer(l);
    if (date === dates.camp) openCamp(l);
  } else if (l.phase === "Training camp" && date === dates.open) {
    l.phase = "Regular season";
    tell(l, "League", "Opening night", `The ${l.season} season starts today.`);
  }
  // Relief for a long injury ends before the player is back, often on a day the club does not play.
  if (l.phase === "Regular season" || l.phase === "Playoffs")
    for (const { id } of l.clubs)
      if (id !== l.user && payroll(l, id).space < 0) fitCap(l, id, (p) => waive(l, p));
}

// Playoffs
const pairUp = (l: League, round: number, seeds: string[], conference: string) => {
  for (let i = 0; i < seeds.length / 2; i++)
    l.series.push({
      id: `${l.season}-r${round}-${conference}-${i}`,
      round,
      clubs: [seeds[i], seeds[seeds.length - 1 - i]],
      wins: [0, 0],
      conference,
    });
};
function openPlayoffs(l: League) {
  l.phase = "Playoffs";
  for (const name of new Set(l.clubs.map((c) => c.conference)))
    pairUp(
      l,
      1,
      conferenceOf(l, name)
        .slice(0, l.config.playoffClubs / 2)
        .map((r) => r.clubId),
      name,
    );
  settleConditions(l, "playoffs");
  const mine = l.series.find((s) => s.clubs.includes(l.user));
  tell(
    l,
    "League",
    "The playoffs are set",
    mine
      ? `You play ${clubName(
          clubOf(
            l,
            mine.clubs.find((c) => c !== l.user)!,
          ),
        )} in round 1.`
      : "Your season is over.",
  );
  scheduleSeries(l);
}
const homeIce: Record<number, number[]> = {
  3: [0, 1, 0],
  5: [0, 0, 1, 1, 0],
  7: [0, 0, 1, 1, 0, 1, 0],
};
function scheduleSeries(l: League) {
  for (const s of l.series) {
    if (s.winner || l.schedule.some((g) => g.series === s.id && !g.result)) continue;
    const n = s.wins[0] + s.wins[1];
    const at = homeIce[l.config.bestOf][n];
    l.schedule.push({
      id: `${s.id}-g${n + 1}`,
      series: s.id,
      date: addDays(l.date, n ? 1 : 1 + (l.series.indexOf(s) % 2)),
      home: s.clubs[at],
      away: s.clubs[1 - at],
    });
  }
}
export const roundName = (l: League, round: number) => {
  const total = Math.log2(l.config.playoffClubs);
  return round === total ? "Final" : round === total - 1 ? "Conference finals" : "Round " + round;
};
function settleSeries(l: League, game: Game) {
  const s = l.series.find((x) => x.id === game.series)!;
  const [h, a] = game.result!.score;
  const winner = h > a ? game.home : game.away;
  s.wins[s.clubs.indexOf(winner)]++;
  if (Math.max(...s.wins) <= l.config.bestOf / 2) return;
  s.winner = winner;
  if (s.clubs.includes(l.user))
    tell(
      l,
      "Club",
      winner === l.user ? "Series won" : "Out of the playoffs",
      `${clubName(clubOf(l, winner))} win ${Math.max(...s.wins)}-${Math.min(...s.wins)}.`,
    );
  const current = l.series.filter((x) => x.round === s.round);
  if (current.some((x) => !x.winner)) return;
  const rank = standings(l).map((r) => r.clubId);
  const alive = current.map((x) => x.winner!).sort((x, y) => rank.indexOf(x) - rank.indexOf(y));
  if (alive.length === 1) return closeSeason(l, alive[0], s);
  if (alive.length === 2) return pairUp(l, s.round + 1, alive, "Final");
  for (const name of new Set(l.clubs.map((c) => c.conference)))
    pairUp(
      l,
      s.round + 1,
      alive.filter((id) => clubOf(l, id).conference === name),
      name,
    );
}
function closeSeason(l: League, champion: string, final: Series) {
  settleConditions(l, "season");
  l.phase = "Draft";
  const table = standings(l);
  const lines = Object.entries(l.stats).map(([id, s]) => ({ p: l.players[id], s }));
  const best = (
    name: string,
    name2: string,
    list: typeof lines,
    value: (x: (typeof lines)[number]) => number,
    show: (v: number) => string,
  ) => {
    const top = list.sort((a, b) => value(b) - value(a))[0];
    return top ? [{ name, name2, playerId: top.p.id, value: show(value(top)) }] : [];
  };
  const skaters = lines.filter((x) => x.p.position !== "G");
  const enough = l.config.games * 0.4;
  l.history.unshift({
    year: l.season,
    champion,
    runnerUp: final.clubs.find((c) => c !== champion)!,
    best: { clubId: table[0].clubId, pts: table[0].pts },
    awards: [
      ...best(
        "Scoring champion",
        "points",
        [...skaters],
        (x) => points(x.s),
        (v) => v + " points",
      ),
      ...best(
        "Top goal scorer",
        "goals",
        [...skaters],
        (x) => x.s.g,
        (v) => v + " goals",
      ),
      ...best(
        "Top defender",
        "points by a defender",
        skaters.filter((x) => group(x.p.position) === "D"),
        (x) => points(x.s),
        (v) => v + " points",
      ),
      ...best(
        "Top goalie",
        "save percentage",
        lines.filter((x) => x.p.position === "G" && x.s.gp >= enough),
        (x) => savePct(x.s) ?? 0,
        (v) => v.toFixed(3).slice(1),
      ),
      ...best(
        "Top rookie",
        "points, first season",
        skaters.filter((x) => !x.p.career.length && ageOf(l, x.p) <= 22),
        (x) => points(x.s),
        (v) => v + " points",
      ),
    ],
    standings: table.map(({ clubId, gp, w, l: lost, otl, pts, gf, ga }) => ({
      clubId,
      gp,
      w,
      l: lost,
      otl,
      pts,
      gf,
      ga,
    })),
  });
  tell(
    l,
    "League",
    `${clubName(clubOf(l, champion))} are champions`,
    `They beat ${clubName(clubOf(l, l.history[0].runnerUp))} in the final.`,
  );
  raiseCap(l);
}

// Summer
function keepOwn(l: League) {
  for (const p of Object.values(l.players)) {
    if (!p.clubId || p.clubId === l.user) continue;
    if (p.status === "rights") {
      if (ageOf(l, p) >= 19 || p.potential >= 84) sign(l, p, p.clubId, asks(l, p, p.clubId));
      continue;
    }
    if (p.contract?.years !== 1) continue;
    const ask = asks(l, p, p.clubId);
    const keep =
      p.status === "minors"
        ? ageOf(l, p) < 25
        : restricted(l, p)
          ? 0.8
          : ageOf(l, p) > 34
            ? 0.2
            : 0.55;
    const later = Object.values(l.players)
      .filter((q) => q.clubId === p.clubId && q.contract && q.contract.years > 1)
      .reduce((n, q) => n + hit(q), 0);
    if (roll(l) < Number(keep) && later + ask.salary < l.config.cap * 0.96)
      sign(l, p, p.clubId, ask, true);
  }
}
function openMarket(l: League) {
  // A draft nobody finished is completed by the assistant.
  if (l.draft && onClock(l)) Object.assign(l, runDraft(l, true));
  l.phase = "Free agency";
  for (const p of prospects(l)) {
    p.status = "free";
    delete l.scouting.knowledge[p.id];
  }
  l.draft = null;
  l.scouting.list = [];
  l.picks = l.picks.filter((k) => k.year > l.season + 1);
  l.dead.forEach((d) => d.years--);
  l.dead = l.dead.filter((d) => d.years > 0);
  const left: string[] = [];
  for (const p of Object.values(l.players)) {
    if (p.contract?.retained) {
      p.contract.retained.forEach((r) => r.years--);
      p.contract.retained = p.contract.retained.filter((r) => r.years > 0);
      if (!p.contract.retained.length) delete p.contract.retained;
    }
    if (!p.contract || --p.contract.years > 0) continue;
    if (p.clubId === l.user) left.push(p.name);
    if (restricted(l, p) && (p.clubId === l.user || overall(p) >= 71))
      Object.assign(p, { status: "rights", contract: null });
    else release(p);
  }
  tell(
    l,
    "Contract",
    "Free agency is open",
    left.length
      ? `Your expired contracts: ${left.join(", ")}. You keep the rights to players under 27 until camp.`
      : "None of your contracts expired.",
  );
  for (const s of [...l.staff]) {
    if (!s.clubId || --s.years > 0) continue;
    if (s.clubId === l.user) {
      tell(
        l,
        "Club",
        `${s.name}'s contract is over`,
        `${s.role}. Hire a replacement on the Staff page.`,
      );
      s.clubId = null;
      s.years = 2;
    } else s.years = 1 + Math.floor(roll(l) * 3);
  }
}
function openCamp(l: League) {
  for (const book of [l.stats, l.playoffStats])
    for (const [id, line] of Object.entries(book)) l.players[id]?.career.push(line);
  for (const [id, line] of Object.entries(l.affiliate.stats))
    if (l.players[id]) (l.players[id].minors ??= []).push(line);
  l.stats = {};
  l.playoffStats = {};
  l.series = [];
  l.season++;
  l.phase = "Training camp";
  l.hearings = [];
  l.sheets = [];
  for (const p of Object.values(l.players)) {
    const age = ageOf(l, p),
      ovr = overall(p);
    if (p.status === "rights" && !entryDeal(p)) release(p);
    if (p.status === "rights" && age >= 22) release(p);
    const done =
      p.status === "free" &&
      ((age > 33 && roll(l) < 0.6) || (age > 24 && ovr < 66) || (age > 20 && ovr < 58));
    const old =
      p.status !== "retired" &&
      age >= 36 &&
      (!p.contract || p.contract.years <= 1) &&
      roll(l) < (age - 34) * 0.18;
    if (done || old) {
      if (p.clubId === l.user) tell(l, "Club", `${p.name} retires`, `Aged ${age}.`, p.id);
      if (p.career.length) Object.assign(p, { status: "retired", clubId: null, contract: null });
      else delete l.players[p.id];
    } else if (p.status !== "retired" && p.status !== "pool")
      p.growth.push({ season: l.season, overall: ovr });
  }
  l.picks.push(...makePicks(l, l.season + 3));
  l.scouting.knowledge = {};
  makeClass(l, l.season);
  l.schedule = makeSchedule(
    l,
    l.clubs.map((c) => c.id),
    l.config.games,
    l.season,
  );
  scheduleAffiliates(l);
  for (const club of l.clubs) {
    if (club.id === l.user) continue;
    camp(l, club.id);
    club.lines = null;
    const rank = l.history[0].standings.findIndex((r) => r.clubId === club.id) / l.clubs.length;
    club.plan = rank < 0.3 ? "Contending" : rank > 0.75 ? "Rebuilding" : "Building";
  }
  const pool = l.staff.filter((s) => !s.clubId);
  if (pool.length < 24)
    for (let i = 0; i < 6; i++)
      l.staff.push(
        makeStaff(
          l,
          pick(l, [
            "Head coach",
            "Assistant coach",
            "Goalie coach",
            "Scout",
            "Scout",
            "Trainer",
          ] as const),
          null,
        ),
      );
  tell(l, "League", "Training camp", "Set your roster and lines before opening night.");
}

const wanted = { G: 2, D: 7, C: 5, W: 9 } as const;
function camp(l: League, clubId: string) {
  const own = Object.values(l.players).filter((p) => p.clubId === clubId && p.contract);
  for (const kind of ["G", "D", "C", "W"] as const) {
    const list = own
      .filter((p) => group(p.position) === kind)
      .sort((a, b) => overall(b) - overall(a));
    list.forEach((p, i) => (p.status = i < wanted[kind] ? "club" : "minors"));
  }
  fitCap(l, clubId, (p) => (hit(p) > l.config.minimum * 2 ? buyOut(l, p) : release(p)));
}
/** Sheds the worst deals until the club is under the cap and can still dress a team. */
function fitCap(l: League, clubId: string, shed: (p: Player) => void) {
  upkeep(l, clubId);
  for (let i = 0; i < 20 && payroll(l, clubId).space < 0; i++) {
    // Someone on the minimum saves nothing, because his replacement costs as much.
    const worst = roster(l, clubId)
      .filter((p) => healthy(l, p) && hit(p) > l.config.minimum)
      .sort(
        (a, b) => hit(b) - worth(overall(b), l.config) - (hit(a) - worth(overall(a), l.config)),
      )[0];
    if (!worst) return;
    shed(worst);
    upkeep(l, clubId);
  }
}
/** During the season a club over the cap loses a player on waivers to the club with most room. */
function waive(l: League, p: Player) {
  const from = p.clubId!;
  const to = l.clubs
    .filter((c) => c.id !== from && c.id !== l.user)
    .map((c) => ({ id: c.id, ...payroll(l, c.id) }))
    .filter((c) => c.space >= hit(p) && c.count < l.config.roster)
    .sort((a, b) => b.space - a.space)[0];
  if (!to) return release(p);
  p.clubId = to.id;
  p.status = "club";
  logMove(l, "Waivers", `${p.name} claimed from ${clubOf(l, from).short}`, to.id);
}
/** Keeps a club able to dress a team: recalls, minimum-salary signings and cuts. */
export function upkeep(l: League, clubId: string) {
  for (const kind of ["G", "D", "C", "W"] as const) {
    const need = { G: 2, D: 6, C: 4, W: 8 }[kind];
    const fit = () =>
      roster(l, clubId).filter((p) => group(p.position) === kind && available(l, p)).length;
    for (let i = 0; i < 12 && fit() < need; i++) {
      const best = (list: Player[]) =>
        list
          .filter((p) => group(p.position) === kind && available(l, p))
          .sort((a, b) => overall(b) - overall(a))[0];
      const { space } = payroll(l, clubId);
      const up = best(
        roster(l, clubId, "minors").filter(
          (p) => clubId === l.user || Math.min(hit(p), buried) <= Math.max(space, l.config.minimum),
        ),
      );
      if (up) {
        up.status = "club";
        logMove(l, "Recall", `${up.name} recalled`, clubId);
        continue;
      }
      let free = best(
        Object.values(l.players).filter((p) => p.status === "free" && ageOf(l, p) >= 19),
      );
      if (!free) {
        // Nobody at this position is without a club, so someone comes in from a lower league.
        const position = { G: "G", D: pick(l, ["LD", "RD"]), C: "C", W: pick(l, ["LW", "RW"]) }[
          kind
        ];
        free = makePlayer(l, position as Position, between(l, 60, 66), between(l, 22, 29), l.date);
        l.players[free.id] = free;
      }
      sign(l, free, clubId, { salary: l.config.minimum, years: 1 });
    }
  }
  for (let i = 0; i < 12 && payroll(l, clubId).count > l.config.roster; i++) {
    const extra = roster(l, clubId).filter(
      (p) =>
        available(l, p) &&
        roster(l, clubId).filter((q) => available(l, q) && group(q.position) === group(p.position))
          .length > { G: 2, D: 6, C: 4, W: 8 }[group(p.position)],
    );
    const cut = extra.sort((a, b) => overall(a) - overall(b))[0];
    if (!cut) break;
    // Other clubs' cuts clear at once. Only the user's players go through the wire day by day.
    if (clubId === l.user) toMinors(l, cut);
    else cut.status = "minors";
  }
}
export function assistantRoster(l: League): League {
  const n = structuredClone(l);
  upkeep(n, n.user);
  const club = clubOf(n, n.user);
  club.lines = repairLines(n, club).lines;
  return n;
}

// Development
const focusKeys: Record<Focus, (keyof Ratings)[]> = {
  Balanced: [],
  Skating: ["skating"],
  Shooting: ["shooting"],
  Playmaking: ["passing", "puck"],
  Defence: ["defence"],
  Strength: ["physical"],
  Faceoffs: ["faceoffs"],
  Goaltending: ["goaltending"],
};
export function coaching(l: League, clubId: string | null, goalie: boolean) {
  const of = (role: Staff["role"]) =>
    l.staff.find((s) => s.clubId === clubId && s.role === role)?.rating ?? 45;
  return goalie ? of("Goalie coach") : of("Head coach") * 0.4 + of("Assistant coach") * 0.6;
}
/**
 * Growth comes in five steps, on the days and in roughly the shares jsim19 saw in NHL 27
 * (docs/sim-events.md). How much a player changes in a year is Blue Line's own rule.
 */
export const growthDays = (season: number): Record<string, number> => {
  const dates = seasonDates(season);
  return {
    [`${season + 1}-01-01`]: 0.1,
    [`${season + 1}-03-01`]: 0.2,
    [dates.playoffs]: 0.05,
    [`${season + 1}-06-20`]: 0.1,
    [dates.camp]: 0.55,
  };
};
function growthDay(l: League, share: number) {
  const mine = Object.values(l.players).filter(
    (p) => p.clubId === l.user && ["club", "minors"].includes(p.status),
  );
  const before = new Map(mine.map((p) => [p.id, overall(p)]));
  develop(l, share * 12);
  const moved = mine
    .map((p) => ({ p, by: overall(p) - before.get(p.id)! }))
    .filter((x) => x.by)
    .sort((a, b) => b.by - a.by);
  const list = (some: typeof moved) =>
    some.map(({ p, by }) => `${p.name} ${by > 0 ? "+" : ""}${by}`).join(", ");
  const up = moved.filter((x) => x.by > 0).slice(0, 5),
    down = moved.filter((x) => x.by < 0).reverse();
  if (moved.length)
    tell(
      l,
      "Club",
      "Player development",
      [
        up.length ? `Improved most: ${list(up)}.` : "",
        down.length ? `Slipped most: ${list(down.slice(0, 5))}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
}
/** The new cap is set once the playoffs are over. Deals under the new minimum are raised to it. */
export function raiseCap(l: League) {
  const c = l.config,
    by = 1 + (c.capGrowth ?? 0) / 100;
  if (by === 1) return;
  const step = (n: number, to: number) => Math.round((n * by) / to) * to;
  c.cap = step(c.cap, 100_000);
  c.floor = step(c.floor, 100_000);
  c.minimum = step(c.minimum, 5_000);
  for (const p of Object.values(l.players))
    if (p.contract && p.contract.salary < c.minimum) p.contract.salary = c.minimum;
  tell(
    l,
    "League",
    "New salary cap",
    `The cap is ${money(c.cap)}, the floor ${money(c.floor)} and the minimum salary ${money(c.minimum)}.`,
  );
}
/** Growth closes the gap to potential by 27, and skills fade after 30. */
export function develop(l: League, months = 1) {
  const whole = (n: number) => Math.floor(n) + Number(roll(l) < n - Math.floor(n));
  for (const p of Object.values(l.players)) {
    if (p.status === "retired") continue;
    const age = ageOf(l, p),
      ovr = overall(p),
      goalie = p.position === "G";
    // Prospects who play regularly with the affiliate come along a little faster.
    const ice =
      p.status === "minors" && age < 24 && (l.affiliate.stats[p.id]?.gp ?? 0) >= 5 ? 1.08 : 1;
    const staff = (p.clubId ? 0.75 + coaching(l, p.clubId, goalie) / 240 : 0.85) * ice;
    const grow =
      age < 27 ? ((p.potential - ovr) / (Math.max(1, 27.5 - age) * 12)) * staff * 1.1 * months : 0;
    const fade = age > 30 ? (((age - 30) * 0.4) / 12) * months : 0;
    const focus = focusKeys[p.focus];
    for (const k of Object.keys(p.ratings) as (keyof Ratings)[]) {
      if (goalie !== (k === "goaltending")) continue;
      const up = grow * (focus.length ? (focus.includes(k) ? 2 : 0.88) : 1);
      const moved = whole(up) - whole(fade * (k === "skating" || k === "physical" ? 1.5 : 0.8));
      p.ratings[k] = clamp(p.ratings[k] + moved, 5, 99);
    }
  }
}

// Staff
export function hire(l: League, staffId: string): League {
  const s = l.staff.find((x) => x.id === staffId);
  if (!s || s.clubId) throw Error("That person is not available.");
  const limit = s.role === "Scout" ? 3 : 1;
  if (l.staff.filter((x) => x.clubId === l.user && x.role === s.role).length >= limit)
    throw Error(`Release your current ${s.role.toLowerCase()} first.`);
  const n = structuredClone(l);
  const t = n.staff.find((x) => x.id === staffId)!;
  t.clubId = n.user;
  logMove(n, "Staff", `${t.name} hired as ${t.role.toLowerCase()}`, n.user);
  return n;
}
export function dismiss(l: League, staffId: string): League {
  const n = structuredClone(l);
  const t = n.staff.find((x) => x.id === staffId && x.clubId === n.user);
  if (!t) throw Error("That person does not work for you.");
  t.clubId = null;
  delete n.scouting.assigned[staffId];
  logMove(n, "Staff", `${t.name} released`, n.user);
  return n;
}
