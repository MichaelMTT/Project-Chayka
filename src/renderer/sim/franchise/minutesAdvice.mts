import { isYou } from "./coach.mts";
import { clubOf, group, tell } from "./core.mts";
import { forgetIce, iceRows } from "./iceTime.mts";
import { repairLines } from "./lines.mts";
import { planOf } from "./plans.mts";
import { minutesPromised } from "./promises.mts";
import type { Club, League, Player } from "./types.mts";

export const minutesCoach = (l: League) =>
  !l.level && l.phase === "Regular season"
    ? l.staff.find((s) => s.role === "Assistant coach" && s.clubId === l.user && !isYou(s))
    : undefined;

function goal(l: League, p: Player) {
  const plan = planOf(l, p),
    v = p.promise;
  const promised =
    v?.kind === "minutes" && v.clubId === l.user && v.season === l.season
      ? minutesPromised[group(p.position)]
      : 0;
  const planned = plan?.where === "club" && plan.season === l.season ? (plan.target ?? 0) : 0;
  return { promised, planned, minutes: Math.max(promised, planned) };
}

const more = (c: Club, id: string) => ({ ...c.instructions[id], evenStrength: "More" as const });

/** On request only. Can one individual order meet an existing goal without rearranging
 * the lineup or pushing a teammate below their own minutes goal? */
export function previewMinutes(l: League) {
  const coach = minutesCoach(l);
  if (
    !coach ||
    !l.schedule.some((g) => !g.series && !g.result && (g.home === l.user || g.away === l.user))
  )
    return null;
  const c = clubOf(l, l.user),
    lines = repairLines(l, c).lines;
  if (!lines) return null;
  const before = iceRows(l, c, lines);
  const candidates = before
    .map(({ p, target }) => ({ p, target, ...goal(l, p) }))
    .filter(
      ({ p, target, minutes }) =>
        target < minutes &&
        !p.injury &&
        !c.instructions[p.id]?.evenStrength &&
        planOf(l, p)?.where !== "minors",
    )
    .sort(
      (a, b) =>
        Number(b.promised > b.target) - Number(a.promised > a.target) ||
        b.minutes - b.target - (a.minutes - a.target),
    );

  for (const { p, target, minutes, promised, planned } of candidates) {
    const next = { ...c, instructions: { ...c.instructions, [p.id]: more(c, p.id) } };
    // Best lines may reshuffle special teams in response to an ice-time promise.
    if (JSON.stringify(repairLines(l, next).lines) !== JSON.stringify(lines)) continue;
    const after = iceRows(l, next, lines);
    const changes = before
      .map(({ p, unit, target }, i) => ({
        id: p.id,
        unit,
        before: target,
        after: after[i].target,
      }))
      .filter((r) => Math.abs(r.after - r.before) > 1e-8);
    const proposed = changes.find((r) => r.id === p.id)?.after;
    // Pass on a tiny shortfall if the More setting would overshoot by even more.
    if (!proposed || proposed < minutes || proposed - minutes > minutes - target) continue;
    if (changes.some((r) => r.after < r.before && r.after < goal(l, l.players[r.id]).minutes))
      continue;
    // With every peer on individual orders there may be nobody to give up these shifts.
    if (Math.abs(changes.reduce((sum, r) => sum + r.after - r.before, 0)) > 1e-8) continue;
    return {
      career: l.id,
      clubId: l.user,
      date: l.date,
      serial: l.serial,
      coachId: coach.id,
      coachName: coach.name,
      playerId: p.id,
      minutes,
      promised,
      planned,
      changes: changes.sort((a, b) => Number(b.id === p.id) - Number(a.id === p.id)),
    };
  }
  return null;
}

export type MinutesReview = NonNullable<ReturnType<typeof previewMinutes>>;

/** Declining or closing a requested review never edits the league. Only this action writes. */
export function applyMinutes(l: League, reviewed: MinutesReview) {
  const v = previewMinutes(l);
  if (!v || JSON.stringify(v) !== JSON.stringify(reviewed))
    throw Error("The assistant’s review changed. Check the ice time targets again.");
  const n = structuredClone(l),
    c = clubOf(n, n.user);
  c.instructions[v.playerId] = more(c, v.playerId);
  forgetIce(c);
  tell(
    n,
    "Club",
    "More even-strength time for " + n.players[v.playerId].name,
    "You accepted " +
      v.coachName +
      "’s suggestion to target " +
      v.minutes +
      " minutes a game. Change Even strength to Normal on Ice time to undo the order.",
    v.playerId,
  );
  return n;
}
