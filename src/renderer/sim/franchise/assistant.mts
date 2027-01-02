import { cannotMoveDown } from "./clauses.mts";
import { available, clubOf, logPlayers, overall, quality, roster } from "./core.mts";
import { repairLines } from "./lines.mts";
import { promisesNow } from "./promises.mts";
import { planOf } from "./plans.mts";
import {
  recallCost,
  canTalk,
  fullBook,
  reserveListBlock,
  type Kind,
  kindOf,
  needsWaivers,
  payroll,
  shortOf,
  spare,
  surplus,
  toMinors,
} from "./market.mts";
import { signSomeone } from "./season.mts";
import type { League, Player } from "./types.mts";

/**
 * The assistant who keeps the user's roster legal and able to play. It proposes moves the user can
 * refuse one by one. While the calendar runs for a week or more it makes them itself, and then it
 * never signs players or puts anyone on waivers, including its own emergency recalls.
 */
export type Step = {
  kind: "recall" | "sign" | "down" | "waivers";
  playerId: string;
  reason: string;
};
export type Plan = {
  steps: Step[];
  /** What is still wrong, when the assistant has nobody left to move */
  left: string;
  after: League;
  blocked?: string;
};
const word: Record<Kind, string> = { G: "goalies", D: "defensemen", F: "forwards", C: "centres" };
/** Which players the user is short of to dress a team, or an empty text */
export function shortText(l: League) {
  const kind = shortOf(roster(l, l.user).filter((p) => available(l, p)));
  return kind ? `You are short of ${word[kind]} who can play.` : "";
}
/** The user plans for this player to spend the season with the affiliate. */
const staysDown = (l: League, p: Player) => planOf(l, p)?.where === "minors";
/** Two points of quality are not worth the risk of losing somebody on the way back. */
const close = 2;

