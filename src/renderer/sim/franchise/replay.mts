import type {
  MatchReport,
  MatchSetup,
  SimulationEngine,
  TimedCommand,
} from "../engine/contract.mts";
import { digest } from "../engine/digest.mts";
import type { Archive, Game, League } from "./types.mts";

/** What a finished game needs to be watched again. The engine is the one that played it. */
export const archive = (
  l: League,
  game: Pick<Game, "id" | "date">,
  setup: MatchSetup,
  log: TimedCommand[],
  report: MatchReport,
): Archive => ({
  key: l.id + "/" + game.id,
  gameId: game.id,
  season: l.season,
  date: game.date,
  setup,
  log,
  engine: { id: report.engine.id, version: report.engine.version },
  score: report.score,
  digest: digest(report),
  ...(report.pressureTrace && { pressureTrace: structuredClone(report.pressureTrace) }),
  ...(report.slotTime && { slotTime: structuredClone(report.slotTime) }),
});
// A rewind can reuse the slot and game IDs. The career holds the expected
// digest independently of the archive so a failed replacement cannot revive an old game.
function filedGame(l: League, id: string) {
  return (
    l.schedule.find((g) => g.id === id) ??
    l.preseason?.games.find((g) => g.id === id) ??
    l.affiliate.schedule.find((g) => g.id === id) ??
    l.cup?.games.find((g) => g.id === id)
  );
}

/** Only on the newly filed career, before publishing it. */
export function bindRecording(l: League, a: Archive) {
  const game = filedGame(l, a.gameId);
  const result = game && ("stage" in game ? game : game.result);
  if (result && a.digest) result.replayDigest = a.digest;
}

export function matchesRecording(l: League, a: Archive) {
  const game = filedGame(l, a.gameId);
  if (
    !game ||
    a.setup.matchId !== game.id ||
    game.date !== a.date ||
    a.key !== l.id + "/" + a.gameId
  )
    return false;
  const result = "stage" in game ? game : game.result;
  // Older results have no digest. Still check the score and the recorded engine.
  return (
    !!result?.score &&
    result.score[0] === a.score[0] &&
    result.score[1] === a.score[1] &&
    (!("engine" in result) || result.engine === a.engine.id + " " + a.engine.version) &&
    (result.replayDigest === undefined ||
      (!!result.replayDigest && result.replayDigest === a.digest))
  );
}

/**
 * Plays a recording again and throws unless it is the same game. Recordings from before digests
 * are checked by score alone. Returns the engine to watch it on. It never changes a career.
 */
export async function verify(
  a: Archive,
  engineFor: (played: Archive["engine"]) => SimulationEngine | undefined,
): Promise<SimulationEngine> {
  const played = engineFor(a.engine);
  if (!played)
    throw Error(
      `This game was played on ${a.engine.id} ${a.engine.version}, which this version of Project Chayka does not include. Its result is kept, but it cannot be watched.`,
    );
  const again = await played.result(a.setup, a.log);
  const recipe = a.digest?.split(":")[0];
  const now = digest(again);
  if (
    again.score.join() !== a.score.join() ||
    (a.digest && recipe === now.split(":")[0] && now !== a.digest)
  )
    throw Error(
      "Playing this game again gave a different game, so the replay is not shown. Its result is kept.",
    );
  return played;
}
