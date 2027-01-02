import type {
  Batch,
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

// A paused viewer can accept orders after it has drawn the opening frame, still
// at tick zero. A scripted engine instead consumes tick-zero orders before that
// frame. Keep both orders available without changing the recorded commands.
function afterOpening(played: SimulationEngine): SimulationEngine {
  const open: SimulationEngine["open"] = async (setup, log = []) => {
    const later = log.findIndex((c) => c.at !== 0);
    const count = later < 0 ? log.length : later;
    if (!count) return played.open(setup, log);
    const session = await played.open(setup, log.slice(count));
    let opening: Batch | undefined;
    try {
      opening = await session.advance(0);
      for (const { side, command } of log.slice(0, count)) {
        const receipt = await session.send(side, command);
        if (receipt.status !== "accepted") throw Error("The opening order could not be replayed.");
      }
    } catch (error) {
      session.close();
      throw error;
    }
    return {
      setup: session.setup,
      get time() {
        return session.time;
      },
      send: (side, command) => session.send(side, command),
      close: () => session.close(),
      report: () => session.report(),
      async advance(t) {
        const batch = await session.advance(t);
        if (!opening) return batch;
        const first = opening;
        opening = undefined;
        return {
          frames: first.frames.concat(batch.frames),
          states: first.states.concat(batch.states),
          events: first.events.concat(batch.events),
          done: batch.done,
        };
      },
    };
  };
  return {
    info: played.info,
    open,
    async result(setup, log) {
      const session = await open(setup, log);
      try {
        // Discard tracking samples as we verify instead of retaining a full game of frames.
        while (!(await session.advance(session.time + 60)).done);
        return session.report();
      } finally {
        session.close();
      }
    },
  };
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
  ) {
    // Preserve every already verified replay. Only a full saved fingerprint
    // can authorize the alternate ordering, never a score alone.
    if (a.log?.[0]?.at === 0 && a.digest && recipe === now.split(":")[0]) {
      const alternate = afterOpening(played);
      const report = await alternate.result(a.setup, a.log);
      if (report.score.join() === a.score.join() && digest(report) === a.digest) return alternate;
    }
    throw Error(
      "Playing this game again gave a different game, so the replay is not shown. Its result is kept.",
    );
  }
  return played;
}