function assignment(l: League, keep: Set<string>, alone: boolean) {
  const lineup = clubOf(l, l.user).lines;
  const dressed = new Set(
    lineup ? [...lineup.forwards.flat(), ...lineup.defence.flat(), ...lineup.goalies] : [],
  );
  const free = surplus(roster(l, l.user).filter((p) => available(l, p))).filter(
    (p) => !cannotMoveDown(l, p) && !keep.has(p.id),
  );
  // Weakest first, and someone who only sits out before someone in the saved lines.
  const list = free.sort(
    (a, b) => Number(dressed.has(a.id)) - Number(dressed.has(b.id)) || quality(a) - quality(b),
  );
  const safe = list.find((p) => !needsWaivers(l, p) && !dressed.has(p.id));
  if (safe) return safe;
  // Quality-based surplus can protect an exempt healthy scratch over a veteran
  // who needs waivers. Only use this fallback with an actual saved lineup.
  if (lineup && dressed.size >= 20) {
    const fit = roster(l, l.user).filter((p) => available(l, p));
    const scratch = fit
      .filter(
        (p) =>
          p.contract &&
          !dressed.has(p.id) &&
          !keep.has(p.id) &&
          !cannotMoveDown(l, p) &&
          !needsWaivers(l, p) &&
          !l.waivers.some((w) => w.playerId === p.id),
      )
      .sort((a, b) => quality(a) - quality(b))
      .find((p) => {
        const after = {
          ...l,
          players: { ...l.players, [p.id]: { ...p, status: "minors" as const } },
        };
        const cap = payroll(after, l.user);
        // The same legality test as the calendar. A short natural-position
        // group can still dress a legal skater from another position.
        return (
          !cap.floorShortfall && cap.space >= 0 && !!repairLines(after, clubOf(after, l.user)).lines
        );
      });
    if (scratch) return scratch;
  }
  return alone ? undefined : list[0];
}
export function rosterAdvice(l: League) {
  const keep = new Set(l.assistant?.keep);
  for (const p of promisesNow(l)) keep.add(p.id);
  const p = assignment(l, keep, false);
  return p && needsWaivers(l, p)
    ? p.name +
        " needs waivers to go down. Another club could claim this player. Open Roster and choose Ask the assistant to review alternatives."
    : "Send someone down, or ask the assistant.";
}
/** Works on the league it is given. */
function work(l: League, refused: Set<string>, alone: boolean): Omit<Plan, "after"> {
  const steps: Step[] = [],
    keep = new Set([...(l.assistant?.keep ?? []), ...refused]);
  // An assignment can break the promised role even without waiver exposure.
  for (const p of promisesNow(l)) keep.add(p.id);
  const mine = (p?: Player) => p?.clubId === l.user && p.status === "club";
  const called = new Set((l.assistant?.called ?? []).filter((id) => mine(l.players[id])));
  const ready = () => roster(l, l.user).filter((p) => available(l, p));
  for (let i = 0; i < 24; i++) {
    const kind = shortOf(ready());
    if (!kind) break;
    const reason = `You are short of ${word[kind]} who can play.`;
    const { space, count } = payroll(l, l.user);
    // A preferred 12F/6D split is not a reason to exceed the roster limit.
    // Keep legal injury cover when an extra specialist would force a cut.
    if (alone && count >= l.config.roster && repairLines(l, clubOf(l, l.user)).lines) break;
    const all = roster(l, l.user, "minors")
      .filter((p) => available(l, p) && !refused.has(p.id) && surplusKind(p, kind))
      .sort((a, b) => quality(b) - quality(a));
    // A player whose plan is the affiliate only comes up when nobody else can.
    const others = all.filter((p) => !staysDown(l, p)),
      farm = others.length ? others : all;
    // A preview can show a shortfall. Automatic recalls must fit immediately.
    const fits = farm.filter((p) => recallCost(l, p) <= space);
    const list = fits.length || alone ? fits : farm;
    // Filling the final spot for injury cover should be reversible when
    // regulars return. Respect the existing plan and cap filters above.
    const temporary =
      alone &&
      roster(l, l.user).length >= l.config.roster - 1 &&
      roster(l, l.user).some((p) => p.injury);
    const best =
      list.find(
        (p) => !needsWaivers(l, p) && (temporary || quality(p) >= quality(list[0]) - close),
      ) ?? list[0];
    if (best) {
      best.status = "club";
      logPlayers(l, best, "Recall", `${best.name} recalled`, l.user);
      steps.push({ kind: "recall", playerId: best.id, reason });
      called.add(best.id);
    } else {
      // A standing roster preference is never authority to spend.
      if (alone) break;
      if (fullBook(l, l.user)) {
        const blocked = "Move a contract before signing another player. The limit is 50.";
        return { steps, left: blocked, blocked };
      }
      const blocked = reserveListBlock(l, payroll(l, l.user));
      if (blocked) return { steps, left: blocked, blocked };
      const unavailable = new Set(refused);
      for (const candidate of Object.values(l.players))
        if (
          candidate.status === "free" &&
          (candidate.abroad ||
            candidate.contract ||
            l.talks[candidate.id] ||
            l.bids?.some((b) => b.playerId === candidate.id) ||
            canTalk(l, candidate, l.user))
        )
          unavailable.add(candidate.id);
      const p = signSomeone(l, l.user, kind, unavailable, "one-way");
      steps.push({
        kind: "sign",
        playerId: p.id,
        reason:
          reason +
          " No available call-up in this plan. " +
          p.name +
          " would sign a one-way contract for one year at $" +
          l.config.minimum.toLocaleString("en-US") +
          ".",
      });
      called.add(p.id);
    }
  }
  // Whoever came up against the plan goes back as soon as the club can do without.
  for (const p of surplus(ready()))
    if (
      called.has(p.id) &&
      staysDown(l, p) &&
      !cannotMoveDown(l, p) &&
      !needsWaivers(l, p) &&
      !keep.has(p.id)
    ) {
      toMinors(l, p);
      called.delete(p.id);
      steps.push({
        kind: "down",
        playerId: p.id,
        reason: "The plan is the affiliate, and enough others can play.",
      });
    }
  while (spare(l, l.user)) {
    const p = assignment(l, keep, alone);
    if (!p) break;
    const wire = needsWaivers(l, p);
    toMinors(l, p);
    called.delete(p.id);
    steps.push({
      kind: wire ? "waivers" : "down",
      playerId: p.id,
      reason: wire
        ? `The roster is over the limit, and this player (rated ${overall(p)}) must clear waivers to go down.`
        : "The roster is over the limit. No waivers needed.",
    });
  }
  if (called.size || l.assistant?.called.length)
    l.assistant = { ...(l.assistant ?? { keep: [] }), called: [...called] };
  const over = spare(l, l.user);
  return {
    steps,
    left: !over
      ? ""
      : `The roster is still ${over} over the limit. Review assignments in Roster. The assistant keeps players with promised roles up.`,
  };
}
const surplusKind = (p: Player, kind: Kind) =>
  kind === "C" ? p.position === "C" : kindOf(p) === kind;

