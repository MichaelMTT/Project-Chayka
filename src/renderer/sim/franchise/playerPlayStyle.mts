import type { League, Player, SeasonLine } from "./types.mts";

type Skill = "Shooting" | "Playmaking";
const role = (position: Player["position"]) =>
  position === "G"
    ? null
    : position === "C"
      ? "Center"
      : position.endsWith("D")
        ? "Defense"
        : "Wing";

function recordedChoices(line: SeasonLine | undefined, season: number) {
  if (
    !line ||
    line.season !== season ||
    line.playoffs ||
    !Number.isSafeInteger(line.gp) ||
    line.gp < 8 ||
    !Number.isFinite(line.toi) ||
    line.toi < line.gp * 300 ||
    !Number.isSafeInteger(line.attempts) ||
    line.attempts < 0 ||
    !Number.isSafeInteger(line.passes) ||
    line.passes < 30 ||
    !Number.isSafeInteger(line.attempts + line.passes) ||
    line.attempts + line.passes < 200
  )
    return null;
  return { games: line.gp, shots: line.attempts, passes: line.passes };
}

function skillProfile(
  p: Player,
  viewer: string,
): { primary: Skill; secondary: Skill | null } | null {
  if (p.status !== "club" || p.clubId !== viewer || !p.contract || p.estimatedRating) return null;
  const { shooting, passing } = p.ratings;
  if (![shooting, passing].every((n) => Number.isFinite(n) && n >= 30 && n <= 99)) return null;
  // Preserve a close second strength. Ties are represented separately from a primary style.
  if (shooting === passing) return null;
  const primary = shooting > passing ? "Shooting" : "Playmaking";
  return {
    primary,
    secondary:
      Math.abs(shooting - passing) <= 6
        ? primary === "Shooting"
          ? "Playmaking"
          : "Shooting"
        : null,
  };
}

/** A profile read model for regular-season NHL skaters. Neither output is used for gameplay. */
export function playerPlayStyle(l: League, id: string) {
  const p = l.players[id];
  const position = p && role(p.position);
  if (!position || l.level || (p.status !== "club" && p.status !== "free")) return null;

  const skills = skillProfile(p, l.user);
  const sample = recordedChoices(l.stats[id], l.season);
  if (!sample) return { skills, observed: null };
  const peers = Object.entries(l.stats).flatMap(([peerId, line]) => {
    const peer = l.players[peerId];
    const peerSample =
      peerId !== id && peer && role(peer.position) === position && recordedChoices(line, l.season);
    return peerSample ? [peerSample.shots / (peerSample.shots + peerSample.passes)] : [];
  });
  if (peers.length < 6) return { skills, observed: null };

  // Compare to the current season's typical skater at the same position. A useful
  // comparison needs a margin beyond the middle spread measured in generated games.
  peers.sort((a, b) => a - b);
  const middle = Math.floor(peers.length / 2);
  const reference = (peers[middle] + peers[Math.floor((peers.length - 1) / 2)]) / 2;
  // Shrink sparse individual samples toward the peer baseline by 100 attempts.
  const events = sample.shots + sample.passes;
  const adjusted = (sample.shots + 100 * reference) / (events + 100);
  const difference = adjusted - reference;
  const observed = {
    ...sample,
    season: l.season,
    position,
    peers: peers.length,
    tendency:
      difference > 0.02
        ? "Higher shot share"
        : difference < -0.02
          ? "Higher pass share"
          : "Shot and pass mix",
    confidence: sample.games >= 20 && events >= 450 ? "Moderate" : "Low",
  } as const;
  return { skills, observed };
}

type RecordedAction = "hits" | "blocks" | "takeaways";

function actionLine(line: SeasonLine | undefined, season: number) {
  return line &&
    line.season === season &&
    !line.playoffs &&
    Number.isSafeInteger(line.gp) &&
    line.gp >= 8 &&
    Number.isFinite(line.toi) &&
    line.toi >= Math.max(7200, line.gp * 300)
    ? line
    : null;
}

const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0;

/**
 * Describe recorded outcomes from current NHL games. Deployment and opportunity
 * affect these rates, so they do not establish forechecking or defensive skill.
 */
export function recordedActionStyles(l: League, id: string) {
  const p = l.players[id];
  const position = p && role(p.position);
  if (!position || l.level || (p.status !== "club" && p.status !== "free")) return null;
  const sample = actionLine(l.stats[id], l.season);
  if (!sample) return null;
  const peers = Object.entries(l.stats).flatMap(([peerId, line]) => {
    const peer = l.players[peerId];
    const compared =
      peerId !== id && peer && role(peer.position) === position && actionLine(line, l.season);
    return compared ? [compared] : [];
  });

  function measure(action: RecordedAction, tendency: string) {
    if (!sample || !validCount(sample[action]) || sample[action] < 8) return null;
    const valid = peers.filter((line) => validCount(line[action]));
    if (valid.filter((line) => line[action] > 0).length < 6) return null;
    const rates = valid.map((line) => (line[action] * 3600) / line.toi).sort((a, b) => a - b);
    const median =
      (rates[Math.floor(rates.length / 2)] + rates[Math.floor((rates.length - 1) / 2)]) / 2;
    const upper = rates[Math.floor((rates.length - 1) * 0.75)];
    const hours = sample.toi / 3600;
    const count = sample[action];
    // Regress toward the positional median by two hours. Require both upper-quartile
    // rate and a 25% or half-event advantage over typical play, whichever is larger.
    const adjusted = (count + 2 * median) / (hours + 2);
    return {
      count,
      per60: Math.round((count / hours) * 10) / 10,
      peers: rates.length,
      tendency: adjusted > Math.max(upper, median + Math.max(0.5, median * 0.25)) ? tendency : null,
      confidence: sample.gp >= 20 && hours >= 5 && count >= 20 ? "Moderate" : "Low",
    } as const;
  }

  const hits = measure("hits", "More recorded hits");
  const blocks = measure("blocks", "More recorded blocks");
  const takeaways = measure("takeaways", "More recorded takeaways");
  return hits || blocks || takeaways
    ? { season: l.season, position, games: sample.gp, hits, blocks, takeaways }
    : null;
}
