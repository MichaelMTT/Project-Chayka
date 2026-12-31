import { conferenceOf } from "./records.mts";
import { divisionPairs } from "./postseason.mts";
import { pointsOf } from "./eras.mts";
import type { IceTime, Lines, Position } from "../engine/contract.mts";
import { isTryout } from "./affiliate.mts";
import { familiarity } from "./condition.mts";
import { ageOf, clubOf, group, overall, available } from "./core.mts";
import { iceLimits, iceRows, forgetIce, iceTimeOf } from "./iceTime.mts";
import { bestLines, lineLockStatus, lineProblems, repairLines, setLines, slots } from "./lines.mts";
import { planOf } from "./plans.mts";
import { minutesPromised, promisesNow } from "./promises.mts";
import type { League, Player, Club } from "./types.mts";

export const lineupPresets = [
  "Win Now",
  "Develop Prospects",
  "Stack Lines",
  "Spread Out Lines",
] as const;
export type LineupPreset = (typeof lineupPresets)[number];
// Coaching choices, in percent. Individual orders still adjust the projected minutes.
const strategies: Record<LineupPreset, IceTime & { reason: string }> = {
  "Win Now": {
    forwards: [32, 28, 23, 17],
    defence: [39, 34, 27],
    powerPlay: 62,
    reason: "Use the strongest available lineup and give the top two lines more shifts.",
  },
  "Develop Prospects": {
    forwards: [28, 27, 25, 20],
    defence: [35, 34, 31],
    powerPlay: 51,
    reason:
      "Favor skaters aged 23 or younger in close selections and move shifts toward their lines and pairs. Players planned for the other league get no priority.",
  },
  "Stack Lines": {
    forwards: [37, 29, 20, 14],
    defence: [40, 35, 25],
    powerPlay: 70,
    reason:
      "Favor attacking wingers and concentrate minutes on the top line, top pair and first power play.",
  },
  "Spread Out Lines": {
    forwards: [26, 26, 25, 23],
    defence: [34, 33, 33],
    powerPlay: 50,
    reason:
      "Balance scoring across lines with wing swaps, keeping familiar units together when the gain is small.",
  },
};
const attack = (p: Player) => (p.ratings.shooting + p.ratings.passing + p.ratings.puck) / 3;
function prospect(l: League, p: Player) {
  const plan = planOf(l, p);
  return (
    ageOf(l, p) <= 23 && !isTryout(p.id) && (!plan || plan.where === (l.level ? "minors" : "club"))
  );
}
function preference(l: League, preset: LineupPreset, p: Player, slot: Position) {
  if (slot === "G") return 0;
  if (preset === "Stack Lines" && (slot === "LW" || slot === "RW"))
    return Math.max(-4, Math.min(4, (attack(p) - overall(p)) * 0.6));
  if (preset !== "Develop Prospects" || !prospect(l, p)) return 0;
  if (slot === "C" && p.position !== "C" && p.alternate !== "C") return 0;
  return planOf(l, p)?.target ? 6 : 4;
}

/** Exchange only like wing slots. Keep centres, locked players and promised roles in place. */
function balance(l: League, c: Club, lines: Lines) {
  const fixed = new Set([
    ...(c.lineLocks ?? []).map((s) => s.playerId),
    ...promisesNow(l).map((p) => p.id),
  ]);
  const rows = lines.forwards;
  const score = () => {
    const values = rows.map((row) => row.reduce((sum, id) => sum + attack(l.players[id]), 0));
    const chemistry = rows.reduce((sum, row) => sum + familiarity(c, row), 0);
    return Math.max(...values) - Math.min(...values) - chemistry / 4;
  };
  for (const slot of [0, 2]) {
    let best = score(),
      choice: typeof rows | undefined;
    for (let i = 0; i < rows.length; i++)
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i],
          b = rows[j];
        if (
          [a[slot], b[slot]].some(
            (id) => fixed.has(id) || isTryout(id) || group(l.players[id].position) === "D",
          )
        )
          continue;
        const left = a[slot],
          right = b[slot];
        a[slot] = right;
        b[slot] = left;
        const value = score();
        if (value < best) {
          best = value;
          choice = structuredClone(rows);
        }
        a[slot] = left;
        b[slot] = right;
      }
    if (choice) rows.splice(0, rows.length, ...choice);
  }
}

