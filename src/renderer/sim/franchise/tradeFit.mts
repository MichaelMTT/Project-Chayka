import { available, group, roster } from "./core.mts";
import { listedPositions } from "./positions.mts";
import type { League, Player, Position, SeasonLine } from "./types.mts";

export type FitSignal = {
  source: "Team tactics" | "Observed usage";
  reason: string;
  metric: "Shots per 60" | "Blocks per 60";
  playerRate: number;
  leagueRate: number;
  rosterRate: number | null;
  comparison: "Above" | "Typical" | "Below";
};
export type TradeFit = {
  label: "Match" | "Typical" | "Mixed" | "Different profile" | "Unknown";
  confidence: "Moderate" | "Low" | "Unknown";
  signals: FitSignal[];
  need: string;
  explanation: string;
  games: number;
};

// A listed-position opening is narrower than permission to dress out of position.
// Try reassignment before counting a vacancy. A C/LW can cover either, never both.
const slots: Position[] = [
  ...Array<Position>(4).fill("C"),
  ...Array<Position>(4).fill("LW"),
  ...Array<Position>(4).fill("RW"),
  "LD",
  "LD",
  "LD",
  "RD",
  "RD",
  "RD",
  "G",
  "G",
];
function opening(ready: Player[], candidate: Player) {
  const filled = new Map<number, Player>();
  function place(p: Player, seen: Set<number>): Position | undefined {
    // Prefer the primary position when both arrangements are possible.
    for (const pos of [p.position, p.alternate]) {
      if (!pos) continue;
      for (const [i, slot] of slots.entries()) {
        if (seen.has(i) || slot !== pos) continue;
        seen.add(i);
        const other = filled.get(i);
        if (!other || place(other, seen)) {
          filled.set(i, p);
          return pos;
        }
      }
    }
  }
  for (const p of ready) if (p.id !== candidate.id) place(p, new Set());
  return place(candidate, new Set());
}
const unit = (p: Player) => (group(p.position) === "D" ? "D" : p.position === "G" ? "G" : "F");
// Current NHL regular-season observations only. Conservative display cutoffs,
// not calibrated estimates of skill, coach approval or trade acceptance.
const enough = (s: SeasonLine | undefined): s is SeasonLine =>
  !!s && Number.isSafeInteger(s.gp) && s.gp >= 10 && Number.isFinite(s.toi) && s.toi >= 6000;
type Metric = "sog" | "blocks";
const valid = (s: SeasonLine, k: Metric) => Number.isSafeInteger(s[k]) && s[k] >= 0;
function rate(rows: SeasonLine[], k: Metric, min: number) {
  const seen = rows.filter((s) => valid(s, k));
  if (seen.length < min) return null;
  return (3600 * seen.reduce((a, s) => a + s[k], 0)) / seen.reduce((a, s) => a + s.toi, 0);
}

/** Build once per receiving club and outgoing selection. Public role usage is
 * available for either club. Only the user's own tactical settings are visible.
 * Scouting ranges describe ability and growth, not shots or defensive usage. */
export function tradeFitsAt(l: League, clubId: string, outgoing: readonly string[] = []) {
  const club = l.clubs.find((c) => c.id === clubId);
  const ready = roster(l, clubId).filter((p) => available(l, p) && !outgoing.includes(p.id));
  const rows = Object.entries(l.stats ?? {}).filter(
    ([id, s]) => l.players[id] && s?.season === l.season && !s.playoffs && enough(s),
  );
  const profiles = (role: "D" | "F") => {
    const peers = rows.filter(([id]) => unit(l.players[id]) === role).map(([, s]) => s);
    const home = ready
      .filter((p) => unit(p) === role)
      .map((p) => l.stats?.[p.id])
      .filter((s) => enough(s) && s.season === l.season && !s.playoffs);
    const context = (k: Metric) => ({ league: rate(peers, k, 8), team: rate(home, k, 3) });
    return { sog: context("sog"), blocks: context("blocks") };
  };
  const byRole = { F: profiles("F"), D: profiles("D") };
  return (p: Player): TradeFit => {
    const unknown = (explanation: string, need = "Unknown", games = 0): TradeFit => ({
      label: "Unknown",
      confidence: "Unknown",
      signals: [],
      explanation,
      need,
      games,
    });
    if (!club || l.level || p.status === "pool" || p.status === "retired")
      return unknown("Use a current NHL trade candidate and receiving club.");
    const slot = opening(ready, p);
    const need = slot
      ? "Opening at " + slot
      : "Listed positions covered (" + listedPositions(p) + ")";
    const role = unit(p);
    if (role === "G") return unknown("Skater tactics do not establish a goalie fit.", need);
    const s = l.stats?.[p.id];
    if (!s || s.season !== l.season || s.playoffs || !enough(s))
      return unknown("Needs 10 NHL games and 100 minutes this regular season.", need);
    const signals: FitSignal[] = [];
    const tactics = clubId === l.user ? club.tactics : undefined;
    const compare = (k: Metric, tactic?: string) => {
      const { league, team } = byRole[role][k];
      if (!league || !valid(s, k)) return;
      if (!tactic && (team === null || team < league * 1.2)) return;
      const playerRate = (s[k] * 3600) / s.toi;
      signals.push({
        source: tactic ? "Team tactics" : "Observed usage",
        reason:
          tactic ??
          (role === "D" ? "Defensemen" : "Forwards") +
            " on this roster average more " +
            (k === "sog" ? "shots" : "blocks") +
            " than league peers.",
        metric: k === "sog" ? "Shots per 60" : "Blocks per 60",
        playerRate,
        leagueRate: league,
        rosterRate: team,
        comparison:
          playerRate > league * 1.15 ? "Above" : playerRate < league * 0.85 ? "Below" : "Typical",
      });
    };
    if (tactics?.shooting !== "Selective" && tactics?.shooting !== "Work for the best chance")
      compare(
        "sog",
        role === "D" && tactics?.offence === "Point shots"
          ? "Point shots"
          : tactics?.shooting === "Shoot more" || tactics?.shooting === "Shoot on sight"
            ? tactics.shooting
            : undefined,
      );
    compare("blocks", tactics?.coverage === "Collapse" ? "Collapse" : undefined);
    if (!signals.length)
      return unknown("No supported tactical comparison with enough public evidence.", need, s.gp);
    const label = signals.every((x) => x.comparison === "Above")
      ? "Match"
      : signals.every((x) => x.comparison === "Below")
        ? "Different profile"
        : signals.every((x) => x.comparison === "Typical")
          ? "Typical"
          : "Mixed";
    return {
      label,
      confidence:
        s.gp >= 25 && s.toi >= 18000 && signals.every((x) => x.source === "Team tactics")
          ? "Moderate"
          : "Low",
      signals,
      need,
      games: s.gp,
      explanation:
        "Current NHL regular season compared with league " +
        (role === "D" ? "defensemen." : "forwards."),
    };
  };
}
