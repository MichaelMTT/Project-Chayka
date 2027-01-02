import { LiveMatch } from "./live.mts";
import {
  abilityList,
  checkLines,
  checkSheet,
  CONTRACT_VERSION,
  instructionChoices,
  sideIndex,
  tacticChoices,
  type Command,
  type EngineInfo,
  type MatchEvent,
  type MatchRule,
  type MatchSession,
  type MatchSetup,
  type Receipt,
  type SimulationEngine,
  type TimedCommand,
} from "../../src/renderer/sim/engine/contract.mts";

/** Raise the version with every change to how games play, and freeze the last released one first. */
const info: EngineInfo = {
  id: "blue-line-live",
  name: "Blue Line Live",
  version: "0.36.0-lab.draw204-9c1b65ecd851b8d9",
  contract: CONTRACT_VERSION,
  preview: true,
  models: [
    "next-unit",
    "matching",
    "instruction",
    "tactics",
    "lines",
    "goalie",
    "empty-net",
    "timeout",
  ],
};
const TICKS = 10;
const badRule = (r: MatchRule) => {
  const size = r.unit === "forwards" ? 4 : r.unit === "defence" ? 3 : 0;
  return [r.ours, r.theirs].some((k) => !Number.isInteger(k) || k < 0 || k >= size);
};
const badChoice = (choices: Record<string, readonly string[]>, value: object) =>
  Object.entries(value).some(([k, v]) => !choices[k]?.includes(v as string));

