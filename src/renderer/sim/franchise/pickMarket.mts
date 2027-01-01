import { availableAtDraft } from "./draftEligibility.mts";
import { clamp, clubOf, contractSeason } from "./core.mts";
import { draftPriorities, needs, spotOf, type Spot } from "./draftRoom.mts";
import { draftOpinion } from "./draftVisits.mts";
import type { League, Pick, Deal } from "./types.mts";

// An alternative to keeping an early first must cover the opportunity to choose.
// Keep this separate from #198's neutral asset price and from compensation sheets.
type Candidate = { grade: number; spot: Spot };
function observedBoard(l: League, owner: string): Candidate[] {
  const records =
    l.draftVisits?.year === l.season + 1 ? l.draftVisits.clubs[owner]?.players : undefined;
  if (!records) return [];
  const picked = new Set(l.draft?.made.map((m) => m.playerId));
  const board: Candidate[] = [];
  for (const p of Object.values(l.players)) {
    if (!availableAtDraft(l, p) || picked.has(p.id)) continue;
    // A partial field cannot map a report to a guaranteed pick number.
    const record = records[p.id];
    if (!record) return [];
    const { now, peak } = draftOpinion(l, record);
    const spot = spotOf(p);
    board.push({
      spot,
      grade: 0.38 * now + 0.62 * peak - (spot === "G" ? 3 : 0),
    });
  }
  return board.sort((a, b) => b.grade - a.grade || a.spot.localeCompare(b.spot));
}

// Reuse only inside a single counteroffer search. The league can mutate between calls.
export function draftEvidence(l: League, owner: string) {
  let snapshot: { board: Candidate[]; priority: ReturnType<typeof draftPriorities> } | undefined;
  return () => {
    if (snapshot) return snapshot;
    const board = observedBoard(l, owner);
    return (snapshot = {
      board,
      priority: board.length ? draftPriorities(l, owner, needs(l, "Media").get(owner)!) : () => 0,
    });
  };
}
export function firstRoundCost(
  l: League,
  deal: Deal,
  locked: Set<string>,
  read: ReturnType<typeof draftEvidence>,
) {
  const owner = deal.clubs[1],
    sent = deal.picks[1];
  // A single trade-down can preserve the same tier. Only credit a guaranteed
  // current first and never assume where an unresolved pick will land.
  const fallback =
    l.draft &&
    l.picks.filter((k) => k.year === l.season + 1 && k.round === 1 && sent.includes(k.id))
      .length === 1
      ? Math.min(
          ...deal.picks[0].flatMap((id) => {
            const k = l.picks.find((x) => x.id === id);
            if (!k || k.round !== 1 || k.year !== l.season + 1 || deal.terms?.[id]) return [];
            const at = l.draft!.order.indexOf(k.original);
            return at >= 0 ? [at] : [];
          }),
        )
      : Infinity;
  const plan = l.config.clubIdentity ? clubOf(l, owner).plan : "Building";
  const direction = plan === "Rebuilding" ? 1.25 : plan === "Contending" ? 0.8 : 1;
  // Slot is zero-based. Only evaluate opportunities that can actually convey.
  return (pick: Pick, slot: number) => {
    // Early access fades continuously. A return within the same public tier
    // has the most room to replace an option around mid-round.
    const progress = slot / Math.max(1, l.clubs.length - 1);
    const leverage = (1 - progress) ** 3;
    let flexibility = 0;
    const wait = Math.max(0, pick.year - contractSeason(l) - 1);
    const own = pick.original === owner;
    const scarce = !l.picks.some(
      (k) =>
        k.id !== pick.id &&
        k.year === pick.year &&
        k.round === 1 &&
        k.owner === owner &&
        !locked.has(k.id) &&
        !l.draft?.made.some((m) => m.pickId === k.id) &&
        !sent.includes(k.id),
    );
    const option = 0.075 + (own ? 0.025 : 0) + (scarce ? 0.04 : 0);
    let context = 0;
    let loss = !wait && fallback <= slot ? 0 : 1;
    if (!wait) {
      const { board, priority } = read();
      const index = slot - (l.draft?.made.length ?? 0);
      const target = board[index];
      if (target) {
        // Use a small range of plausible targets. A flat board makes trading down easier.
        const tier = board.slice(index, index + 3).filter((p) => target.grade - p.grade <= 1.5);
        const fit = Math.max(...tier.map((p) => priority(p.spot, "Low"))) * 4;
        const alternative = board[index + 5];
        const back = board[index + fallback - slot];
        if (back && fallback > slot) {
          // Similar club estimates support a range of substitutes. Moving
          // farther or leaving a position of need still carries a cost.
          const gap = target.grade - back.grade;
          const overlap = clamp(1 - gap / 3, 0, 1);
          const distance = (fallback - slot) / Math.max(1, l.clubs.length - 1);
          loss = 1 - overlap * (1 - distance);
          flexibility = 0.12 * 4 * progress * (1 - progress) * overlap * (1 - fit) * (1 - distance);
        }
        const drop = alternative ? clamp((target.grade - alternative.grade) / 5, 0, 1) : 0;
        const strength = clamp((target.grade - 79) / 6, -1, 1);
        context = 0.07 * fit + 0.1 * drop + 0.08 * strength;
      }
    }
    // No current-class grades on future picks. Before the draw, integrate
    // over the existing standings forecast and regress uncertain upside.
    const certainty = wait ? 0.5 ** wait : l.draft ? 1 : 0.7;
    return (
      1 + leverage * direction * certainty * loss * Math.max(0, option + context) - flexibility
    );
  };
}

// When trading a first, a weak lead asset makes smaller additions less useful.
// Full credit near parity, then taper extras with the quality gap. Each fourth or later
// pick competes for scouting time and future contract slots. Keep returns
// positive and order independent, without a hard asset-count veto.
export function pickCredits(values: number[], first: number, player: number, preference = 1) {
  values.sort((a, b) => b - a);
  // A second valuable option can bridge a drop in the middle of the first.
  // Very early selections and packages led by late picks retain the steep
  // discount. Avoid paying twice for the same option in a one-pick offer.
  const lead = Math.max(player, values[0] ?? 0);
  const support = player >= (values[0] ?? 0) ? values[0] : Math.max(player, values[1] ?? 0);
  // Keep this relative to the asking price so a club's general preference
  // for picks doesn't count twice. The lead must still cover a material share.
  const bridge =
    first > 0
      ? clamp(((support ?? 0) / first - 0.22) / 0.15, 0, 1) *
        clamp(((support ?? 0) / preference - 3.15) / 2.5, 0, 1)
      : 0;
  const quality = first > 0 ? Math.min(1, lead / ((0.7 - 0.29 * bridge) * first)) ** 3 : 1;
  return values.map((v, i) => v * quality ** i * 0.4 ** Math.max(0, i - 2));
}
