import {
  random,
  type Career,
  type Fixture,
  type Tactic,
  type Skater,
  type MatchResult,
} from "../career/standalone.mts";
import type {
  TeamSheet,
  Instruction as PlayerInstruction,
  MatchRule,
} from "../sim/engine/contract.mts";
export type Side = "home" | "away";
export type Command = { side: Side } & (
  | { kind: "tactic"; value: Tactic }
  | { kind: "line"; value: 1 | 2 | 3 | 4 }
  | { kind: "goalie"; value: 1 | 2 }
  | { kind: "pull"; value: boolean }
  | { kind: "timeout" }
);
export type Instruction = { tick: number; action: Command };
type Point = { x: number; y: number };
type Actor = Point & {
  id: string;
  side: Side;
  position: string;
  number: number;
  vx: number;
  vy: number;
  energy: number;
  toi: number;
  goals: number;
  assists: number;
  shots: number;
  saves: number;
  rating: Skater;
  passing: number;
  faceoffs: number;
  physical: number;
  skill: number;
  orders: PlayerInstruction;
};
type EventKind =
  | "faceoff"
  | "turnover"
  | "pass"
  | "reception"
  | "shot"
  | "goal"
  | "save"
  | "rebound"
  | "block"
  | "miss"
  | "penalty"
  | "expiry"
  | "change"
  | "hit"
  | "net"
  | "coaching"
  | "period"
  | "shootout"
  | "final";
