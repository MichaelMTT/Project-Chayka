import { linkedSkills } from "../../scripts/linkedSkills238.mjs";
import { profile } from "../../scripts/firstProfile238.mjs";
import { synthetic } from "../../scripts/sprintSkills238.mts";
import { binding, prepare, route, seal, job } from "./transport238.mts";
import { pack } from "./transportCodec238.mjs";

// Explicit test-only choice. The current league, including any real or unlinked
// player identity, is consulted every time. Never export a private vector to UI.
import { engineFor } from "../../src/renderer/sim/engine/registry.mts";
export function careerRoute(league, selected, send = job, records = new Map()) {
  const arm = "linked";
  if (!selected || engineFor(selected) !== route)
    throw Error("An exact preview selection is required");
  if (!["neutral", "unknown", "cohort", "profile", "linked"].includes(arm))
    throw Error("Unsupported career arm");
  const pending = new WeakMap();
  const {
    id,
    config: { seed: originSeed },
  } = league();
  function checkCareer(current) {
    if (current.id !== id || current.config.seed !== originSeed)
      throw Error("Preview runner belongs to a different career");
  }
  function snapshot(raw, current) {
    checkCareer(current);
    const seed = current.config.seed;
    const vector = synthetic(raw, {
      seed,
      arm: ["profile", "linked"].includes(arm) ? "unknown" : arm,
    });
    const fallback = synthetic(raw, { seed, arm: "unknown" });
    const players = vector.players.map((p, i) => {
      const known = current.players[p.player];
      if (arm === "linked") {
        const skills = linkedSkills(current, known, records);
        return Object.keys(skills).length ? { player: p.player, skills } : fallback.players[i];
      }
      if (arm === "profile") {
        const prior = profile(current, known);
        return prior ? { player: p.player, skills: prior.skills } : fallback.players[i];
      }
      return current.source?.kind === "original" && known?.id === p.player && !known.real
        ? p
        : fallback.players[i];
    });
    return prepare(raw, { ...vector, players });
  }
  const runner = {
    info: route.info,
    resultForLeague(current, raw) {
      return runner.result(raw, [], current);
    },
    async result(raw, log = [], current = league()) {
      const { season } = current;
      const setup = snapshot(raw, current);
      const data = { engine: { id: route.info.id, version: route.info.version }, setup, log };
      const hash = await binding(data);
      const response = await send(structuredClone(data));
      if (
        response.error ||
        response.before !== hash ||
        response.report?.engine.version !== route.info.version
      )
        throw Error(response.error || "Wrong worker response");
      pending.set(raw, { season, setup, log: structuredClone(log), report: response.report });
      return response.report;
    },
    async open(raw, log = []) {
      const current = league();
      const { season } = current;
      const setup = snapshot(raw, current);
      // This is a live career. Rewind supplies an accepted prefix to replay
      // before the next order. Sealed recordings use playback() instead.
      const accepted = structuredClone(log);
      const lastPriorTick = accepted.at(-1)?.at;
      const session = await route.open(setup, structuredClone(accepted));
      return {
        ...session,
        async send(side, command) {
          // A command at time T runs before advancing beyond T.
          if (lastPriorTick !== undefined && session.time <= lastPriorTick)
            throw Error("Live command history has not finished replaying.");
          const r = await session.send(side, command);
          if (r.status === "accepted")
            accepted.push(structuredClone({ at: r.at, side: r.side, command: r.command }));
          return r;
        },
        report() {
          const report = session.report();
          pending.set(raw, { season, setup, log: structuredClone(accepted), report });
          return report;
        },
        setup: raw,
        get time() {
          return session.time;
        },
      };
    },
  };
  async function save(l, g, raw, r) {
    checkCareer(l);
    const match = pending.get(raw);
    if (!match || match.report !== r) throw Error("Missing or mismatched calendar game");
    pending.delete(raw);
    // Calendar saves can be deferred until after the day has advanced.
    return pack(await seal({ id, season: match.season }, g, match.setup, match.log, r));
  }
  return { runner, save };
}