// Transfer up to four percentage points per unit toward rows with more developing
// players. A young first line should not lose minutes just because it is first.
function prospectShares(l: League, lines: Lines): IceTime {
  const young = (row: string[]) => row.filter((id) => prospect(l, l.players[id])).length;
  const shift = (rows: string[][], start: number[], limits: readonly number[]) => {
    const counts = rows.map(young),
      shares = [...start];
    const order = rows.map((_, i) => i).sort((a, b) => counts[b] - counts[a]);
    for (const up of order)
      for (const down of [...order].reverse()) {
        if (counts[up] <= counts[down]) continue;
        const move = Math.min(
          start[up] + 4 - shares[up],
          shares[down] - start[down] + 4,
          limits[1] - shares[up],
          shares[down] - limits[0],
        );
        if (move > 0) {
          shares[up] += move;
          shares[down] -= move;
        }
      }
    return shares;
  };
  const base = strategies["Win Now"];
  const [first, second] = lines.powerPlay.map(young);
  return {
    forwards: shift(lines.forwards, base.forwards, iceLimits.forwards),
    defence: shift(lines.defence, base.defence, iceLimits.defence),
    powerPlay: first === second ? base.powerPlay : first > second ? 68 : 51,
  };
}
function usage(l: League, c: Club, lines: Lines) {
  return new Map(
    iceRows(l, c, lines).map(({ p, target }) => {
      const roles: string[] = [];
      for (const unit of ["forwards", "defence"] as const)
        lines[unit].forEach((row, i) => {
          const k = row.indexOf(p.id);
          if (k >= 0)
            roles.push((unit === "forwards" ? "Line " : "Pair ") + (i + 1) + " " + slots[unit][k]);
        });
      for (const unit of ["powerPlay", "penaltyKill"] as const)
        lines[unit].forEach((row, i) => {
          if (row.includes(p.id)) roles.push((unit === "powerPlay" ? "PP" : "PK") + (i + 1));
        });
      for (const [unit, label] of [
        ["threeOnThree", "3v3"],
        ["fourOnFour", "4v4"],
        ["powerPlayFour", "4v3 PP"],
        ["penaltyKillThree", "3-man PK"],
      ] as const)
        lines[unit]?.forEach((row, i) => {
          if (row.includes(p.id)) roles.push(label + " " + (i + 1));
        });
      if (lines.extra?.includes(p.id)) roles.push("Extra attacker");
      return [p.id, { role: roles.join(", "), minutes: target }] as const;
    }),
  );
}
/** One reviewed, manual lineup. No roster transactions or ongoing delegation. */
export function previewPreset(l: League, preset: LineupPreset) {
  if (!lineupPresets.includes(preset)) throw Error("Choose a lineup strategy.");
  const club = clubOf(l, l.user),
    current = repairLines(l, club).lines;
  if (!current) return null;
  const { reason, ...shares } = strategies[preset],
    iceTime = structuredClone(shares);
  // Reserve temporary cover too, so accepting a preview never cancels a return.
  const locks = lineLockStatus(l, club);
  const c = {
    ...club,
    iceTime,
    lineLocks: locks.map(({ unit, row, slot }) => ({
      unit,
      row,
      slot,
      playerId: current[unit][row][slot],
    })),
  };
  const select = () => bestLines(l, c, (p, s) => preference(l, preset, p, s));
  let lines = select();
  if (!lines) return null;
  if (preset === "Develop Prospects") {
    Object.assign(iceTime, prospectShares(l, lines));
    // Recheck promised minutes under the proposed split.
    if (promisesNow(l).length) lines = select()!;
  }
  lines.goalies = [...current.goalies];
  if (preset === "Spread Out Lines") balance(l, c, lines);
  if (lineProblems(l, l.user, lines).length) return null;
  const before = usage(l, club, current),
    after = usage(l, c, lines);
  const changes = [...new Set([...before.keys(), ...after.keys()])].map((playerId) => {
    const a = before.get(playerId),
      b = after.get(playerId);
    return {
      playerId,
      from: a?.role ?? "Scratch",
      to: b?.role ?? "Scratch",
      before: a?.minutes ?? 0,
      after: b?.minutes ?? 0,
    };
  });
  const displaced = changes.filter((r) => !after.has(r.playerId)).map((r) => r.playerId);
  const promiseRisks = promisesNow(l)
    .filter((p) => {
      if (!available(l, p) || p.status !== "club") return false;
      switch (p.promise!.kind) {
        case "line":
          return !(
            group(p.position) === "D" ? lines.defence[0] : lines.forwards.slice(0, 2).flat()
          ).includes(p.id);
        case "minutes":
          return (after.get(p.id)?.minutes ?? 0) < minutesPromised[group(p.position)];
        case "powerPlay":
        case "penaltyKill":
          return !lines[p.promise!.kind].flat().includes(p.id);
        default:
          return false;
      }
    })
    .map((p) => p.id);
  return {
    preset,
    reason,
    lines,
    iceTime,
    changes,
    displaced,
    promiseRisks,
    manual: !!club.lines,
    locks,
    career: l.id,
    clubId: l.user,
    date: l.date,
    level: l.level ?? "NHL",
    prior: iceTimeOf(club),
    priorGoalies: [...current.goalies],
  };
}
export type PresetPreview = NonNullable<ReturnType<typeof previewPreset>>;
export function applyPreset(l: League, reviewed: PresetPreview) {
  const fresh = previewPreset(l, reviewed.preset);
  if (!fresh || JSON.stringify(fresh) !== JSON.stringify(reviewed))
    throw Error("The lineup changed. Review a fresh preview before applying.");
  const n = setLines(l, fresh.lines),
    c = clubOf(n, n.user);
  c.iceTime = fresh.iceTime;
  if (!n.level && fresh.preset === "Develop Prospects") c.prospectReviewSeason = n.season;
  forgetIce(c);
  return n;
}

