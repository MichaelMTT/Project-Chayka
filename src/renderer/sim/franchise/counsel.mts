import { isYou } from "./coach.mts";
import type { Lines } from "../engine/contract.mts";
import { fitForLineup, lineupSpot } from "./advice.mts";
import type { BriefingItem } from "./briefing.mts";
import { ageOf, clubOf, healthy, overall, quality, roster } from "./core.mts";
import { bestLines, fit, repairLines, slots } from "./lines.mts";
import { project } from "./market.mts";
import { projections } from "./projections.mts";
import { promiseHelp } from "./promises.mts";
import type { Deal, League, Player, Staff, StaffRole } from "./types.mts";

export type Opinion = { role: StaffRole; staff?: Staff; yes?: boolean; text: string };

function opinion(l: League, role: StaffRole, view: () => { yes?: boolean; text: string }): Opinion {
  const at = (post: StaffRole) => l.staff.find((s) => s.clubId === l.user && s.role === post);
  let staff = at(role);
  // Nobody asks themselves. The assistant speaks up when the user is the head coach.
  if (staff && isYou(staff)) staff = at((role = "Assistant coach"));
  return staff ? { role, staff, ...view() } : { role, text: "" };
}

const strongest = (l: League, ids: string[]) =>
  ids
    .map((id) => l.players[id])
    .filter(Boolean)
    .sort((a, b) => quality(b) - quality(a) || a.id.localeCompare(b.id))[0];

type Spot = NonNullable<ReturnType<typeof lineupSpot>>;
function place({ unit, row }: Spot, current = false) {
  if (unit === "goalies") {
    if (row === 0) return current ? "starts" : "start";
    return current ? "is the backup" : "be the backup";
  }
  return `${current ? "plays" : "play"} on ${unit === "forwards" ? "line" : "pair"} ${row + 1}`;
}
function absence(l: League, p: Player) {
  if (!healthy(l, p)) return ` ${p.name} is hurt.`;
  return p.suspension ? ` ${p.name} is suspended.` : "";
}

const best = (l: League) => bestLines(l, clubOf(l, l.user));
const fitRoster = (l: League) => fitForLineup(l, roster(l, l.user));
const shortLineup = "You do not have enough players for a full lineup, so this is hard to judge.";

function comparison(l: League) {
  const before = best(l);
  if (before) return { ready: l, before };
  const ready = fitRoster(l);
  return { ready, before: ready === l ? null : best(ready) };
}

function lineupScore(l: League, lines: Lines) {
  // Top lines, top pairs and the starting goalie have more ice time.
  const weights = { forwards: [1.3, 1.1, 0.9, 0.7], defence: [1.2, 1, 0.8] };
  const skaters = (["forwards", "defence"] as const).reduce(
    (sum, unit) =>
      sum +
      lines[unit].reduce(
        (total, row, i) =>
          total +
          weights[unit][i] * row.reduce((n, id, j) => n + fit(l.players[id], slots[unit][j]), 0),
        0,
      ),
    0,
  );
  return (
    skaters +
    1.35 * overall(l.players[lines.goalies[0]]) +
    0.65 * overall(l.players[lines.goalies[1]])
  );
}

function trade(l: League, deal: Deal) {
  const side = deal.clubs.indexOf(l.user);
  if (side < 0) return [];
  return [
    opinion(l, "Head coach", () => {
      const incoming = deal.players[1 - side],
        outgoing = deal.players[side];
      const players = [...incoming, ...outgoing].map((id) => l.players[id]);
      if (!players.every(Boolean)) return { text: "The lineup is about the same." };
      const base = comparison(l);
      const absences = players.map((p) => absence(l, p)).join("");
      if (!base.before) return { text: shortLineup + absences };
      if (!players.length && !Object.keys(deal.moves ?? {}).length)
        return { text: "This trade does not change your lineup." };

      let ready = fitForLineup(base.ready, players);
      let before = ready === base.ready ? base.before : best(ready);
      let { after } = project(ready, deal);
      let lines = best(after);
      if (base.ready !== l || !lines) {
        const fitAfter = fitRoster(after);
        if (fitAfter !== after) {
          after = fitAfter;
          lines = best(after);
          const fitBefore = fitRoster(ready);
          if (fitBefore !== ready) {
            ready = fitBefore;
            before = best(ready);
          }
        }
      }
      if (!before) return { text: shortLineup + absences };
      const delta = lines ? lineupScore(after, lines) - lineupScore(ready, before) : 0;
      const yes = !lines ? false : Math.abs(delta) >= 3 ? delta > 0 : undefined;

      const describe = (p: Player | undefined, lineup: Lines | null, joins: boolean) => {
        if (!p) return "";
        const spot = lineupSpot(lineup, p.id);
        const action = joins
          ? `would ${spot ? place(spot) : "sit out"}`
          : spot
            ? place(spot, true)
            : "sits out";
        return ` ${p.name} ${action}.`;
      };
      const moved =
        incoming.some((id) => lineupSpot(lines, id)) ||
        outgoing.some((id) => lineupSpot(before, id));
      const text = !lines
        ? "This trade leaves you short of players for a full lineup."
        : yes === true
          ? "Your lineup improves."
          : yes === false
            ? "Your lineup gets weaker."
            : moved
              ? "Your lineup is about the same."
              : "This trade does not change your lineup.";
      // When somebody is missing the club has no lines today, so use those it plays when all are fit.
      const club = clubOf(l, l.user);
      const current = outgoing.length
        ? (repairLines(l, club).lines ?? repairLines(fitRoster(l), club).lines)
        : null;
      return {
        ...(yes !== undefined && { yes }),
        text:
          text +
          (lines ? describe(strongest(l, incoming), lines, true) : "") +
          (current ? describe(strongest(l, outgoing), current, false) : "") +
          absences,
      };
    }),
  ];
}

