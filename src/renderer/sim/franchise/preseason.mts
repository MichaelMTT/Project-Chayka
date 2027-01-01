import { addDays, daysBetween, roll, shortDate, tell } from "./core.mts";
import { seasonDates } from "./create.mts";
import type { Game, League } from "./types.mts";

/** Only the initial season of a new career. Source dates and simulation choices in docs/validation/preseason.md. */
export function campCalendar(year: number) {
  const actual = year === 2026;
  const camp = actual ? "2026-09-16" : seasonDates(year - 1).camp;
  return {
    camp,
    exhibitions: (actual ? [3, 5, 8, 10] : [3, 6, 9, 12]).map((day) => addDays(camp, day)),
    open: actual ? "2026-09-29" : seasonDates(year).open,
  };
}
export const regularOpener = (l: League) =>
  l.preseason ? campCalendar(l.season).open : seasonDates(l.season).open;

export const isExhibition = (game: Game) => game.id.startsWith("pre-");
/** For navigation and rest only. Standings, milestones and player records use l.schedule. */
export const calendarGames = (l: League) =>
  l.preseason && !l.level ? [...l.preseason.games, ...l.schedule] : l.schedule;

// Four distinct opponents and two home dates. Shuffle independently so no career RNG is consumed.
function fixtures(l: League) {
  const draw = { rng: (l.config.seed ^ 0xbee7) >>> 0 };
  const order = l.clubs.map((c) => c.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(roll(draw) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const half = order.length / 2;
  return campCalendar(l.season).exhibitions.flatMap((date, r) =>
    order.slice(0, half).map((a, i) => {
      const b = order[half + ((i + r) % half)];
      const [home, away] = r % 2 ? [b, a] : [a, b];
      return { id: `pre-${l.season}-${r + 1}-${home}-${away}`, date, home, away };
    }),
  );
}

/** Called only after a new custom or supplied league is assembled. Never backdate a saved career. */
export function startPreseason(l: League): League {
  if (
    l.phase !== "Regular season" ||
    l.season !== l.config.startYear ||
    l.date !== seasonDates(l.season).open ||
    !l.schedule.length ||
    l.schedule.some((g) => g.result) ||
    l.preseason
  )
    throw Error("Training camp requires a new league.");
  const { camp, open } = campCalendar(l.season);
  const span = daysBetween(l.date, l.schedule.at(-1)!.date);
  const extra = daysBetween(open, l.date);
  // Spread the extra days over the existing slate without changing opponents or the final date.
  const schedule = l.schedule.map((g) => ({
    ...g,
    date: addDays(g.date, Math.round((extra * daysBetween(l.date, g.date)) / span) - extra),
  }));
  const n: League = {
    ...l,
    phase: "Training camp",
    date: camp,
    schedule,
    preseason: { games: fixtures(l), stats: {} },
    news: l.news.map((item) => (item.date === l.date ? { ...item, date: camp } : item)),
  };
  tell(
    n,
    "League",
    "Training camp opens",
    `Four exhibitions before opening night on ${shortDate(open)}. Set your lines, review preseason leaders on Home and make cuts on Roster. Injuries and fatigue carry over. Exhibition results stay out of the standings and season totals.`,
  );
  return n;
}

/** The fixture list is reproducible. Don't accept a result on the wrong day or let a duplicate game run. */
export function validPreseason(l: League) {
  const p = l.preseason;
  if (p === undefined) return true;
  if (
    !p ||
    l.season < l.config.startYear ||
    !Array.isArray(p.games) ||
    !p.stats ||
    typeof p.stats !== "object" ||
    Array.isArray(p.stats)
  )
    return false;
  const { camp, open } = campCalendar(l.season);
  if (
    l.date < camp ||
    l.date < open !== (l.phase === "Training camp") ||
    l.schedule[0]?.date !== open ||
    l.schedule.some((g) => isExhibition(g) || g.date < open)
  )
    return false;
  const expected = fixtures(l);
  const pair = (values: number[]) =>
    Array.isArray(values) &&
    values.length === 2 &&
    values.every((v) => Number.isSafeInteger(v) && v >= 0);
  return (
    p.games.length === expected.length &&
    expected.every(({ id, home, away, date }, i) => {
      const g = p.games[i];
      if (
        !g ||
        g.id !== id ||
        g.date !== date ||
        g.home !== home ||
        g.away !== away ||
        g.series !== undefined
      )
        return false;
      const r = g.result;
      if (r === undefined) return date >= l.date;
      return (
        date <= l.date &&
        !!r &&
        pair(r.score) &&
        pair(r.shots) &&
        ["REG", "OT", "SO", "TIE"].includes(r.finish) &&
        Array.isArray(r.goals) &&
        r.goals.every(
          (goal) => goal && typeof goal.player === "string" && Array.isArray(goal.assists),
        ) &&
        Array.isArray(r.byPeriod) &&
        r.byPeriod.every(Array.isArray) &&
        Array.isArray(r.stars)
      );
    }) &&
    Object.values(p.stats).every(
      (s) =>
        s &&
        Number.isInteger(s.gp) &&
        s.gp >= 1 &&
        [s.toi, s.g, s.a, s.sa, s.ga].every(Number.isFinite),
    )
  );
}

// Later camps keep their existing calendar unless the GM requests exhibitions.
// Only schedule future games, without moving the regular opener or consuming RNG.
export function canScheduleCamp(l: League) {
  const { camp, open, exhibitions } = campCalendar(l.season);
  return (
    !l.level &&
    !l.preseason &&
    l.phase === "Training camp" &&
    l.season > l.config.startYear &&
    l.date >= camp &&
    l.date < exhibitions[0] &&
    l.schedule[0]?.date === open &&
    open === seasonDates(l.season).open &&
    !l.schedule.some((g) => g.result || g.date < open)
  );
}
export function scheduleCamp(l: League): League {
  if (!canScheduleCamp(l)) throw Error("Four exhibitions no longer fit before opening night.");
  return { ...l, preseason: { games: fixtures(l), stats: {} } };
}
