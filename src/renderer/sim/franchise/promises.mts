import { note } from "./agents.mts";
import { addDays, daysBetween, group, shortDate, tell } from "./core.mts";
import type { MatchSetup } from "../engine/contract.mts";
import type { Game, League, Player, PromiseKind, Vow } from "./types.mts";

/**
 * What the user promises in a contract, and how the game checks it. Nobody asks about it: every game
 * the club plays is looked at, and the player says once that it is not going well before it counts as
 * broken. The sizes are our own design. See docs/CONTRACTS.md.
 */
export const minutesPromised = { C: 17, W: 17, D: 21, G: 0 } as const;
export const promiseNames: PromiseKind[] = [
  "line",
  "minutes",
  "powerPlay",
  "penaltyKill",
  "starts",
  "playoffs",
];
export const promiseKinds = (p: Player): PromiseKind[] =>
  p.position === "G"
    ? ["starts", "playoffs"]
    : ["line", "minutes", "powerPlay", "penaltyKill", "playoffs"];
export const promiseText = (p: Player, kind: PromiseKind) =>
  ({
    line: group(p.position) === "D" ? "A place on the top pair" : "A place on the top two lines",
    minutes: `${minutesPromised[group(p.position)]} minutes a game`,
    powerPlay: "A place on the power play",
    penaltyKill: "A place on the penalty kill",
    starts: "At least half of the starts",
    playoffs: "A place in the playoffs",
  })[kind];
const remedy: Record<PromiseKind, string> = {
  line: "Move the player up in the lineup.",
  minutes:
    "Move the player up, give that line or pair more ice time, or add the player to a power play or penalty kill unit.",
  powerPlay: "Put the player on a power play unit.",
  penaltyKill: "Put the player on a penalty kill unit.",
  starts: "Give the goalie more starts.",
  playoffs: "Get into a playoff place.",
};
/** Games looked at, how many it takes for a first word, and after that word */
const WINDOW = 10,
  FIRST = 8,
  AGAIN = 5;
/** Days between the first word and a broken promise */
const GRACE = 21;
/** Share of the games in which it has to be true */
const enough = { line: 0.7, powerPlay: 0.7, penaltyKill: 0.7, starts: 0.5 } as const;
/** Seasons a broken promise is remembered, the one it happened in included */
const MEMORY = 2;
/** Morale lost and won at once. Morale also has a reason for as long as it is remembered. */
export const promiseMorale = { broken: -12, kept: 6 } as const;

/** Where a season that has not started yet is meant, that one counts. */
const seasonFor = (l: League) =>
  l.season + Number(!["Training camp", "Regular season"].includes(l.phase));
export function makePromise(l: League, p: Player, kind: PromiseKind) {
  p.promise = { kind, clubId: p.clubId!, season: seasonFor(l), log: [] };
}
/** A promise by this club that was broken and is still remembered */
export const letDown = (l: League, p: Player, clubId: string) =>
  p.letDown?.clubId === clubId && l.season - p.letDown.season < MEMORY;
/** How far players believe a club: every promise it broke lately halves it. */
export const trust = (l: League, clubId: string) =>
  0.5 ** Object.values(l.players).filter((p) => letDown(l, p, clubId)).length;

/** The games that count. After the first word only the latest do, so putting it right is enough. */
const remedyWindow = (v: Vow) => !!v.warned || v.recovered === true;
const counted = (v: Vow) => (remedyWindow(v) ? v.log.slice(-AGAIN) : v.log);
const average = (v: Vow) => {
  const log = counted(v);
  return log.reduce((a, b) => a + b, 0) / Math.max(1, log.length);
};
const holds = (p: Player, v: Vow) =>
  v.kind === "playoffs" ||
  average(v) >= (v.kind === "minutes" ? minutesPromised[group(p.position)] : enough[v.kind]);
/** How it goes, for the player page */
export function promiseState(p: Player, v: Vow) {
  if (v.kind === "playoffs") return "Decided when the regular season ends";
  if (!v.log.length) return "No games yet";
  const log = counted(v),
    n = log.length,
    games = `the last ${n === 1 ? "game" : `${n} games`}`;
  return v.kind === "minutes"
    ? `${average(v).toFixed(1)} minutes in ${games}`
    : `Kept in ${log.filter(Boolean).length} of ${games}`;
}
/** The player's complaint while a promise is not being kept, and what to do about it */
export const promiseHelp = (v: Vow) => remedy[v.kind];
export const lastDay = (v: Vow) => addDays(v.warned!, GRACE);

