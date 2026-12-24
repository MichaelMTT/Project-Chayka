/** Frozen: Blue Line Live 0.2.0, kept so games recorded on it replay. Do not edit. */
import { createMatch, type LiveEvent } from "./core.mts";
import type { Career, Skater } from "./base.mts";
import {
  checkSheet,
  checkLines,
  emptyStats,
  sideIndex,
  other,
  instructionChoices,
  tacticChoices,
  CONTRACT_VERSION,
  type SimulationEngine,
  type MatchSetup,
  type TimedCommand,
  type MatchSession,
  type Command,
  type Receipt,
  type Side,
  type GameState,
  type Frame,
  type MatchEvent,
  type TeamStat,
  type Batch,
  type MatchReport,
  type EngineInfo,
} from "../contract-1.mts";
const info: EngineInfo = {
  id: "blue-line-live",
  name: "Blue Line Live",
  version: "0.2.0",
  contract: CONTRACT_VERSION,
  preview: false,
  models: ["matching", "instruction", "tactics", "lines", "goalie", "empty-net", "timeout"],
};
const sides: Side[] = ["home", "away"];
const xy = (p: { x: number; y: number }) => ({ x: 2 * p.x - 100, y: (p.y - 50) * 0.85 });
function session(input: MatchSetup, tape: TimedCommand[] = [], tracking = true): MatchSession {
  const setup = structuredClone(input),
    teams = structuredClone(setup.teams),
    script = structuredClone(tape);
  const ids = teams.flatMap((t) => t.players.map((p) => p.id));
  if (
    new Set(ids).size !== ids.length ||
    teams[0].clubId === teams[1].clubId ||
    !Number.isInteger(setup.seed)
  )
    throw Error("Invalid match identity");
  for (const t of teams) {
    if (
      t.players.some((p) =>
        Object.values(p.ratings).some((v) => !Number.isFinite(v) || v < 0 || v > 99),
      )
    )
      throw Error("Invalid rating");
    for (const rule of t.matching)
      if (
        !["forwards", "defence"].includes(rule.unit) ||
        [rule.ours, rule.theirs].some(
          (k) => !Number.isInteger(k) || k < 0 || k >= (rule.unit === "forwards" ? 4 : 3),
        )
      )
        throw Error("Invalid matching rule");
    const issues = checkSheet(t);
    if (issues.length) throw Error(issues.join(" "));
  }
  script.forEach((v, i) => {
    if (v.at < 0 || !Number.isInteger(v.at * 4) || (i && v.at < script[i - 1].at))
      throw Error("Invalid replay time");
  });
  const f = { id: setup.matchId, day: 1, home: teams[0].clubId, away: teams[1].clubId };
  const players: Skater[] = teams.flatMap((t) =>
    t.players.map((p) => ({
      id: p.id,
      clubId: t.clubId,
      name: p.name,
      position: p.position === "G" ? "G" : t.lines.defence.flat().includes(p.id) ? "LD" : "C",
      age: 0,
      salary: 0,
      years: 0,
      offense: p.ratings.shooting,
      defense: p.position === "G" ? p.ratings.goaltending : p.ratings.defence,
      skating: p.ratings.skating,
    })),
  );
  const c: Career = {
    schema: 1,
    seed: setup.seed,
    controlled: f.home,
    clubs: [],
    fixtures: [f],
    players,
    results: [],
    tactics: {},
  };
  const game = createMatch(c, f, undefined, setup.rules.playoff);
  function configure(side: Side) {
    const sheet = teams[sideIndex(side)],
      t = sheet.tactics;
    game.configure(side, sheet, (tacticChoices.shooting.indexOf(t.shooting) - 2) * 0.022);
    game.command({
      side,
      kind: "tactic",
      value: ["2-1-2", "2-3"].includes(t.forecheck)
        ? "Pressure"
        : t.breakout === "Stretch pass"
          ? "Counter"
          : "Balanced",
    });
  }
  sides.forEach(configure);
  game.initialise();
  const stats = Object.fromEntries(ids.map((id) => [id, emptyStats()]));
  const names = new Map(teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const counts = sides.map(() => ({
    hits: 0,
    blocks: 0,
    fow: 0,
    pim: 0,
    giveaways: 0,
    takeaways: 0,
    entries: 0,
    entriesCarried: 0,
    zone: 0,
  }));
  const periods: [number[], number[]] = [[0], [0]];
  const history: MatchEvent[] = [];
  let s = game.snapshot(),
    closed = false,
    started = false,
    cursor = 0,
    offset = 0,
    nextFrame = 1,
    prev = s;
  const clock = () => ({ t: s.time, period: s.period, clock: s.remaining });
  const strength = () =>
    s.players.filter((p) => p.side === "home" && p.position !== "G").length +
    "v" +
    s.players.filter((p) => p.side === "away" && p.position !== "G").length;
  const score = (): [number, number] => [s.home.score, s.away.score];
  const lines = (side: Side): TeamStat => {
    const v = s[side];
    return {
      ...counts[sideIndex(side)],
      score: v.score,
      shots: v.shots,
      attempts: v.attempts,
      xg: v.xG,
      ppGoals: v.powerPlayGoals,
      ppChances: v.powerPlays,
      possession: v.possession,
      passes: v.passes,
      passesCompleted: v.completed,
    };
  };
  function state(): GameState {
    const energy: Record<string, number> = {};
    for (const p of game.stats()) {
      energy[p.id] = p.energy;
      Object.assign(stats[p.id], { toi: p.toi, g: p.goals, a: p.assists, sog: p.shots });
    }
    return {
      ...clock(),
      strength: strength(),
      penalties: sides.flatMap((side) => {
        return s[side].minors.map((p) => ({
          side,
          player: p.id,
          infraction: "Minor",
          minutes: 2,
          remaining: p.seconds,
        }));
      }),
      goalies: [s.home.goalieId, s.away.goalieId],
      netEmpty: [s.home.pulled, s.away.pulled],
      timeouts: [+!s.home.timeout, +!s.away.timeout],
      units: sides.map((side) => ({
        forwards: s[side].line - 1,
        defence: s[side].pair,
        special:
          s[side].minors.length > s[other(side)].minors.length
            ? "pk"
            : s[side].minors.length < s[other(side)].minors.length
              ? "pp"
              : null,
      })),
      energy,
      players: structuredClone(stats),
      teams: [lines("home"), lines("away")],
      byPeriod: structuredClone(periods),
    };
  }
  function frame(t: number): Frame {
    const u = s.time === prev.time ? 1 : (t - prev.time) / (s.time - prev.time);
    const same = s.period === prev.period && !prev.stopped && u < 1;
    const v = u < 1 ? prev : s;
    const motion = new Float32Array(v.players.length * 4);
    v.players.forEach((p, i) => {
      const q = same ? (s.players.find((k) => k.id === p.id) ?? p) : p;
      motion.set(
        [
          2 * (p.x + (q.x - p.x) * u) - 100,
          0.85 * (p.y + (q.y - p.y) * u - 50),
          2 * p.vx,
          0.85 * p.vy,
        ],
        i * 4,
      );
    });
    const a = xy(v.puck),
      b = xy(s.puck);
    const carrier = v.puck.carrier;
    return {
      t,
      period: v.period,
      clock: Math.max(0, v.remaining - (t - v.time)),
      running: !v.done && !v.stopped,
      onIce: v.players.map((p) => p.id),
      motion,
      puck: {
        x: same ? a.x + (b.x - a.x) * u : a.x,
        y: same ? a.y + (b.y - a.y) * u : a.y,
        z: same ? v.puck.z + (s.puck.z - v.puck.z) * u : v.puck.z,
      },
      carrier,
      possession: v.players.find((p) => p.id === carrier)?.side ?? null,
    };
  }
  function push(type: MatchEvent["type"], text: string, extra: Partial<MatchEvent> = {}) {
    history.push({
      id: history.length + 1,
      ...clock(),
      type,
      side: null,
      score: score(),
      importance: 0,
      text,
      ...extra,
    });
  }
  let shot: LiveEvent | undefined, pass: LiveEvent | undefined;
  function consume(e: LiveEvent) {
    const id = e.playerId!,
      side = e.side,
      i = sideIndex(side),
      j = 1 - i,
      st = stats[id],
      name = names.get(id);
    const base = { ...xy(e), side, player: id, other: e.targetId, strength: strength() };
    if (e.kind === "net") push("goalie-change", e.detail!, { ...base, importance: 1 });
    if (e.kind === "coaching" && e.detail === "timeout")
      push("timeout", "Timeout", { side, importance: 1 });
    if (e.kind === "hit") {
      st.hits++;
      counts[i].hits++;
      push("hit", name + " checks " + names.get(e.targetId!), { ...base, importance: 1 });
    }
    if (e.kind === "whistle") push("stoppage", e.detail!, { ...base, importance: 1 });
    if (e.kind === "dump") {
      counts[i].entries++;
      push("entry", name + " dumps the puck in", { ...base, outcome: "dumped", importance: 1 });
    }
    if (e.kind === "faceoff") {
      st.fow++;
      stats[e.targetId!].fol++;
      counts[i].fow++;
      push("faceoff", name + " wins the draw", base);
    }
    if (e.kind === "period") {
      periods.forEach((row) => row.push(0));
      push("period-end", "End of period", { period: s.period - 1, clock: 0 });
      push("period-start", "Period " + s.period);
    }
    if (e.kind === "penalty") {
      st.pim += 2;
      counts[i].pim += 2;
      push("penalty", name + " · two-minute minor", { ...base, minutes: 2, importance: 2 });
    }
    if (e.kind === "turnover") {
      st.takeaways++;
      stats[e.targetId!].giveaways++;
      counts[i].takeaways++;
      counts[j].giveaways++;
      push("giveaway", names.get(e.targetId!) + " loses possession", {
        ...base,
        side: other(side),
        player: e.targetId,
        other: id,
      });
      push("takeaway", name + " takes possession", { ...base, importance: 1 });
    }
    if (e.kind === "pass") {
      pass = e;
      st.passes++;
    }
    if (pass && (e.kind === "reception" || e.kind === "turnover" || e.kind === "failed")) {
      const complete = e.kind === "reception";
      if (complete) stats[pass.playerId!].passesCompleted++;
      push("pass", names.get(pass.playerId!) + " passes", {
        ...xy(pass),
        side: pass.side,
        player: pass.playerId,
        other: pass.targetId,
        to: xy(e),
        outcome: complete ? "complete" : "failed",
      });
      pass = undefined;
    }
    if (e.kind === "shot") {
      shot = e;
      st.attempts++;
      st.xg! += e.xG!;
      if (s.home.minors.length === s.away.minors.length)
        for (const p of s.players) {
          const l = stats[p.id];
          if (p.side === side) {
            l.onFor++;
            l.onXgFor! += e.xG!;
          } else {
            l.onAgainst++;
            l.onXgAgainst! += e.xG!;
          }
        }
    }
    if (shot && ["save", "goal", "miss", "block"].includes(e.kind)) {
      const goal = e.kind === "goal",
        target = prev[other(side)],
        keeper = e.targetId;
      const onNet = goal || e.kind === "save";
      if (keeper) {
        const g = stats[keeper];
        g.xga! += shot.xG!;
        if (onNet) {
          g.sa++;
          g.ga += +goal;
          if (shot.xG! > 0.075) {
            g.hdsa++;
            g.hdga += +goal;
          }
        }
      }
      if (e.kind === "block") {
        counts[j].blocks++;
        const blocker = prev.players
          .filter((p) => p.side !== side && p.position !== "G")
          .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
        stats[blocker.id].blocks++;
      }
      push("shot", name + " · " + e.kind, {
        ...base,
        ...xy(shot),
        other: keeper,
        to: xy(e),
        xg: shot.xG,
        importance: goal ? 3 : onNet ? 2 : 1,
        outcome: goal ? "goal" : onNet ? "saved" : e.kind === "miss" ? "missed" : "blocked",
        score: [prev.home.score, prev.away.score],
      });
      if (goal) {
        periods[i][s.period - 1]++;
        if (target.minors.length <= prev[side].minors.length)
          for (const p of prev.players)
            if (p.position !== "G") stats[p.id].plusMinus += p.side === side ? 1 : -1;
        push("goal", name + " scores", {
          ...base,
          other: keeper,
          assists: e.assistId ? [e.assistId] : [],
          importance: 4,
        });
      }
      shot = undefined;
    }
    if (e.kind === "shootout")
      push("shootout", name + " · " + e.detail, {
        ...base,
        importance: 3,
        outcome: e.detail === "goal" ? "goal" : "saved",
        score: [prev.home.score, prev.away.score],
      });
    if (e.kind === "final") {
      push("period-end", "End of play");
      push("final", "Final", { importance: 3 });
    }
  }
  function send(side: Side, command: Command): Receipt {
    const receipt: Receipt = {
      side,
      command: structuredClone(command),
      at: s.time,
      period: s.period,
      clock: s.remaining,
      status: "accepted",
      effect: "modelled",
      applies: "immediately",
    };
    try {
      if (closed || s.done || !sides.includes(side)) throw Error("Match unavailable");
      const t = teams[sideIndex(side)];
      switch (command.type) {
        case "tactics": {
          for (const [key, value] of Object.entries(command.tactics)) {
            const options = tacticChoices[key as keyof typeof tacticChoices] as readonly string[];
            if (!Array.isArray(options) || !options.includes(value)) throw Error("Invalid tactic");
          }
          Object.assign(t.tactics, command.tactics);
          configure(side);
          break;
        }
        case "lines": {
          const errors = checkLines(command.lines, new Map(t.players.map((p) => [p.id, p])));
          if (errors.length) throw Error(errors[0]);
          t.lines = structuredClone(command.lines);
          configure(side);
          receipt.applies = "next change";
          break;
        }
        case "goalie": {
          const index = t.lines.goalies.indexOf(command.playerId);
          if (index < 0) throw Error("Unknown goalie");
          game.command({ side, kind: "goalie", value: index === 0 ? 1 : 2 });
          break;
        }
        case "empty-net":
          game.command({ side, kind: "pull", value: command.pulled });
          break;
        case "timeout":
          game.command({ side, kind: "timeout" });
          break;
        case "matching":
          if (
            command.rules.some(
              (r) =>
                !["forwards", "defence"].includes(r.unit) ||
                [r.ours, r.theirs].some(
                  (k) => !Number.isInteger(k) || k < 0 || k >= (r.unit === "forwards" ? 4 : 3),
                ),
            )
          )
            throw Error("Invalid unit");
          t.matching = structuredClone(command.rules);
          configure(side);
          receipt.applies = "next change";
          break;
        case "instruction":
          if (!t.players.some((p) => p.id === command.playerId && p.position !== "G"))
            throw Error("Unknown skater");
          for (const [k, v] of Object.entries(command.instruction)) {
            const choices = instructionChoices[
              k as keyof typeof instructionChoices
            ] as readonly string[];
            if (!Array.isArray(choices) || !choices.includes(v)) throw Error("Invalid instruction");
          }
          t.instructions[command.playerId] = structuredClone(command.instruction);
          configure(side);
          break;
        default:
          throw Error("Unknown command");
      }
    } catch (err) {
      receipt.status = "rejected";
      receipt.reason = String(err);
    }
    return receipt;
  }
  function advance(until: number): Batch {
    if (closed || Number.isNaN(until) || until < 0) throw Error("Invalid time");
    const start = history.length,
      frames: Frame[] = [],
      states: GameState[] = [];
    if (!started) {
      started = true;
      push("period-start", "Opening period");
      game.eventsSince().slice(0, s.eventCount).forEach(consume);
      offset = s.eventCount;
      if (tracking) {
        frames.push(frame(0));
        states.push(state());
      }
    }
    while (!s.done && s.time < until) {
      while (script[cursor]?.at === s.time) {
        const cmd = script[cursor++];
        const r = send(cmd.side, cmd.command);
        if (r.status === "rejected") throw Error(r.reason);
      }
      prev = s;
      s = game.advance(1);
      for (const p of prev.players) {
        if (prev[p.side].minors.length > prev[other(p.side)].minors.length)
          stats[p.id].pkToi += 0.25;
        if (prev[other(p.side)].minors.length > prev[p.side].minors.length)
          stats[p.id].ppToi += 0.25;
      }
      const carrier = s.players.find((p) => p.id === s.puck.carrier);
      if (carrier && !prev.stopped && prev.puck.carrier === carrier.id) {
        const dir = (carrier.side === "home" ? 1 : -1) * (s.period % 2 ? 1 : -1);
        if ((s.puck.x - 50) * dir > 12.5) {
          const a = counts[sideIndex(carrier.side)];
          a.zone += 0.25;
          if ((prev.puck.x - 50) * dir <= 12.5 && prev.period === s.period) {
            a.entries++;
            a.entriesCarried++;
            push("entry", carrier.name + " enters the zone", {
              ...xy(carrier),
              side: carrier.side,
              player: carrier.id,
              outcome: "carried",
              importance: 1,
            });
          }
        }
      }
      let changed = false;
      if (s.eventCount !== offset) {
        for (const e of game.eventsSince(offset)) {
          consume(e);
          if (
            ["goal", "save", "block", "miss", "shot", "penalty", "period", "expiry"].includes(
              e.kind,
            )
          )
            changed = true;
        }
        offset = s.eventCount;
      }
      if (tracking) {
        while (nextFrame / 10 <= s.time) frames.push(frame(nextFrame++ / 10));
        if (s.done && frames.at(-1)?.t !== s.time) frames.push(frame(s.time));
        if (s.done || changed || s.tick % 20 === 0) states.push(state());
      }
    }
    if (s.done && cursor < script.length) throw Error("Command after final");
    return { frames, states, events: structuredClone(history.slice(start)), done: s.done };
  }
  function report(): MatchReport {
    if (!s.done) throw Error("Game still in progress");
    const final = state();
    const value = (id: string) =>
      stats[id].g * 3 + stats[id].a * 2 + stats[id].sa * 0.1 - stats[id].ga;
    return {
      matchId: f.id,
      engine: structuredClone(info),
      finish: game.finish().finish,
      score: score(),
      final,
      events: structuredClone(history),
      injuries: [],
      stars: [...ids].sort((a, b) => value(b) - value(a)).slice(0, 3),
    };
  }
  return {
    setup,
    get time() {
      return s.time;
    },
    async send(side, cmd) {
      return send(side, cmd);
    },
    async advance(t) {
      return advance(t);
    },
    report,
    close() {
      closed = true;
    },
  };
}
export const live020: SimulationEngine = {
  info,
  async open(setup, log) {
    return session(setup, log);
  },
  async result(setup, log) {
    const game = session(setup, log, false);
    await game.advance(Infinity);
    return game.report();
  },
};