function withPlayer(l: League, p: Player): League {
  return {
    ...l,
    players: {
      ...l.players,
      [p.id]: { ...p, clubId: l.user, status: "club", injury: null, suspension: null },
    },
  };
}

function coach(l: League, p: Player, { ready, before }: ReturnType<typeof comparison>) {
  const hurt = absence(l, p);
  if (!before) return { text: shortLineup + hurt };
  const spot = lineupSpot(best(withPlayer(ready, p)), p.id);
  if (!spot) return { yes: false, text: `${p.name} would sit out.${hurt}` };
  const without = best({
    ...ready,
    players: { ...ready.players, [p.id]: { ...p, clubId: null } },
  });
  const instead =
    without &&
    (spot.unit === "goalies" ? without.goalies[spot.row] : without[spot.unit][spot.row][spot.slot]);
  return {
    yes: true,
    text: `${p.name} would ${place(spot)}. ${instead ? `${l.players[instead].name} plays there without them.` : "Without them, you are short a player."}${hurt}`,
  };
}

function scout(l: League, p: Player, { ready, before }: ReturnType<typeof comparison>) {
  // The same estimate as on the player's card, so the two never contradict each other.
  const estimate = projections(l)(p);
  const [low, high] = estimate.range;
  const lift = Math.max(0, Math.round((low + high) / 2) - overall(p));
  const ratings = { ...p.ratings };
  for (const key of Object.keys(ratings) as (keyof typeof ratings)[]) ratings[key] += lift;
  const yes = before ? !!lineupSpot(best(withPlayer(ready, { ...p, ratings })), p.id) : undefined;
  const range = low === high ? String(low) : `${low}–${high}`;
  const confidence = estimate.confidence ? `, ${estimate.confidence.toLowerCase()} confidence` : "";
  return {
    ...(yes !== undefined && { yes }),
    text: `${p.name}: ${range}${confidence}. ${yes === undefined ? shortLineup : yes ? "Expected to make your lineup in time." : "Unlikely to make your lineup in time."}${absence(l, p)}`,
  };
}

/** Opinions in briefing order. The head coach speaks first when there is a lineup decision. */
export function counsel(l: League, item: BriefingItem): Opinion[] {
  const q = "question" in item ? item.question : undefined;
  if (q?.kind === "offer") return trade(l, q.deal);
  const p = q ? strongest(l, q.players) : item.playerId ? l.players[item.playerId] : undefined;
  if (!p) return [];
  if (item.id === `promise-${p.id}` && p.promise) {
    const role = p.position === "G" ? "Goalie coach" : "Assistant coach";
    const staff = l.staff.find((s) => s.clubId === l.user && s.role === role);
    return [{ role, ...(staff && { staff }), text: promiseHelp(p.promise) }];
  }
  let base: ReturnType<typeof comparison> | undefined;
  const lineup = () => (base ??= comparison(l));
  if (item.id === "rights") return [opinion(l, "Scout", () => scout(l, p, lineup()))];
  return [
    opinion(l, "Head coach", () => coach(l, p, lineup())),
    ...(ageOf(l, p) <= 24 ? [opinion(l, "Scout", () => scout(l, p, lineup()))] : []),
  ];
}
