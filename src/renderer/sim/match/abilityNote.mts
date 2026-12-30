import type { MatchEvent, Side } from "../engine/contract.mts";
import type { MatchController } from "./controller.mts";

type LiveGame = {
  match: Pick<MatchController, "engine" | "setup" | "recorded" | "time" | "seen" | "events">;
  side: Side | null;
  game?: { id: string; home: string; away: string };
};

/**
 * On demand for one selected play on the user's bench, including instant replay.
 * Only 0.29 actions with an unconditional modifier after the event's preconditions
 * are known. Never infer ownership from an old save, or write to the recording.
 */
export function abilityNote(
  { match, side, game }: LiveGame,
  userClub: string,
  event: MatchEvent,
): string | undefined {
  const { engine, setup } = match;
  if (
    !game ||
    !side ||
    match.recorded ||
    engine.preview ||
    engine.id !== "blue-line-live" ||
    engine.version !== "0.29.0" ||
    game.id !== setup.matchId ||
    game[side] !== userClub ||
    game.home === game.away ||
    setup.teams[0].clubId !== game.home ||
    setup.teams[1].clubId !== game.away ||
    event.type !== "shot" ||
    event.side !== (side === "home" ? "away" : "home") ||
    !event.other ||
    event.t > Math.min(match.time, match.seen) ||
    !match.events().includes(event)
  )
    return;

  const own = setup.teams[side === "home" ? 0 : 1];
  const other = setup.teams[side === "home" ? 1 : 0];
  const players = own.players.filter((p) => p.id === event.other);
  if (players.length !== 1 || other.players.some((p) => p.id === event.other)) return;
  const player = players[0];
  // In live.fire the successful blocker passed the lane test and a roll with
  // this modifier. A save always reaches live.flyShot's separate cover check.
  const block = event.outcome === "blocked" && player.position !== "G";
  const cover = event.outcome === "saved" && player.position === "G";
  if (!block && !cover) return;
  const key = block ? "block" : "smother";
  const skills = player.abilities?.filter((a) => a.key === key);
  if (skills?.length !== 1 || ![1, 2, 3].includes(skills[0].tier)) return;
  return block
    ? `Shot blocker gave ${player.name} a bonus in the shooting lane.`
    : `Smother improved ${player.name}’s chance of covering the puck after this save.`;
}
