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