/** The promises of this season that the lines and the ice time decide, for the pages that set them */
export const promisesNow = (l: League) =>
  Object.values(l.players).filter(
    (p) =>
      p.promise &&
      p.clubId === l.user &&
      p.promise.season === seasonFor(l) &&
      p.promise.kind !== "playoffs",
  );

/** Runs after every regular season game of the user's club, on the lineup that was sent out. */
export function watchPromises(
  l: League,
  game: Game,
  played: Record<string, { toi: number }>,
  setup?: MatchSetup,
  thrownOut: ReadonlySet<string> = new Set(),
) {
  if (game.series || ![game.home, game.away].includes(l.user)) return;
  const lines =
    setup?.teams[game.home === l.user ? 0 : 1].lines ?? l.clubs.find((c) => c.id === l.user)!.lines;
  if (!lines) return;
  for (const p of Object.values(l.players)) {
    const v = p.promise;
    if (!v || v.kind === "playoffs" || v.season !== l.season || p.clubId !== l.user) continue;
    // Games missed or cut short through injury or a suspension are nobody's fault.
    if (p.injury || p.suspension || thrownOut.has(p.id)) continue;
    const has = (list: readonly (readonly string[])[]) =>
      Number(list.some((u) => u.includes(p.id)));
    v.log = [
      ...v.log,
      {
        line: () =>
          has(group(p.position) === "D" ? lines.defence.slice(0, 1) : lines.forwards.slice(0, 2)),
        minutes: () => Math.round((played[p.id]?.toi ?? 0) / 6) / 10,
        powerPlay: () => has(lines.powerPlay),
        penaltyKill: () => has(lines.penaltyKill),
        starts: () => Number(lines.goalies[0] === p.id),
      }[v.kind](),
    ].slice(-WINDOW);
    if (v.log.length >= FIRST) delete v.recovered;
  }
}
function breakPromise(l: League, p: Player, kind: PromiseKind) {
  p.letDown = { clubId: p.clubId!, season: l.season };
  p.morale = Math.max(5, (p.morale ?? 60) + promiseMorale.broken);
  delete p.promise;
  note(l, p, "broken");
  tell(
    l,
    "Contract",
    `You broke a promise to ${p.name}`,
    `${promiseText(p, kind)}. The player is angry and will ask for more, and others will believe your promises less until the end of next season.`,
    p.id,
  );
}
/** Runs every Monday. Says once what is wrong, and later counts the promise as broken. */
export function judgePromises(l: League) {
  for (const p of Object.values(l.players)) {
    const v = p.promise;
    if (!v || v.season !== l.season || p.clubId !== l.user) continue;
    if (v.log.length < (v.warned ? AGAIN : FIRST) || v.kind === "playoffs") continue;
    if (holds(p, v)) {
      if (!v.warned) continue;
      // Keep the remedy eligible for settlement even if the season ends before game eight.
      v.log = counted(v);
      v.recovered = true;
      delete v.warned;
    } else if (!v.warned) {
      const state = promiseState(p, v);
      v.warned = l.date;
      // What happened before the warning is settled with it.
      v.log = [];
      tell(
        l,
        "Contract",
        `${p.name} reminds you of a promise`,
        `${promiseText(p, v.kind)}. ${state}. ${promiseHelp(v)} The player waits until ${shortDate(lastDay(v))}.`,
        p.id,
      );
    } else if (daysBetween(v.warned, l.date) >= GRACE) breakPromise(l, p, v.kind);
  }
}
/** When the regular season is over, every promise for it is settled. */
export function settlePromises(l: League) {
  const inside = l.series.some((s) => s.clubs.includes(l.user));
  for (const p of Object.values(l.players)) {
    const v = p.promise;
    if (!v || v.season !== l.season || p.clubId !== l.user) continue;
    const few = v.kind !== "playoffs" && v.log.length < (remedyWindow(v) ? AGAIN : FIRST);
    if (few) {
      // Too few games to say, after a long injury or a late signing. It counts for the next season.
      delete v.warned;
      delete v.recovered;
      Object.assign(v, { season: l.season + 1, log: [] });
      continue;
    }
    if (v.kind === "playoffs" ? !inside : !holds(p, v)) {
      breakPromise(l, p, v.kind);
      continue;
    }
    delete p.promise;
    p.morale = Math.min(98, (p.morale ?? 60) + promiseMorale.kept);
    note(l, p, "kept");
    tell(
      l,
      "Contract",
      `You kept your promise to ${p.name}`,
      `${promiseText(p, v.kind)}. The player is happier with the club.`,
      p.id,
    );
  }
}