export type LiveEvent = Point & {
  tick: number;
  period: number;
  time: number;
  kind: EventKind;
  side: Side;
  playerId?: string;
  targetId?: string;
  xG?: number;
  assistId?: string;
  detail?: string;
};
const sides: Side[] = ["home", "away"];
const other = (s: Side): Side => (s === "home" ? "away" : "home");
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: Point, b: Point) => Math.hypot((a.x - b.x) * 0.61, (a.y - b.y) * 0.26);
const direction = (s: Side, p: number) => (s === "home" ? 1 : -1) * (p % 2 ? 1 : -1);
const maxTicks = 3900 * 4;
function validate(a: Command) {
  if (!a || !sides.includes(a.side)) throw Error("Invalid side");
  switch (a.kind) {
    case "tactic":
      if (["Balanced", "Pressure", "Counter"].includes(a.value)) return;
      break;
    case "line":
      if ([1, 2, 3, 4].includes(a.value)) return;
      break;
    case "goalie":
      if (a.value === 1 || a.value === 2) return;
      break;
    case "pull":
      if (typeof a.value === "boolean") return;
      break;
    case "timeout":
      return;
  }
  throw Error("Invalid coaching command");
}
function team(c: Career, id: string, side: Side) {
  const roster = c.players
    .filter((p) => p.clubId === id)
    .map((p, i): Actor => ({
      id: p.id,
      side,
      position: p.position,
      number: i + 1,
      x: 50,
      y: 50,
      vx: 0,
      vy: 0,
      energy: 100,
      toi: 0,
      shots: 0,
      saves: 0,
      goals: 0,
      assists: 0,
      rating: { ...p },
      passing: p.offense,
      faceoffs: p.offense,
      physical: p.defense,
      skill: p.offense,
      orders: {},
    }));
  const forwards = roster.filter((p) => ["LW", "C", "RW"].includes(p.position)),
    defenders = roster.filter((p) => ["LD", "RD"].includes(p.position)),
    goalies = roster.filter((p) => p.position === "G");
  if (
    forwards.length < 12 ||
    defenders.length < 6 ||
    goalies.length < 2 ||
    new Set(roster.map((p) => p.id)).size !== roster.length ||
    roster.some(
      (p) =>
        ![p.rating.skating, p.rating.offense, p.rating.defense].every(
          (v) => Number.isFinite(v) && v >= 0 && v <= 100,
        ),
    )
  )
    throw Error("Invalid match roster");
  return {
    id,
    side,
    roster,
    forwards,
    defenders,
    goalies,
    key: "",
    ice: [] as Actor[],
    pk: [] as Actor[][],
    ppUnits: [] as Actor[][],
    frequency: 0,
    sheet: undefined as TeamSheet | undefined,
    matching: [] as MatchRule[],
    manualNet: false,
    line: 0,
    pair: 0,
    goalie: Number(goalies[1].rating.defense > goalies[0].rating.defense),
    pulled: false,
    timeout: false,
    penalty: null as null | { id: string; until: number },
    tactic: c.tactics[id] ?? "Balanced",
    changeAt: 180,
    score: 0,
    shots: 0,
    xG: 0,
    attempts: 0,
    passes: 0,
    completed: 0,
    possTicks: 0,
    pp: 0,
    ppg: 0,
  };
}
type Team = ReturnType<typeof team>;
type Flight = {
  from: Actor;
  to: Point;
  target?: Actor;
  left: number;
  xG?: number;
  keeper?: Actor;
  outcome?: "goal" | "block" | "miss" | "save";
};
export function createMatch(c: Career, fixture: Fixture, replay?: Instruction[], playoff = false) {
  const f = { ...fixture };
  if (
    f.home === f.away ||
    !c.fixtures.some(
      (g) => g.id === f.id && g.day === f.day && g.home === f.home && g.away === f.away,
    )
  )
    throw Error("Unknown fixture");
  let seed = c.seed;
  for (const ch of f.id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const rng = random(seed);
  const teams = { home: team(c, f.home, "home"), away: team(c, f.away, "away") };
  const all = [teams.home, teams.away];
  const events: LiveEvent[] = [],
    log: Instruction[] = [],
    script = structuredClone(replay ?? []);
  script.forEach(({ tick, action }, i) => {
    validate(action);
    if (!Number.isInteger(tick) || tick < 0 || tick >= maxTicks || (i && tick < script[i - 1].tick))
      throw Error("Invalid command time");
  });
  let restart = false,
    tick = 0,
    period = 1,
    cursor = 0,
    decision = 0,
    done = false,
    holder: Actor,
    assist: Actor | undefined,
    flight: Flight | undefined;
  const puck = { x: 50, y: 50, vx: 0, vy: 0 };
  const result: MatchResult = {
    fixtureId: f.id,
    home: 0,
    away: 0,
    homeShots: 0,
    awayShots: 0,
    goals: [],
    finish: "REG",
  };
  function emit(kind: EventKind, player: Actor, extra: Partial<LiveEvent> = {}) {
    events.push({
      tick,
      period,
      time: tick / 4,
      side: player.side,
      kind,
      playerId: player.id,
      x: puck.x,
      y: puck.y,
      ...extra,
    });
  }
  function assign(t: Team) {
    const opp = teams[other(t.side)],
      ot = period >= 4 && !playoff;
    const n = ot ? 3 + Number(!!opp.penalty && !t.penalty) : 5 - Number(!!t.penalty);
    const key = [n, t.line, t.pair, t.goalie, t.pulled, t.penalty?.id, !!opp.penalty].join(":");
    if (t.key === key) return;
    t.key = key;
    const rotate = (arr: Actor[], start: number) =>
      arr
        .slice(start)
        .concat(arr.slice(0, start))
        .filter((p) => p.id !== t.penalty?.id);
    const fw = rotate(t.forwards, t.line * 3),
      d = rotate(t.defenders, t.pair * 2);
    const count = n - (ot ? 1 : 2);
    const special = t.penalty && !opp.penalty ? t.pk : opp.penalty && !t.penalty ? t.ppUnits : [];
    const unit = special[t.line % 2] ?? [];
    const ids = [
      ...new Set([...unit, ...fw.slice(0, count), ...d.slice(0, n - count), ...fw, ...d]),
    ].filter((p) => p.id !== t.penalty?.id);
    const next = ids.slice(0, n + Number(t.pulled));
    if (!t.pulled) next.push(t.goalies[t.goalie]);
    next.forEach((p, i) => {
      if (!t.ice.includes(p)) {
        const old = t.ice[i];
        p.x = old?.x ?? 50;
        p.y = old?.y ?? 50;
        p.vx = p.vy = 0;
      }
    });
    t.ice = next;
  }
  function take(p: Actor) {
    holder = p;
    flight = undefined;
    puck.x = p.x;
    puck.y = p.y;
    puck.vx = puck.vy = 0;
    decision = tick + 5 + Math.floor(rng() * 9);
  }
  function draw() {
    assist = undefined;
    for (const t of all) {
      assign(t);
      const dir = direction(t.side, period);
      t.ice.forEach((p, i) => {
        p.x = 50 - dir * (p.position === "G" ? 42 : [2, 9, 10, 19, 21, 14][i]);
        p.y = p.position === "G" ? 50 : [50, 24, 76, 34, 66, 56][i];
        p.vx = p.vy = 0;
      });
    }
    const winner = Number(
      rng() > clamp(0.5 + (all[0].ice[0].faceoffs - all[1].ice[0].faceoffs) * 0.006, 0.2, 0.8),
    );
    take(all[winner].ice[0]);
    puck.x = 50;
    emit("faceoff", holder, { targetId: all[1 - winner].ice[0].id });
  }
  draw();
  function apply(a: Command) {
    validate(a);
    const t = teams[a.side];
    if (a.kind === "timeout" && t.timeout) throw Error("Timeout already used");
    if (a.kind === "tactic") t.tactic = a.value;
    if (a.kind === "timeout") {
      t.timeout = true;
      t.roster.forEach((p) => (p.energy = Math.min(100, p.energy + 24)));
    }
    if (a.kind === "line") {
      t.line = a.value - 1;
      t.changeAt = tick + 180;
    }
    if (a.kind === "pull") {
      t.manualNet = true;
      t.pulled = a.value;
      emit("net", t.goalies[t.goalie], { detail: a.value ? "Goalie pulled" : "Goalie returned" });
    }
    if (a.kind === "goalie") {
      t.goalie = a.value - 1;
      t.pulled = false;
      emit("net", t.goalies[t.goalie], { detail: "Goalie change" });
    }
    log.push({ tick, action: { ...a } });
    emit("coaching", t.ice[0], { detail: a.kind });
  }
  function move(t: Team) {
    const dir = direction(t.side, period),
      attack = holder.side === t.side,
      pressure = t.tactic === "Pressure",
      counter = t.tactic === "Counter";
    for (let i = 0; i < t.ice.length; i++) {
      const p = t.ice[i],
        g = p.position === "G",
        back = p.position === "LD" || p.position === "RD";
      p.toi += 0.25;
      p.energy = Math.max(15, p.energy - (g ? 0.009 : pressure ? 0.17 : 0.14));
      let x: number, y: number;
      if (g) {
        x = 50 - dir * 42;
        y = clamp(50 + (puck.y - 50) * 0.24, 43, 57);
      } else if (p === holder && !flight) {
        x = 50 + dir * (back ? 32 : 39);
        y = 50 + (i % 2 ? 1 : -1) * (back ? 17 : 6) + Math.sin(tick * 0.025 + i) * 4;
      } else if (attack) {
        x = puck.x + dir * (back ? -17 : counter ? 17 : 10);
        y = [48, 21, 79, 31, 69, 57][i] + Math.sin(tick * 0.03 + i) * 5;
        if (t.sheet?.tactics.offence === "Net-front" && i === 1) {
          x = 50 + dir * 37;
          y = 49;
        }
        if (
          teams[other(t.side)].penalty &&
          t.sheet?.tactics.powerPlay === "1-3-1" &&
          (puck.x - 50) * dir > 12
        ) {
          x = 50 + dir * [15, 28, 28, 28, 39, 33][i];
          y = [50, 18, 50, 82, 50, 67][i];
        }
      } else {
        const tactic = t.sheet?.tactics;
        const forecheck =
          i === 0 || (pressure && i === 1) || (tactic?.forecheck === "2-3" && i === 2);
        const tight =
          tactic?.coverage === "Man-to-man" ||
          (tactic?.neutralZone === "Aggressive gap" && Math.abs(puck.x - 50) < 13);
        const mark = teams[other(t.side)].ice[i];
        x = forecheck ? puck.x - dir * (pressure ? 0 : 4) : puck.x - dir * (back ? 14 : 8);
        y = forecheck ? puck.y : puck.y * 0.35 + [50, 22, 78, 33, 67, 58][i] * 0.65;
        if (!forecheck && tight && mark) {
          x = mark.x - dir * 3;
          y = mark.y;
        }
        if (tactic?.coverage === "Collapse" && !forecheck) {
          x = 50 - dir * 34;
          y = 50 + (y - 50) * 0.56;
        }
        if (t.penalty && tactic?.penaltyKill === "Box") {
          x = 50 - dir * (i < 2 ? 23 : 35);
          y = i % 2 ? 66 : 34;
        }
        if (t.penalty && tactic?.penaltyKill === "Diamond") {
          x = 50 - dir * [20, 29, 29, 38][i];
          y = [50, 27, 73, 50][i];
        }
      }
      if (!g) {
        x = clamp(x, 10, 90);
        y = clamp(y, 9, 91);
      }
      const dx = (x - p.x) * 0.61,
        dy = (y - p.y) * 0.26;
      const speed =
        (3 + p.rating.skating * 0.049) * (0.62 + p.energy * 0.0038) * (pressure ? 1.07 : 1);
      const k = Math.min(3, speed / (Math.hypot(dx, dy) || 1));
      p.vx += clamp((dx * k) / 0.61 - p.vx, -4, 4);
      p.vy += clamp((dy * k) / 0.26 - p.vy, -9, 9);
      p.x = clamp(p.x + p.vx / 4, 6, 94);
      p.y = clamp(p.y + p.vy / 4, 7, 93);
    }
  }
  function transfer(player: Actor, kind: "turnover" | "rebound") {
    const previous = holder;
    assist = undefined;
    emit(kind, player, { targetId: previous.id });
    take(player);
  }
  function resolve(ball: Flight) {
    const p = ball.from,
      t = teams[p.side],
      opp = teams[other(p.side)];
    if (ball.target) {
      const target = ball.target;
      let closest = opp.ice[0];
      for (const d of opp.ice)
        if (d.position !== "G" && dist(d, target) < dist(closest, target)) closest = d;
      if (
        rng() <
        clamp(
          0.045 +
            (closest.rating.defense - p.passing) * 0.003 +
            (dist(closest, target) < 3 ? 0.22 : 0),
          0.02,
          0.48,
        )
      )
        transfer(closest, "turnover");
      else {
        assist = p;
        t.completed++;
        take(target);
        emit("reception", target);
      }
      return;
    }
    const goalie = ball.keeper;
    if (ball.outcome === "goal" || ball.outcome === "save") {
      p.shots++;
      t.shots++;
    }
    if (ball.outcome === "goal") {
      t.score++;
      p.goals++;
      if (assist) assist.assists++;
      result.goals.push({ playerId: p.id, clubId: t.id, time: tick / 4 });
      emit("goal", p, { targetId: goalie?.id, assistId: assist?.id, xG: ball.xG });
      if (opp.penalty && !t.penalty) {
        t.ppg++;
        opp.penalty = null;
      }
      if (period >= 4) {
        end();
        return;
      }
      flight = undefined;
      restart = true;
      return;
    }
    if (ball.outcome === "save" && goalie) goalie.saves++;
    emit(ball.outcome!, p, { targetId: goalie?.id });
    const rebound = rng() < 0.25 ? t : opp;
    const nearest = rebound.ice
      .filter((q) => q.position !== "G")
      .sort((a, b) => dist(a, puck) - dist(b, puck))[0];
    transfer(nearest, "rebound");
  }
  function decide() {
    const p = holder,
      t = teams[p.side],
      opp = teams[other(p.side)],
      dir = direction(p.side, period);
    const goal = { x: 50 + dir * 43, y: 50 },
      range = dist(p, goal);
    const defenders = opp.ice.filter((q) => q.position !== "G");
    let marker = defenders[0];
    for (const q of defenders) if (dist(q, p) < dist(marker, p)) marker = q;
    const contested = dist(marker, p) < 3.5;
    if (
      contested &&
      rng() <
        clamp(
          0.13 +
            (marker.physical - p.physical) * 0.004 +
            (marker.orders.physical === "Finish checks"
              ? 0.12
              : marker.orders.physical === "Avoid contact"
                ? -0.1
                : 0),
          0.01,
          0.4,
        )
    ) {
      emit("hit", marker, { targetId: p.id });
      p.energy = Math.max(15, p.energy - 3);
    }
    if (!opp.penalty && !t.penalty && period < 4 && rng() < 0.005) {
      opp.penalty = { id: marker.id, until: tick + 480 };
      if (!t.penalty) t.pp++;
      emit("penalty", marker, { detail: "Minor · 2 min" });
      assign(opp);
      return;
    }
    if (
      rng() <
      clamp(
        0.075 +
          (contested ? 0.14 : 0) +
          (opp.tactic === "Pressure" ? 0.05 : 0) +
          (marker.rating.defense - p.skill) * 0.003 +
          (100 - p.energy) * 0.001,
        0.03,
        0.48,
      )
    ) {
      transfer(marker, "turnover");
      return;
    }
    if (
      range < 21 &&
      rng() <
        clamp(
          0.095 +
            t.frequency +
            (p.orders.shooting === "Shoot more"
              ? 0.04
              : p.orders.shooting === "Shoot less"
                ? -0.04
                : 0) +
            (t.sheet?.tactics.offence === "Point shots" && p.position.endsWith("D") ? 0.04 : 0) +
            (p.rating.offense - 76) * 0.002 +
            (t.tactic === "Pressure" ? 0.022 : 0) +
            (range < 9 ? 0.022 : 0),
          0.04,
          0.27,
        )
    ) {
      const xG = clamp(
        (opp.pulled ? 0.8 : 0.166) +
          (p.rating.offense - opp.goalies[opp.goalie].rating.defense) * 0.0025 -
          range * 0.007 -
          (contested ? 0.025 : 0) +
          (assist ? 0.012 : 0),
        0.015,
        0.92,
      );
      const r = rng(),
        outcome =
          r < (contested ? 0.21 : 0.1)
            ? "block"
            : r < 0.33
              ? "miss"
              : rng() < xG
                ? "goal"
                : opp.pulled
                  ? "miss"
                  : "save";
      t.attempts++;
      t.xG += xG * 0.67;
      const to =
        outcome === "block"
          ? { x: marker.x, y: marker.y }
          : { x: goal.x, y: outcome === "miss" ? 62 : 50 };
      flight = {
        from: p,
        to,
        keeper: opp.pulled ? undefined : opp.goalies[opp.goalie],
        left: Math.max(1, Math.ceil(dist(p, to) / 7)),
        outcome,
        xG: xG * 0.67,
      };
      emit("shot", p, { xG: xG * 0.67 });
      return;
    }
    const targets = t.ice.filter((q) => q !== p && q.position !== "G");
    let best = -Infinity,
      target = targets[0];
    for (const q of targets) {
      const open = Math.min(...defenders.map((d) => dist(q, d)));
      const utility =
        q.rating.offense * 0.03 +
        Math.min(open, 7) * 0.45 +
        (q.x - p.x) * dir * (t.tactic === "Counter" ? 0.17 : 0.055) -
        dist(q, p) * 0.08 +
        rng() * 4;
      if (utility > best) {
        best = utility;
        target = q;
      }
    }
    if (
      rng() < (p.orders.risk === "Safe plays" ? 0.75 : p.orders.risk === "Take risks" ? 0.48 : 0.62)
    ) {
      const duration = Math.max(1, Math.ceil(dist(p, target) / 4));
      if ((tick % 4800) + duration >= 4800 || (!playoff && tick + duration >= maxTicks)) return;
      t.passes++;
      flight = { from: p, target, to: { x: target.x, y: target.y }, left: duration };
      emit("pass", p, { targetId: target.id });
    } else decision = tick + 6;
  }
  function end() {
    done = true;
    flight = undefined;
    puck.vx = puck.vy = 0;
    Object.assign(result, {
      home: teams.home.score,
      away: teams.away.score,
      homeShots: teams.home.shots,
      awayShots: teams.away.shots,
    });
    emit("final", holder);
  }
  function shootout() {
    period = 5;
    result.finish = "SO";
    const goals = [0, 0];
    for (let round = 0; round < 100; round++) {
      for (let i = 0; i < 2; i++) {
        const t = all[i],
          shooter = t.forwards[round % 12],
          keeper = all[1 - i].goalies[all[1 - i].goalie];
        const goal =
          rng() < clamp(0.33 + (shooter.rating.offense - keeper.rating.defense) * 0.006, 0.1, 0.7);
        if (goal) goals[i]++;
        emit("shootout", shooter, { targetId: keeper.id, detail: goal ? "goal" : "save" });
      }
      if (round >= 2 && goals[0] !== goals[1]) {
        all[Number(goals[1] > goals[0])].score++;
        end();
        return;
      }
    }
    throw Error("Unresolved shootout");
  }
  function step() {
    while (script[cursor]?.tick === tick) apply(script[cursor++].action);
    tick++;
    if (restart) {
      restart = false;
      draw();
    }
    for (const t of all) {
      if (t.penalty && tick >= t.penalty.until) {
        t.penalty = null;
        emit("expiry", t.ice[0]);
      }
      if (!flight) {
        if (
          period === 3 &&
          tick >= 13800 &&
          !t.manualNet &&
          t.sheet?.tactics.emptyNet === "Assistant decides"
        ) {
          const diff = teams[other(t.side)].score - t.score;
          const pull = diff === 1 || diff === 2;
          if (pull !== t.pulled) {
            t.pulled = pull;
            emit("net", t.goalies[t.goalie], {
              detail: pull ? "Goalie pulled" : "Goalie returned",
            });
          }
        }
        if (tick >= t.changeAt) {
          t.line = (t.line + 1) % 4;
          t.pair = (t.pair + 1) % 3;
          const rival = teams[other(t.side)];
          for (const rule of t.matching) {
            if (rule.unit === "forwards" && rival.line === rule.theirs) t.line = rule.ours;
            if (rule.unit === "defence" && rival.pair === rule.theirs) t.pair = rule.ours;
          }
          const length = t.forwards[t.line * 3].orders.shifts;
          t.changeAt =
            tick +
            (length === "Long shifts" ? 195 : length === "Short shifts" ? 125 : 160) +
            Math.floor(rng() * 40);
          emit("change", t.ice[0]);
        }
        const slot = t.ice.indexOf(holder);
        assign(t);
        if (slot >= 0 && !t.ice.includes(holder)) {
          assist = undefined;
          take(t.ice[Math.min(slot, t.ice.length - 2)]);
        }
        if (assist && !t.ice.includes(assist) && assist.side === t.side) assist = undefined;
      }
      if (tick % 4 === 0)
        for (const p of t.roster) if (!t.ice.includes(p)) p.energy = Math.min(100, p.energy + 0.34);
      move(t);
    }
    teams[holder.side].possTicks++;
    if (flight) {
      const to = flight.target ?? flight.to;
      puck.vx = ((to.x - puck.x) * 4) / flight.left;
      puck.vy = ((to.y - puck.y) * 4) / flight.left;
      puck.x += puck.vx / 4;
      puck.y += puck.vy / 4;
      if (--flight.left === 0) {
        const ball = flight;
        flight = undefined;
        resolve(ball);
      }
    } else {
      Object.assign(puck, { x: holder.x, y: holder.y, vx: holder.vx, vy: holder.vy });
      if (tick >= decision && tick % 4800 < 4796 && (playoff || tick < maxTicks - 4)) decide();
    }
    if (done) return;
    if (tick === maxTicks && !playoff) {
      shootout();
      return;
    }
    if (tick % 4800 === 0) {
      if (period === 3 && teams.home.score !== teams.away.score) {
        end();
        return;
      }
      period++;
      restart = false;
      if (period === 4) {
        result.finish = "OT";
        for (const t of all) t.pulled = false;
      }
      emit("period", holder);
      draw();
    }
  }
  function snapshot() {
    const view = (t: Team) => ({
      score: t.score,
      shots: t.shots,
      xG: t.xG,
      attempts: t.attempts,
      passes: t.passes,
      completed: t.completed,
      possession: t.possTicks / 4,
      powerPlays: t.pp,
      powerPlayGoals: t.ppg,
      line: t.line + 1,
      tactic: t.tactic,
      pair: t.pair,
      goalieId: t.goalies[t.goalie].id,
      timeout: t.timeout,
      pulled: t.pulled,
      penalty: t.penalty ? { id: t.penalty.id, seconds: (t.penalty.until - tick) / 4 } : null,
    });
    return {
      tick,
      time: tick / 4,
      period,
      remaining: Math.max(0, (playoff ? period * 1200 : Math.min(period * 1200, 3900)) - tick / 4),
      done,
      puck: { ...puck, carrier: flight || done || restart ? null : holder.id },
      players: all.flatMap((t) => t.ice.map(({ rating, ...p }) => ({ ...p, name: rating.name }))),
      home: view(teams.home),
      away: view(teams.away),
      eventCount: events.length,
    };
  }
  return {
    snapshot,
    initialise() {
      events.length = 0;
      for (const t of all) t.goalie = 0;
      draw();
    },
    configure(side: Side, sheet: TeamSheet, frequency: number) {
      const lines = sheet.lines;
      const t = teams[side],
        map = (id: string) => t.roster.find((p) => p.id === id)!;
      t.sheet = sheet;
      t.matching = sheet.matching;
      for (const p of t.roster) {
        const r = sheet.players.find((v) => v.id === p.id)!.ratings;
        p.passing = r.passing;
        p.skill = r.puck;
        p.physical = r.physical;
        p.faceoffs = r.faceoffs;
        p.orders = sheet.instructions[p.id] ?? {};
      }
      t.key = "";
      t.forwards = lines.forwards.flat().map(map);
      t.defenders = lines.defence.flat().map(map);
      t.goalies = lines.goalies.map(map);
      t.pk = lines.penaltyKill.map((unit) => unit.map(map));
      t.ppUnits = lines.powerPlay.map((unit) => unit.map(map));
      t.frequency = frequency;
    },
    advance(n: number) {
      if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid step count");
      for (let i = 0; i < n && !done; i++) step();
      return snapshot();
    },
    command(a: Command) {
      if (done || replay) throw Error("Match is read-only");
      apply(a);
    },
    eventsSince(offset = 0) {
      if (!Number.isInteger(offset) || offset < 0 || offset > events.length)
        throw Error("Invalid cursor");
      return events.slice(offset).map((e) => ({ ...e }));
    },
    commands: () => structuredClone(log),
    stats: () =>
      all.flatMap((t) => t.roster.map(({ rating, ...p }) => ({ ...p, name: rating.name }))),
    finish() {
      while (!done) step();
      if (cursor < script.length) throw Error("Commands after final");
      return structuredClone(result);
    },
  };
}
export type LiveMatch = ReturnType<typeof createMatch>;
export type Snapshot = ReturnType<LiveMatch["snapshot"]>;
export function verifyLiveResult(c: Career, f: Fixture, tape: Instruction[], r: MatchResult) {
  const expected = createMatch(c, f, tape).finish();
  if (JSON.stringify(expected) !== JSON.stringify(r)) throw Error("Result mismatch");
  return expected;
}
