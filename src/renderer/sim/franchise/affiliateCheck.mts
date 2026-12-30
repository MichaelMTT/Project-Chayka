import { validLineLocks } from "./lineLocks.mts";
import { checkLines, type Lines, type Position } from "../engine/contract.mts";
import { iceProblem } from "./iceTime.mts";
import type { Bench, League } from "./types.mts";

/** Missing players are normal after a call-up, so only the shape of the lines counts. */
export function validBenchLines(lines: Lines) {
  const ids = (a: unknown) =>
    Array.isArray(a) && a.every((id) => typeof id === "string" && id.length > 0);
  if (
    !lines ||
    !ids(lines.goalies) ||
    lines.goalies.length !== 2 ||
    ![lines.forwards, lines.defence, lines.powerPlay, lines.penaltyKill].every(
      (a) => Array.isArray(a) && a.every(ids),
    ) ||
    (lines.extra !== undefined && !ids(lines.extra))
  )
    return false;
  const known = new Map<string, { position: Position }>();
  for (const id of [...lines.forwards.flat(), ...lines.defence.flat()])
    known.set(id, { position: "C" });
  for (const id of lines.goalies) known.set(id, { position: "G" });
  return !checkLines(lines, known).length;
}
/** Whether the saved AHL season can be played on. Damage is refused when a career opens. */
export function validAffiliate(l: League, isRecord: (v: unknown) => v is Record<string, unknown>) {
  const { benches, schedule, stats, playoffStats, series, past } = l.affiliate,
    clubs = new Set(l.clubs.map((c) => c.id));
  const book = (v: unknown) =>
    isRecord(v) &&
    Object.values(v).every((s) => isRecord(s) && Number.isFinite(s.gp) && Number.isFinite(s.toi));
  const bench = (b: Bench) =>
    isRecord(b) &&
    validLineLocks(l, b) &&
    (b.lines == null || validBenchLines(b.lines)) &&
    (b.tactics === undefined || isRecord(b.tactics)) &&
    (b.matching === undefined || Array.isArray(b.matching)) &&
    (b.instructions === undefined || isRecord(b.instructions)) &&
    (b.together === undefined ||
      (isRecord(b.together) && Object.values(b.together).every(Number.isFinite))) &&
    (b.recentIce === undefined ||
      (isRecord(b.recentIce) &&
        Object.values(b.recentIce).every((x) => Array.isArray(x) && x.every(Number.isFinite)))) &&
    (b.start === undefined ||
      (isRecord(b.start) && typeof b.start.game === "string" && typeof b.start.id === "string")) &&
    (b.workload === undefined || [45, 55, 62, "own"].includes(b.workload)) &&
    !iceProblem(b.iceTime);
  const counts = (v: unknown) =>
    Array.isArray(v) && v.length === 2 && v.every((n) => Number.isSafeInteger(n) && n >= 0);
  const ids = (v: unknown) => Array.isArray(v) && v.every((id) => typeof id === "string");
  const names = new Set(Array.isArray(series) ? series.map((s) => s?.id) : []);
  return (
    isRecord(benches) &&
    Object.entries(benches).every(([id, b]) => clubs.has(id) && bench(b as Bench)) &&
    book(stats) &&
    book(playoffStats) &&
    Array.isArray(schedule) &&
    new Set(schedule.map((g) => g?.id)).size === schedule.length &&
    schedule.every(
      (g) =>
        isRecord(g) &&
        typeof g.id === "string" &&
        g.id.startsWith("a-") &&
        g.home !== g.away &&
        clubs.has(g.home as string) &&
        clubs.has(g.away as string) &&
        /^\d{4}-\d\d-\d\d$/.test(g.date as string) &&
        (g.series === undefined || names.has(g.series as string)) &&
        (g.result === undefined ||
          (isRecord(g.result) &&
            counts(g.result.score) &&
            counts(g.result.shots) &&
            ["REG", "OT", "SO", "TIE"].includes(g.result.finish as string) &&
            Array.isArray(g.result.byPeriod) &&
            (g.result.byPeriod.length === 2 || (g.result.preview && !g.result.byPeriod.length)) &&
            g.result.byPeriod.every(Array.isArray) &&
            Array.isArray(g.result.goals) &&
            g.result.goals.every(
              (goal) => isRecord(goal) && typeof goal.player === "string" && ids(goal.assists),
            ) &&
            ids(g.result.stars))),
    ) &&
    Array.isArray(series) &&
    names.size === series.length &&
    series.every(
      (s) =>
        isRecord(s) &&
        typeof s.id === "string" &&
        s.id.startsWith("a-") &&
        Array.isArray(s.clubs) &&
        s.clubs.length === 2 &&
        s.clubs.every((id) => clubs.has(id)) &&
        s.clubs[0] !== s.clubs[1] &&
        (s.winner === undefined || s.clubs.includes(s.winner)) &&
        counts(s.wins),
    ) &&
    Array.isArray(past) &&
    past.every(
      (h) =>
        isRecord(h) &&
        Number.isInteger(h.year) &&
        clubs.has(h.champion as string) &&
        clubs.has(h.runnerUp as string) &&
        Array.isArray(h.standings) &&
        Array.isArray(h.awards),
    )
  );
}