/** What the assistant would do. The same league and the same refusals always give the same plan. */
export function rosterPlan(l: League, refused: string[] = []): Plan {
  const after = structuredClone(l);
  const done = work(after, new Set(refused), false);
  if (
    done.steps.some((s) => s.kind === "sign" || s.kind === "recall") &&
    payroll(after, after.user).space < 0
  ) {
    done.left = done.blocked = "Make room under the salary cap before approving this plan.";
  }
  // Roster moves must not turn a temporary injury replacement into a saved lineup.
  return { ...done, after };
}
/** Rebuild against the live career. Consent belongs only to this review. */
export function applyRosterPlan(
  l: League,
  refused: string[],
  reviewed: Plan,
  approved: string[] = [],
): League {
  const fresh = rosterPlan(l, refused);
  const required = fresh.steps
    .filter((s) => s.kind === "waivers" || s.kind === "sign")
    .map((s) => s.playerId);
  if (
    fresh.blocked ||
    reviewed.blocked ||
    l.date !== reviewed.after.date ||
    l.user !== reviewed.after.user ||
    l.id !== reviewed.after.id ||
    JSON.stringify(fresh.steps) !== JSON.stringify(reviewed.steps) ||
    JSON.stringify(required) !== JSON.stringify(approved)
  )
    throw Error("Review the current roster plan before making these moves.");
  return fresh.after;
}
export const assistantRoster = (l: League): League => rosterPlan(l).after;

/** The assistant's daily look while the calendar runs on its own. Changes the league it is given. */
export function tend(l: League): Step[] {
  if (l.assistant?.off) return [];
  const back = l.assistant?.called.some(
    (id) => l.players[id]?.status === "club" && staysDown(l, l.players[id]),
  );
  if (!back && !spare(l, l.user) && !shortText(l)) return [];
  return work(l, new Set(), true).steps;
}
/** The moves as one sentence, for the note after the calendar stops */
export function stepsText(l: League, steps: Step[]) {
  if (!steps.length) return "";
  const name = (s: Step) => l.players[s.playerId].name;
  const list = (kinds: Step["kind"][], verb: string) => {
    const names = [...new Set(steps.filter((s) => kinds.includes(s.kind)).map(name))];
    if (!names.length) return [];
    const more = names.length > 3 ? ` and ${names.length - 3} more` : "";
    return [`${verb} ${names.slice(0, 3).join(", ")}${more}`];
  };
  const parts = [
    ...list(["recall"], "called up"),
    ...list(["sign"], "signed"),
    ...list(["down"], "sent down"),
    ...list(["waivers"], "requested waivers for"),
  ];
  return `Your assistant ${parts.join("; ")}.`;
}
/** Marks a player the assistant must never send down, or takes the mark away. */
export function toggleKeep(l: League, playerId: string): League {
  if (l.players[playerId]?.clubId !== l.user) throw Error("That player is not yours.");
  const now = l.assistant ?? { keep: [], called: [] };
  return {
    ...l,
    assistant: {
      ...now,
      keep: now.keep.includes(playerId)
        ? now.keep.filter((id) => id !== playerId)
        : [...now.keep, playerId],
    },
  };
}
export function letAssistantRun(l: League, on: boolean): League {
  const { off: _, ...now } = l.assistant ?? { keep: [], called: [] };
  return { ...l, assistant: on ? now : { ...now, off: true } };
}