// Current qualification threshold, giving the club every tiebreak. It can only
// rise as opponents add points. No simulated odds or claims based on past seasons.
export function prospectRecommendation(l: League) {
  const c = clubOf(l, l.user);
  if (l.level || l.phase !== "Regular season" || c.prospectReviewSeason === l.season) return null;
  const remaining = l.schedule.filter(
    (g) => !g.series && !g.result && (g.home === l.user || g.away === l.user),
  ).length;
  if (remaining < 1 || remaining > Math.floor(l.config.games / 5)) return null;
  const table = conferenceOf(l, c.conference);
  const ours = table.find((r) => r.clubId === l.user)!;
  if (ours.gp + remaining !== l.config.games) return null;
  const qualifies = (ranked: string[]) => {
    const field = divisionPairs(l, ranked)?.flat() ?? ranked.slice(0, l.config.playoffClubs / 2);
    return field.includes(l.user);
  };
  if (qualifies(table.map((r) => r.clubId))) return null;
  const other = table.filter((r) => r.clubId !== l.user);
  const cutoff = [...other].reverse().find((r) => {
    const ranked = other.map((t) => t.clubId);
    ranked.splice(
      other.findIndex((t) => t.pts <= r.pts),
      0,
      l.user,
    );
    return qualifies(ranked);
  })?.pts;
  if (cutoff === undefined) return null;
  const gap = cutoff - ours.pts,
    possible = pointsOf.W * remaining;
  if (gap < possible * 0.75) return null;
  const preview = previewPreset(l, "Develop Prospects");
  if (!preview || preview.promiseRisks.length) return null;
  const gains = preview.changes.filter(
    (r) => prospect(l, l.players[r.playerId]) && r.after - r.before >= 2,
  );
  const net = preview.changes
    .filter((r) => prospect(l, l.players[r.playerId]))
    .reduce((sum, r) => sum + r.after - r.before, 0);
  if (!gains.length || net < 2) return null;
  return {
    season: l.season,
    remaining,
    points: ours.pts,
    cutoff,
    possible,
    status: gap > possible ? "Eliminated" : "In danger",
    gains,
    preview,
  };
}
export function declineProspectRecommendation(
  l: League,
  reviewed: NonNullable<ReturnType<typeof prospectRecommendation>>,
) {
  const fresh = prospectRecommendation(l);
  if (!fresh || JSON.stringify(reviewed) !== JSON.stringify(fresh))
    throw Error("Review the current standings first.");
  const n = structuredClone(l);
  clubOf(n, n.user).prospectReviewSeason = n.season;
  return n;
}