function check(setup: MatchSetup) {
  const ids = setup.teams.flatMap((t) => t.players.map((p) => p.id));
  if (
    new Set(ids).size !== ids.length ||
    setup.teams[0].clubId === setup.teams[1].clubId ||
    !Number.isInteger(setup.seed)
  )
    throw Error("Invalid game ID.");
  const { overtime } = setup.rules;
  if (
    overtime &&
    (![0, 3, 4, 5].includes(overtime.skaters) ||
      typeof overtime.shootout !== "boolean" ||
      (!overtime.skaters && overtime.shootout))
  )
    throw Error("Invalid overtime rule.");
  const within = (list: (number | undefined)[], top: number) =>
    list.every((v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= top));
  for (const t of setup.teams) {
    if (t.players.some((p) => !within(Object.values(p.ratings), 99) || !within([p.freshness], 100)))
      throw Error("Invalid rating.");
    if (
      !within(
        t.players.map((p) => p.fragility),
        5,
      )
    )
      throw Error("Invalid fragility.");
    for (const a of t.players.flatMap((p) => p.abilities ?? []))
      if (!abilityList.includes(a.key) || ![1, 2, 3].includes(a.tier))
        throw Error("Invalid ability.");
    if (
      t.iceTime &&
      (t.iceTime.forwards.length !== 4 ||
        t.iceTime.defence.length !== 3 ||
        !within([...t.iceTime.forwards, ...t.iceTime.defence, t.iceTime.powerPlay], 100))
    )
      throw Error("Invalid ice time.");
    if (!within(Object.values(t.staff ?? {}), 99)) throw Error("Invalid staff rating.");
    if (t.chemistry && !within([...t.chemistry.forwards, ...t.chemistry.defence], 100))
      throw Error("Invalid chemistry.");
    if (t.adapts !== undefined && typeof t.adapts !== "boolean")
      throw Error("Invalid bench setting.");
    if (t.matching.some(badRule)) throw Error("Invalid matching rule.");
    if (badChoice(tacticChoices, t.tactics)) throw Error("Invalid tactic.");
    const issues = checkSheet(t);
    if (issues.length) throw Error(issues.join(" "));
  }
}
function session(input: MatchSetup, tape: TimedCommand[] = [], tracking = true): MatchSession {
  const setup = structuredClone(input),
    script = structuredClone(tape);
  check(setup);
  script.forEach((v, i) => {
    if (
      !(v.at >= 0) ||
      Math.abs(v.at * TICKS - Math.round(v.at * TICKS)) > 1e-6 ||
      (i && v.at < script[i - 1].at)
    )
      throw Error("Invalid replay time.");
  });
  // The match gets its own copy, so its lines and tactics can change without touching the setup.
  const game = new LiveMatch(structuredClone(setup), tracking);
  const tactics = setup.teams.map((t) => ({ ...t.tactics }));
  const history: MatchEvent[] = [];
  let closed = false,
    cursor = 0;

  function send(side: Receipt["side"], command: Command): Receipt {
    const receipt: Receipt = {
      side,
      command: structuredClone(command),
      at: game.time,
      period: game.period,
      clock: game.clock / TICKS,
      status: "accepted",
      effect: "modelled",
      applies: "immediately",
    };
    const later = (now: boolean) => void (now || (receipt.applies = "next whistle"));
    try {
      if (closed || game.done || (side !== "home" && side !== "away"))
        throw Error("The game is over.");
      const i = sideIndex(side),
        sheet = setup.teams[i];
      const known = new Map(sheet.players.map((p) => [p.id, p]));
      switch (command.type) {
        case "tactics":
          if (badChoice(tacticChoices, command.tactics)) throw Error("Unknown tactic.");
          tactics[i] = { ...tactics[i], ...command.tactics };
          game.setTactics(i, tactics[i]);
          break;
        case "lines": {
          const errors = checkLines(command.lines, known);
          if (errors.length) throw Error(errors[0]);
          game.setLines(i, structuredClone(command.lines));
          receipt.applies = "next change";
          break;
        }
        case "next-unit":
          game.queueUnit(i, structuredClone(command.request));
          if (command.request) receipt.applies = "next change";
          break;
        case "matching":
          if (command.rules.some(badRule)) throw Error("Unknown unit.");
          game.setMatching(i, structuredClone(command.rules));
          receipt.applies = "next change";
          break;
        case "instruction":
          if (!known.has(command.playerId) || known.get(command.playerId)!.position === "G")
            throw Error("Unknown skater.");
          if (badChoice(instructionChoices, command.instruction))
            throw Error("Unknown instruction.");
          game.setInstruction(i, command.playerId, { ...command.instruction });
          break;
        case "goalie":
          if (!sheet.lines.goalies.includes(command.playerId)) throw Error("Unknown goalie.");
          later(game.setGoalie(i, command.playerId));
          break;
        case "empty-net":
          game.setNet(i, !!command.pulled);
          break;
        case "timeout":
          later(game.callTimeout(i));
          break;
        default:
          throw Error("Unknown command.");
      }
    } catch (e) {
      receipt.status = "rejected";
      receipt.reason = e instanceof Error ? e.message : String(e);
    }
    return receipt;
  }
  const replay = (tick: number) => {
    while (cursor < script.length && Math.round(script[cursor].at * TICKS) <= tick) {
      const c = script[cursor++];
      const r = send(c.side, c.command);
      if (r.status === "rejected") throw Error("The recording does not fit this game: " + r.reason);
    }
  };
  return {
    setup,
    get time() {
      return game.time;
    },
    async send(side, command) {
      return send(side, command);
    },
    async advance(t) {
      if (closed) throw Error("The game session is closed.");
      if (Number.isNaN(t) || t < 0) throw Error("Invalid time.");
      // Always reaches t, so a caller that waits for it never waits forever.
      let until = t === Infinity ? Infinity : Math.ceil(t * TICKS - 1e-6);
      if (until / TICKS < t) until++;
      game.run(until, replay);
      if (game.done && cursor < script.length)
        throw Error("A recorded command comes after the end.");
      const batch = game.take();
      for (const e of batch.events) history.push(e);
      return batch;
    },
    report() {
      if (!game.done) throw Error("The game is still being played.");
      return structuredClone(game.report(info, history));
    },
    close() {
      closed = true;
    },
  };
}
export const liveEngine: SimulationEngine = {
  info,
  open: async (setup, log) => session(setup, log),
  async result(setup, log) {
    const game = session(setup, log, false);
    await game.advance(Infinity);
    return game.report();
  },
};
