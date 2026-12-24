/**
 * Preview engine. A stand-in for Codex's simulation so the interface can be built and tested.
 *
 * It is a possession script with skating drawn on top. It is not a physics or tactics model, its
 * numbers are not validated, and it says so: info.preview labels every screen and saved result.
 * Only registry.mts may import this file. Delete it once the shared engine is registered.
 */
import {
  CONTRACT_VERSION,
  RINK,
  checkLines,
  emptyStats,
  other,
  sideIndex,
  type Batch,
  type Command,
  type EngineInfo,
  type Finish,
  type Frame,
  type GameState,
  type MatchEvent,
  type MatchReport,
  type MatchSession,
  type MatchSetup,
  type Penalty,
  type PlayerSheet,
  type Receipt,
  type Side,
  type SimulationEngine,
  type StatLine,
  type TeamSheet,
  type TeamStat,
  type TimedCommand,
} from "./contract.mts";

const info: EngineInfo = {
  id: "blue-line-preview",
  name: "Preview engine",
  version: "1",
  contract: CONTRACT_VERSION,
  preview: true,
  models: ["lines", "goalie", "empty-net", "timeout"],
};
const STEP = 0.1;
type Point = [x: number, y: number];
type Body = { x: number; y: number; vx: number; vy: number };
type Play = {
  kind: "carry" | "pass" | "shot" | "loose" | "dead" | "celebrate";
  dur: number;
  live: boolean;
  to: Point;
  carrier?: string;
  receiver?: string;
  spot?: Point;
};
type Club = {
  sheet: TeamSheet;
  side: Side;
  byId: Map<string, PlayerSheet>;
  goalie: string;
  pulled: boolean;
  autoPull: boolean;
  timeouts: number;
  ice: string[];
  unit: { forwards: number; defence: number; special: "pp" | "pk" | null };
  shift: number;
  out: Set<string>;
  pending: Command[];
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function generator(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Spots for each unit size, facing +x. Attack is in the offensive zone, defend in the own zone. */
const shapes: Record<string, { attack: Point[]; rush: Point[]; defend: Point[]; back: Point[] }> = {
  even5: {
    attack: [
      [70, -26],
      [74, 4],
      [70, 26],
      [33, -17],
      [33, 17],
    ],
    rush: [
      [12, -28],
      [2, 0],
      [12, 28],
      [-14, -14],
      [-14, 14],
    ],
    defend: [
      [-46, -18],
      [-66, 0],
      [-46, 18],
      [-78, -8],
      [-78, 8],
    ],
    back: [
      [-4, -22],
      [-8, 0],
      [-4, 22],
      [-26, -12],
      [-26, 12],
    ],
  },
  pp5: {
    attack: [
      [36, 0],
      [56, -27],
      [62, 0],
      [56, 27],
      [84, 0],
    ],
    rush: [
      [-14, -12],
      [10, -28],
      [2, 0],
      [10, 28],
      [-12, 12],
    ],
    defend: [
      [-78, -8],
      [-46, -18],
      [-66, 0],
      [-46, 18],
      [-78, 8],
    ],
    back: [
      [-26, -12],
      [-4, -22],
      [-8, 0],
      [-4, 22],
      [-26, 12],
    ],
  },
  4: {
    attack: [
      [72, 12],
      [66, -22],
      [34, -15],
      [34, 15],
    ],
    rush: [
      [4, 0],
      [12, -24],
      [-12, -13],
      [-12, 13],
    ],
    defend: [
      [-54, -9],
      [-54, 9],
      [-77, -8],
      [-77, 8],
    ],
    back: [
      [-6, -8],
      [-14, 8],
      [-26, -12],
      [-26, 12],
    ],
  },
  3: {
    attack: [
      [68, 0],
      [60, -22],
      [38, 14],
    ],
    rush: [
      [4, 0],
      [10, -22],
      [-12, 8],
    ],
    defend: [
      [-58, 0],
      [-76, -8],
      [-76, 8],
    ],
    back: [
      [-6, 0],
      [-24, -10],
      [-24, 10],
    ],
  },
  6: {
    attack: [
      [70, -26],
      [74, 4],
      [70, 26],
      [33, -17],
      [33, 17],
      [83, -3],
    ],
    rush: [
      [12, -28],
      [2, 0],
      [12, 28],
      [-14, -14],
      [-14, 14],
      [15, 6],
    ],
    defend: [
      [-46, -18],
      [-66, 0],
      [-46, 18],
      [-78, -8],
      [-78, 8],
      [-60, 0],
    ],
    back: [
      [-4, -22],
      [-8, 0],
      [-4, 22],
      [-26, -12],
      [-26, 12],
      [-14, 0],
    ],
  },
};
const infractions = [
  "Tripping",
  "Hooking",
  "Interference",
  "Slashing",
  "Holding",
  "High-sticking",
  "Cross-checking",
  "Roughing",
];
const injuries: [string, number][] = [
  ["Upper-body injury", 9],
  ["Lower-body injury", 14],
  ["Shoulder injury", 26],
  ["Knee injury", 38],
  ["Hand injury", 21],
];
const teamStat = (): TeamStat => ({
  score: 0,
  shots: 0,
  attempts: 0,
  xg: 0,
  hits: 0,
  blocks: 0,
  fow: 0,
  pim: 0,
  ppGoals: 0,
  ppChances: 0,
  possession: 0,
  zone: 0,
  passes: 0,
  passesCompleted: 0,
  giveaways: 0,
  takeaways: 0,
  entries: 0,
  entriesCarried: 0,
});

class PreviewSession implements MatchSession {
  readonly setup: MatchSetup;
  #tracking: boolean;
  #rng: () => number;
  #t = 0;
  #period = 1;
  #clock = 1200;
  #clubs: [Club, Club];
  #with: Side = "home";
  #carrier = "";
  #puck: Point = [0, 0];
  #seen: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  #passers: string[] = [];
  #rebound = false;
  #faceoff: Point | null = [0, 0];
  #pause = 4;
  #penalties: Penalty[] = [];
  #stats: Record<string, StatLine> = {};
  #teams: [TeamStat, TeamStat] = [teamStat(), teamStat()];
  #byPeriod: [number[], number[]] = [[0], [0]];
  #energy: Record<string, number> = {};
  #bodies = new Map<string, Body>();
  #leaving = new Map<string, { side: Side; until: number }>();
  #frames: Frame[] = [];
  #events: MatchEvent[] = [];
  #states: GameState[] = [];
  #all: MatchEvent[] = [];
  #serial = 0;
  #lastState = -9;
  #done = false;
  #finish: Finish = "REG";
  #injuries: MatchReport["injuries"] = [];
  #log: TimedCommand[];
  #shootout = { round: 0, goals: [0, 0] as [number, number], order: [[], []] as string[][] };

  constructor(setup: MatchSetup, tracking: boolean, log: TimedCommand[] = []) {
    this.setup = structuredClone(setup);
    this.#tracking = tracking;
    this.#log = [...log].sort((a, b) => a.at - b.at);
    this.#rng = generator(setup.seed);
    this.#clubs = this.setup.teams.map((sheet, i): Club => {
      const byId = new Map(sheet.players.map((p) => [p.id, p]));
      const wrong = checkLines(sheet.lines, byId);
      if (wrong.length) throw Error(sheet.name + ": " + wrong[0]);
      for (const p of sheet.players) {
        this.#stats[p.id] = emptyStats();
        this.#energy[p.id] = 100;
      }
      return {
        sheet,
        side: i ? "away" : "home",
        byId,
        goalie: sheet.lines.goalies[0],
        pulled: false,
        autoPull: sheet.tactics.emptyNet === "Assistant decides",
        timeouts: 1,
        ice: [],
        unit: { forwards: 0, defence: 0, special: null },
        shift: 0,
        out: new Set(),
        pending: [],
      };
    }) as [Club, Club];
    this.#emit("period-start", null, "The puck is about to drop.");
    this.#snapshot(true);
  }

  get time() {
    return this.#t;
  }
  async advance(t: number): Promise<Batch> {
    this.#run(t);
    const batch = {
      frames: this.#frames,
      events: this.#events,
      states: this.#states,
      done: this.#done,
    };
    this.#frames = [];
    this.#events = [];
    this.#states = [];
    return batch;
  }
  async send(side: Side, command: Command): Promise<Receipt> {
    return this.#receive({ at: this.#t, side, command });
  }
  close() {
    this.#done = true;
  }
  finishNow() {
    this.#run(Infinity);
    return this.report();
  }
  report(): MatchReport {
    if (!this.#done || this.#teams[0].score === this.#teams[1].score)
      throw Error("The game is not over.");
    const scored = Object.entries(this.#stats).map(([id, s]) => ({
      id,
      worth: s.sa
        ? (s.sa - s.ga) * 0.12 - s.ga * 0.7
        : s.g * 3 + s.a * 2 + (s.sog + s.blocks + s.takeaways) * 0.2,
    }));
    return {
      matchId: this.setup.matchId,
      engine: info,
      finish: this.#finish,
      score: [this.#teams[0].score, this.#teams[1].score],
      final: this.#state(),
      events: this.#all,
      injuries: this.#injuries,
      stars: scored
        .sort((a, b) => b.worth - a.worth)
        .slice(0, 3)
        .map((x) => x.id),
    };
  }

  #run(until: number) {
    while (!this.#done && this.#t < until) {
      while (this.#log.length && this.#log[0].at <= this.#t + 1e-9)
        this.#receive(this.#log.shift()!);
      if (this.#period === 5 && !this.setup.rules.playoff) this.#attempt();
      else if (this.#faceoff) this.#drop();
      else this.#live();
    }
  }
  #club(side: Side) {
    return this.#clubs[sideIndex(side)];
  }
  #dir(side: Side, period = this.#period) {
    return (side === "home" ? 1 : -1) * (period % 2 ? 1 : -1);
  }
  #rating(id: string, key: keyof PlayerSheet["ratings"]) {
    return (this.#clubs[0].byId.get(id) ?? this.#clubs[1].byId.get(id))!.ratings[key];
  }
  #name(id: string) {
    return (this.#clubs[0].byId.get(id) ?? this.#clubs[1].byId.get(id))!.name;
  }
  #boxed(side: Side) {
    return this.#penalties.filter((p) => p.side === side);
  }
  #skaters(side: Side) {
    const ours = this.#boxed(side).length,
      theirs = this.#boxed(other(side)).length;
    const short =
      this.#period > 3 && !this.setup.rules.playoff
        ? Math.min(5, 3 + Math.max(0, theirs - ours))
        : 5 - Math.min(2, ours);
    return short + Number(this.#club(side).pulled);
  }

  // Coaching
  #receive({ side, command }: TimedCommand): Receipt {
    const club = this.#club(side);
    const receipt = (
      status: Receipt["status"],
      applies: Receipt["applies"],
      reason?: string,
    ): Receipt => ({
      at: this.#t,
      side,
      command,
      status,
      applies,
      effect: info.models.includes(command.type) ? "modelled" : "recorded",
      reason,
      period: this.#period,
      clock: this.#clock,
    });
    if (this.#done) return receipt("rejected", "immediately", "The game is over.");
    switch (command.type) {
      case "lines": {
        const wrong = checkLines(command.lines, club.byId);
        if (wrong.length) return receipt("rejected", "next change", wrong[0]);
        club.sheet.lines = { ...structuredClone(command.lines), goalies: club.sheet.lines.goalies };
        return receipt("accepted", "next change");
      }
      case "tactics":
        Object.assign(club.sheet.tactics, command.tactics);
        club.autoPull = club.sheet.tactics.emptyNet === "Assistant decides";
        return receipt("accepted", "next change");
      case "matching":
        club.sheet.matching = command.rules;
        return receipt("accepted", "next change");
      case "instruction":
        if (!club.byId.has(command.playerId))
          return receipt("rejected", "next change", "That player is not dressed.");
        club.sheet.instructions[command.playerId] = command.instruction;
        return receipt("accepted", "next change");
      case "goalie":
        if (club.byId.get(command.playerId)?.position !== "G")
          return receipt("rejected", "next whistle", "Choose a dressed goalie.");
        if (command.playerId === club.goalie)
          return receipt("rejected", "next whistle", "That goalie is already in net.");
        club.pending = [...club.pending.filter((c) => c.type !== "goalie"), command];
        return receipt("accepted", "next whistle");
      case "timeout":
        if (!club.timeouts)
          return receipt("rejected", "next whistle", "The timeout is already used.");
        if (club.pending.some((c) => c.type === "timeout"))
          return receipt("rejected", "next whistle", "A timeout is already called.");
        club.pending.push(command);
        return receipt("accepted", "next whistle");
      case "empty-net":
        if (this.#period === 5 && !this.setup.rules.playoff)
          return receipt("rejected", "immediately", "Goalies stay in for the shootout.");
        if (club.pulled === command.pulled)
          return receipt(
            "rejected",
            "immediately",
            command.pulled ? "The net is already empty." : "The goalie is already in net.",
          );
        club.pulled = command.pulled;
        club.autoPull = false;
        this.#emit(
          "goalie-change",
          side,
          `${club.sheet.short} ${command.pulled ? "pull the goalie" : "put the goalie back in"}.`,
          { importance: 1 },
        );
        this.#change(club);
        this.#snapshot(true);
        return receipt("accepted", "immediately");
    }
  }
  #whistle() {
    for (const club of this.#clubs) {
      for (const command of club.pending) {
        if (command.type === "goalie") {
          this.#emit(
            "goalie-change",
            club.side,
            `${this.#name(command.playerId)} replaces ${this.#name(club.goalie)}.`,
            {
              player: command.playerId,
              other: club.goalie,
              importance: 1,
            },
          );
          club.goalie = command.playerId;
        } else if (command.type === "timeout") {
          club.timeouts--;
          this.#pause += 8;
          for (const c of this.#clubs)
            for (const id of c.ice) this.#energy[id] = Math.min(100, this.#energy[id] + 20);
          this.#emit("timeout", club.side, `Timeout, ${club.sheet.name}.`, { importance: 1 });
        }
      }
      club.pending = [];
    }
  }

  // Who is on the ice
  #change(club: Club) {
    const { forwards, defence, powerPlay, penaltyKill } = club.sheet.lines;
    const n = this.#skaters(club.side) - Number(club.pulled),
      them = this.#clubs[1 - sideIndex(club.side)];
    const rival = this.#skaters(them.side) - Number(them.pulled);
    const fresh = (unit: string[], weight: number) =>
      unit.reduce((sum, id) => sum + this.#energy[id], 0) / unit.length + weight;
    const best = (units: string[][], weights: number[]) => {
      const values = units.map((u, i) => fresh(u, weights[i]));
      return values.indexOf(Math.max(...values));
    };
    const f = best(forwards, [12, 8, 4, 0]),
      d = best(defence, [9, 4, -6]);
    let want: string[];
    club.unit = { forwards: f, defence: d, special: n > rival ? "pp" : n < rival ? "pk" : null };
    if (n > rival) {
      const u = best(powerPlay, [14, 0]);
      club.unit.forwards = club.unit.defence = u;
      want = powerPlay[u].slice(0, n);
    } else if (n < rival) {
      const u = best(penaltyKill, [4, 0]);
      club.unit.forwards = club.unit.defence = u;
      const k = penaltyKill[u];
      want = n >= 4 ? [...k] : [k[0], k[2], k[3]];
    } else {
      const [lw, c, rw] = forwards[f],
        [ld, rd] = defence[d];
      want = n >= 5 ? [lw, c, rw, ld, rd] : n === 4 ? [c, lw, ld, rd] : [c, lw, ld];
    }
    if (club.pulled) want.push("");
    const box = new Set(this.#boxed(club.side).map((p) => p.player));
    const ok = (id: string) => !!id && !box.has(id) && !club.out.has(id);
    const chosen = want.map((id) => (ok(id) ? id : ""));
    for (let i = 0; i < chosen.length; i++) {
      if (chosen[i]) continue;
      const lost = club.byId.get(want[i]);
      const defender = !!lost && /D$/.test(lost.position);
      const spare = [...club.byId.values()]
        .filter((p) => p.position !== "G" && ok(p.id) && !chosen.includes(p.id))
        .sort(
          (a, b) =>
            Number(/D$/.test(b.position) === defender) -
              Number(/D$/.test(a.position) === defender) ||
            this.#energy[b.id] - this.#energy[a.id] ||
            a.id.localeCompare(b.id),
        )[0];
      if (spare) chosen[i] = spare.id;
    }
    const next = chosen.filter(Boolean);
    for (const id of club.ice)
      if (!next.includes(id)) this.#leaving.set(id, { side: club.side, until: this.#t + 4 });
    for (const id of next) this.#leaving.delete(id);
    club.ice = next;
    club.shift = this.#t;
    if (this.#with === club.side && !next.includes(this.#carrier) && next.length) {
      this.#carrier = next[0];
      this.#chase = true;
    }
  }
  #changeBoth() {
    this.#change(this.#clubs[0]);
    this.#change(this.#clubs[1]);
  }

  // Record keeping
  #emit(type: MatchEvent["type"], side: Side | null, text: string, more: Partial<MatchEvent> = {}) {
    const event: MatchEvent = {
      id: ++this.#serial,
      t: this.#t,
      period: this.#period,
      clock: this.#clock,
      type,
      side,
      score: [this.#teams[0].score, this.#teams[1].score],
      importance: 0,
      text,
      ...more,
    };
    if (this.#tracking) this.#events.push(event);
    if (this.#tracking || type !== "pass") this.#all.push(event);
    if (event.importance || type === "shot") this.#snapshot(true);
    return event;
  }
  #state(): GameState {
    const n = [this.#skaters("home"), this.#skaters("away")];
    return structuredClone({
      t: this.#t,
      period: this.#period,
      clock: this.#clock,
      strength: this.#period === 5 && !this.setup.rules.playoff ? "Shootout" : n[0] + " on " + n[1],
      penalties: this.#penalties,
      goalies: [this.#clubs[0].goalie, this.#clubs[1].goalie] as [string, string],
      netEmpty: [this.#clubs[0].pulled, this.#clubs[1].pulled] as [boolean, boolean],
      timeouts: [this.#clubs[0].timeouts, this.#clubs[1].timeouts] as [number, number],
      units: this.#clubs.map((c) => c.unit),
      energy: this.#energy,
      players: this.#stats,
      teams: this.#teams,
      byPeriod: this.#byPeriod,
    });
  }
  #snapshot(force = false) {
    if (!this.#tracking || (!force && this.#t - this.#lastState < 5)) return;
    // One state per moment: a later one at the same time is the more complete.
    if (this.#states.at(-1)?.t === this.#t) this.#states.pop();
    this.#states.push(this.#state());
    this.#lastState = this.#t;
  }

  /** Plays out a movement. False when the period ended before it finished. */
  #play(p: Play): boolean {
    let dur = p.dur,
      finished = true;
    if (p.live && dur >= this.#clock) {
      dur = this.#clock;
      finished = false;
    }
    if (this.#tracking) this.#move(p, dur);
    const start = this.#clock;
    this.#t += dur;
    if (!p.live) {
      for (const id in this.#energy) this.#energy[id] = Math.min(100, this.#energy[id] + dur * 0.4);
      this.#snapshot();
      return true;
    }
    this.#clock = finished ? start - dur : 0;
    const i = sideIndex(this.#with);
    this.#teams[i].possession += dur;
    if (this.#puck[0] * this.#dir(this.#with) > RINK.blueLine) this.#teams[i].zone += dur;
    for (const c of this.#clubs) {
      const on = new Set(c.ice);
      for (const id of c.byId.keys()) {
        if (!on.has(id)) {
          if (c.byId.get(id)!.position !== "G")
            this.#energy[id] = Math.min(
              100 - this.#stats[id].toi / 90,
              this.#energy[id] + dur * 0.33,
            );
          continue;
        }
        const s = this.#stats[id];
        s.toi += dur;
        if (c.unit.special === "pp") s.ppToi += dur;
        if (c.unit.special === "pk") s.pkToi += dur;
        this.#energy[id] = Math.max(5, this.#energy[id] - dur * 0.85);
      }
      if (!c.pulled) this.#stats[c.goalie].toi += dur;
    }
    const before = this.#penalties.length;
    for (const x of this.#penalties) x.remaining -= dur;
    this.#penalties = this.#penalties.filter((x) => x.remaining > 0.001);
    if (this.#penalties.length < before) this.#changeBoth();
    this.#snapshot();
    if (!finished) this.#endPeriod();
    return finished;
  }
  #endPeriod() {
    const [a, b] = this.#teams.map((x) => x.score);
    const names = ["", "first period", "second period", "third period"];
    this.#emit(
      "period-end",
      null,
      this.#period <= 3 ? `End of the ${names[this.#period]}.` : "End of overtime.",
      { importance: 1 },
    );
    if (this.#period >= 3 && a !== b) return this.#final();
    this.#play({ kind: "dead", live: false, dur: 3, to: this.#puck });
    this.#period++;
    this.#finish = this.#period > 3 ? "OT" : "REG";
    for (const c of this.#clubs) c.pulled = false;
    for (const id in this.#energy) this.#energy[id] = Math.min(100, this.#energy[id] + 40);
    if (this.#period === 5 && !this.setup.rules.playoff) {
      this.#finish = "SO";
      this.#clock = 0;
      this.#penalties = [];
      this.#byPeriod.forEach((x) => x.push(0));
      this.#shootout.order = this.#clubs.map((c) =>
        [...c.byId.values()]
          .filter((p) => p.position !== "G" && !c.out.has(p.id))
          .sort((x, y) => y.ratings.shooting + y.ratings.puck - x.ratings.shooting - x.ratings.puck)
          .map((p) => p.id),
      );
      this.#emit("period-start", null, "Shootout.", { importance: 2 });
      return;
    }
    this.#clock = this.#period > 3 && !this.setup.rules.playoff ? 300 : 1200;
    this.#byPeriod.forEach((x) => x.push(0));
    this.#faceoff = [0, 0];
    this.#pause = 4;
    this.#emit(
      "period-start",
      null,
      this.#period > 3 ? "Overtime." : `Start of the ${names[this.#period]}.`,
    );
  }
  #final() {
    this.#emit("final", null, "Final.", { importance: 1 });
    this.#play({ kind: "dead", live: false, dur: 2, to: this.#puck });
    this.#snapshot(true);
    this.#done = true;
  }

  // Hockey
  #stop(spot: Point, pause = 5) {
    this.#faceoff = spot;
    this.#pause = pause;
    this.#rebound = false;
    this.#chase = false;
    this.#passers = [];
  }
  #dot(zone: number, dir: number): Point {
    const y = this.#rng() < 0.5 ? -22 : 22;
    return [zone * dir, y];
  }
  #drop() {
    this.#whistle();
    const spot = this.#faceoff!;
    // The trailing club's bench pulls its goalie late when that is left to the assistant.
    this.#pullCheck();
    this.#changeBoth();
    this.#play({ kind: "dead", live: false, dur: this.#pause, to: spot, spot });
    this.#faceoff = null;
    this.#puck = [...spot];
    const taker = (c: Club) =>
      [...c.ice].sort((a, b) => this.#rating(b, "faceoffs") - this.#rating(a, "faceoffs"))[0];
    const [h, a] = this.#clubs.map(taker);
    const home =
      this.#rng() <
      clamp(0.5 + (this.#rating(h, "faceoffs") - this.#rating(a, "faceoffs")) / 200, 0.25, 0.75);
    const [won, lost, side]: [string, string, Side] = home ? [h, a, "home"] : [a, h, "away"];
    this.#stats[won].fow++;
    this.#stats[lost].fol++;
    this.#teams[sideIndex(side)].fow++;
    this.#with = side;
    const club = this.#club(side);
    const back = club.ice.at(club.pulled ? -2 : -1)!;
    this.#emit("faceoff", side, `${this.#name(won)} wins the faceoff.`, {
      player: won,
      other: lost,
      x: spot[0],
      y: spot[1],
    });
    const dir = this.#dir(side);
    const to: Point = [clamp(spot[0] - dir * 14, -90, 90), clamp(spot[1] * 0.8, -36, 36)];
    this.#carrier = back;
    if (this.#play({ kind: "pass", live: true, dur: 1.1, to, carrier: won, receiver: back }))
      this.#puck = to;
  }
  #pullCheck() {
    for (const c of this.#clubs) {
      if (!c.autoPull || this.#period !== 3) continue;
      const i = sideIndex(c.side);
      const gap = this.#teams[1 - i].score - this.#teams[i].score;
      const pull = (gap === 1 && this.#clock < 95) || (gap === 2 && this.#clock < 150);
      if (pull === c.pulled) continue;
      c.pulled = pull;
      this.#emit(
        "goalie-change",
        c.side,
        `${c.sheet.short} ${pull ? "pull the goalie" : "put the goalie back in"}.`,
        { importance: 1 },
      );
      this.#change(c);
    }
  }
  /** Where a teammate would be for this puck position. */
  #place(club: Club, index: number, puck: Point): Point {
    const dir = this.#dir(club.side),
      attacking = this.#with === club.side;
    const n = club.ice.length;
    const shape = shapes[n === 5 ? (club.unit.special === "pp" ? "pp5" : "even5") : clamp(n, 3, 6)];
    const x = puck[0] * dir,
      y = puck[1] * dir;
    let p: Point;
    if (attacking) {
      const [a, b] = (x > RINK.blueLine ? shape.attack : shape.rush)[index];
      p = x > RINK.blueLine ? [a, b + y * 0.22] : [clamp(x + a, -84, 22), b + y * 0.15];
    } else {
      const [a, b] = (x < -RINK.blueLine ? shape.defend : shape.back)[index];
      p =
        x < -RINK.blueLine
          ? [a + (x + 72) * 0.2, b + y * 0.35]
          : [clamp(x + a, -78, 60), b + y * 0.3];
    }
    return [p[0] * dir, clamp(p[1] * dir, -38, 38)];
  }
  /** The nearest player goes and gets a loose puck. */
  #recover(club: Club) {
    const [x, y] = this.#puck;
    const gap = club.ice.map((_, i) => {
      const q = this.#place(club, i, this.#puck);
      return Math.hypot(q[0] - x, q[1] - y);
    });
    this.#carrier = club.ice[gap.indexOf(Math.min(...gap))];
    this.#chase = true;
  }
  #chase = false;
  #turnover(to: Point, giver: string, forced: boolean) {
    const side = other(this.#with);
    this.#with = side;
    this.#passers = [];
    this.#rebound = false;
    const club = this.#club(side);
    const near = club.ice
      .map((id, i) => {
        const q = this.#place(club, i, to);
        return { id, d: Math.hypot(q[0] - to[0], q[1] - to[1]) };
      })
      .sort((a, b) => a.d - b.d)[0].id;
    this.#carrier = near;
    this.#puck = to;
    this.#chase = true;
    // Most lost pucks are nobody's giveaway or takeaway.
    if (this.#rng() > 0.09) return;
    const i = sideIndex(side);
    if (forced) {
      this.#stats[near].takeaways++;
      this.#teams[i].takeaways++;
      this.#emit("takeaway", side, `${this.#name(near)} takes the puck.`, {
        player: near,
        other: giver,
        x: to[0],
        y: to[1],
      });
    } else {
      this.#stats[giver].giveaways++;
      this.#teams[1 - i].giveaways++;
      this.#emit("giveaway", other(side), `${this.#name(giver)} gives the puck away.`, {
        player: giver,
        other: near,
        x: to[0],
        y: to[1],
      });
    }
  }
  #live() {
    const rng = this.#rng;
    this.#pullCheck();
    for (const c of this.#clubs) {
      const deep = this.#with !== c.side && this.#puck[0] * this.#dir(c.side) < -RINK.blueLine;
      if (!deep && this.#t - c.shift > 36 && rng() < 0.45) this.#change(c);
    }
    const side = this.#with,
      club = this.#club(side),
      foe = this.#club(other(side)),
      dir = this.#dir(side),
      i = sideIndex(side);
    if (!club.ice.includes(this.#carrier)) this.#carrier = club.ice[0];
    if (this.#chase) {
      this.#chase = false;
      const dur = this.#rebound ? 0.6 : 1.3;
      if (!this.#play({ kind: "loose", live: true, dur, to: this.#puck, receiver: this.#carrier }))
        return;
    }
    const x = this.#puck[0] * dir;
    const edge =
      (this.#rating(this.#carrier, "puck") -
        foe.ice.reduce((n, id) => n + this.#rating(id, "defence"), 0) / foe.ice.length) /
        500 +
      (club.ice.length - foe.ice.length) * 0.03;

    if (rng() < 0.026) {
      const hitter = foe.ice[Math.floor(rng() * foe.ice.length)];
      this.#stats[hitter].hits++;
      this.#teams[1 - i].hits++;
      this.#emit("hit", foe.side, `${this.#name(hitter)} hits ${this.#name(this.#carrier)}.`, {
        player: hitter,
        other: this.#carrier,
        x: this.#puck[0],
        y: this.#puck[1],
      });
      if (rng() < 0.004) this.#injure(club, this.#carrier);
    }
    if (rng() < 0.0034 && this.#boxed("home").length + this.#boxed("away").length < 2) {
      this.#penalise(rng() < 0.7 ? foe : club);
      return;
    }
    if (x < -RINK.blueLine) {
      const r = rng();
      if (r < 0.1 - edge) return void this.#loose(rng() < 0.5);
      if (r < 0.12) {
        // Icing
        if (
          !this.#play({
            kind: "loose",
            live: true,
            dur: 2.6,
            to: [95 * dir, 20 * (rng() - 0.5)],
            carrier: this.#carrier,
          })
        )
          return;
        this.#emit("stoppage", side, `Icing, ${club.sheet.short}.`);
        return this.#stop(this.#dot(-69, dir));
      }
      if (r < 0.72) return void this.#pass(edge, [clamp(x + 12 + rng() * 38, -80, 20), 0]);
      return void this.#carry([clamp(x + 24 + rng() * 34, -60, 18) * dir, (rng() - 0.5) * 60]);
    }
    if (x <= RINK.blueLine) {
      const r = rng();
      if (r < 0.22) return void this.#pass(edge, null);
      if (r < 0.25) {
        this.#emit("stoppage", side, `Offside, ${club.sheet.short}.`);
        return this.#stop([20 * dir, rng() < 0.5 ? -22 : 22]);
      }
      const team = this.#teams[i];
      team.entries++;
      const carried = r < 0.66,
        from = [...this.#puck] as Point;
      const made = rng() < (carried ? 0.66 : 0.48) + edge;
      const to: Point = carried
        ? [(made ? 34 + rng() * 16 : 24) * dir, clamp(this.#puck[1] + (rng() - 0.5) * 36, -36, 36)]
        : [93 * dir, (rng() < 0.5 ? -1 : 1) * (22 + rng() * 10)];
      const who = this.#carrier;
      if (
        carried
          ? !this.#carry(to)
          : !this.#play({ kind: "loose", live: true, dur: 2.2, to, carrier: who })
      )
        return;
      if (made && carried) team.entriesCarried++;
      this.#emit(
        "entry",
        side,
        `${this.#name(who)} ${carried ? (made ? "carries it in" : "is stopped at the line") : "dumps it in"}.`,
        {
          player: who,
          x: from[0],
          y: from[1],
          to: { x: to[0], y: to[1] },
          outcome: !made ? "failed" : carried ? "carried" : "dumped",
        },
      );
      if (!made) return void this.#turnover(to, who, carried);
      if (!carried) {
        this.#puck = to;
        this.#passers = [];
        this.#recover(club);
      }
      return;
    }
    const d = Math.hypot(RINK.goalLine - x, this.#puck[1]);
    const behind = x > RINK.goalLine - 3;
    const open = foe.pulled ? 0.3 : 0;
    const shoot = behind
      ? 0
      : (this.#rebound ? 0.45 : d < 24 ? 0.24 : d < 42 ? 0.135 : 0.08) + open;
    const r = rng();
    if (r < shoot) return this.#shoot(d);
    if (r < shoot + 0.13 - edge) return void this.#loose(rng() < 0.55);
    this.#rebound = false;
    if (r < 0.84) return void this.#pass(edge, null);
    const to: Point = [
      clamp(x + (rng() - 0.42) * 34, 30, 92) * dir,
      clamp(this.#puck[1] + (rng() - 0.5) * 34, -36, 36),
    ];
    this.#carry(to);
  }
  #carry(target: Point) {
    const far = Math.hypot(target[0] - this.#puck[0], target[1] - this.#puck[1]);
    if (
      !this.#play({
        kind: "carry",
        live: true,
        dur: clamp(far / 21, 0.8, 4.5),
        to: target,
        carrier: this.#carrier,
      })
    )
      return false;
    this.#puck = target;
    return true;
  }
  #loose(forced: boolean) {
    const to: Point = [
      clamp(this.#puck[0] + (this.#rng() - 0.5) * 12, -96, 96),
      clamp(this.#puck[1] + (this.#rng() - 0.5) * 12, -39, 39),
    ];
    const giver = this.#carrier;
    if (this.#play({ kind: "loose", live: true, dur: 0.8, to, carrier: giver }))
      this.#turnover(to, giver, forced);
  }
  #pass(edge: number, ahead: Point | null) {
    const rng = this.#rng,
      side = this.#with,
      club = this.#club(side),
      dir = this.#dir(side),
      i = sideIndex(side);
    const from = this.#carrier;
    const mates = club.ice.map((id, k) => ({ id, k })).filter((m) => m.id !== from);
    const mate = mates[Math.floor(rng() * mates.length)];
    const base = this.#place(club, mate.k, ahead ? [ahead[0] * dir, this.#puck[1]] : this.#puck);
    const to: Point = [
      clamp(base[0] + (rng() - 0.5) * 12, -94, 94),
      clamp(base[1] + (rng() - 0.5) * 10, -39, 39),
    ];
    const start = [...this.#puck] as Point;
    const far = Math.hypot(to[0] - start[0], to[1] - start[1]);
    const good = rng() < 0.87 + edge + (this.#rating(from, "passing") - 72) / 400 - far / 900;
    this.#stats[from].passes++;
    this.#teams[i].passes++;
    if (
      !this.#play({
        kind: "pass",
        live: true,
        dur: clamp(far / 52, 0.45, 2) + 0.55,
        to,
        carrier: from,
        receiver: mate.id,
      })
    )
      return;
    this.#emit("pass", side, `${this.#name(from)} to ${this.#name(mate.id)}.`, {
      player: from,
      other: mate.id,
      x: start[0],
      y: start[1],
      to: { x: to[0], y: to[1] },
      outcome: good ? "complete" : "failed",
    });
    if (!good) return this.#turnover(to, from, rng() < 0.5);
    this.#stats[from].passesCompleted++;
    this.#teams[i].passesCompleted++;
    this.#passers = [from, ...this.#passers.filter((id) => id !== from && id !== mate.id)].slice(
      0,
      2,
    );
    this.#carrier = mate.id;
    this.#puck = to;
  }
  #strength(side: Side) {
    if (this.#club(other(side)).pulled) return "EN";
    const a = this.#skaters(side) - Number(this.#club(side).pulled),
      b = this.#skaters(other(side));
    return a > b ? "PP" : a < b ? "SH" : "EV";
  }
  #shoot(d: number) {
    const rng = this.#rng,
      side = this.#with,
      club = this.#club(side),
      foe = this.#club(other(side)),
      dir = this.#dir(side),
      i = sideIndex(side);
    const id = this.#carrier,
      s = this.#stats[id],
      from = [...this.#puck] as Point;
    const angle = Math.atan2(Math.abs(from[1]), Math.max(1, RINK.goalLine - from[0] * dir));
    const strength = this.#strength(side);
    const keeper = foe.goalie;
    const xg = foe.pulled
      ? clamp(0.75 - d / 260, 0.2, 0.9)
      : clamp(
          0.27 *
            Math.exp(-d / 25) *
            (0.45 + 0.55 * Math.cos(angle)) *
            (this.#rebound ? 1.7 : 1) *
            (strength === "PP" ? 1.25 : 1) *
            Math.exp((this.#rating(id, "shooting") - this.#rating(keeper, "goaltending")) / 70),
          0.006,
          0.6,
        );
    const shotType = this.#rebound
      ? "Rebound"
      : d > 48
        ? "Slap shot"
        : d < 12
          ? "Tip-in"
          : rng() < 0.65
            ? "Wrist shot"
            : "Snap shot";
    const blocked = !foe.pulled && rng() < clamp(0.1 + d / 260, 0.08, 0.34);
    const goal = !blocked && rng() < xg;
    const missed = !blocked && !goal && rng() < 0.3;
    const blockers = foe.ice;
    const blocker = blockers[Math.floor(rng() * blockers.length)];
    const to: Point = blocked
      ? [from[0] + (RINK.goalLine * dir - from[0]) * 0.35, from[1] * 0.65]
      : missed
        ? [97 * dir, (rng() < 0.5 ? -1 : 1) * (5 + rng() * 12)]
        : [(goal ? 91 : 85.5) * dir, (rng() - 0.5) * 4.6];
    if (!this.#play({ kind: "shot", live: true, dur: clamp(d / 95, 0.3, 0.8), to, carrier: id }))
      return;
    s.attempts++;
    this.#teams[i].attempts++;
    const even = strength === "EV";
    const chance = blocked ? 0 : xg;
    for (const c of this.#clubs)
      if (even)
        for (const on of c.ice) {
          const z = this.#stats[on];
          if (c === club) {
            z.onFor++;
            z.onXgFor! += chance;
          } else {
            z.onAgainst++;
            z.onXgAgainst! += chance;
          }
        }
    s.xg! += chance;
    this.#teams[i].xg! += chance;
    const facts = {
      player: id,
      x: from[0],
      y: from[1],
      to: { x: to[0], y: to[1] },
      shotType,
      strength,
      xg: blocked ? null : xg,
    };
    const importance = blocked ? 0 : xg >= 0.17 ? 3 : xg >= 0.09 ? 2 : missed ? 0 : 1;
    this.#rebound = false;
    this.#puck = to;
    if (!blocked && !missed) {
      s.sog++;
      this.#teams[i].shots++;
      if (!foe.pulled) {
        const g = this.#stats[keeper];
        g.sa++;
        g.xga! += xg;
        if (xg >= 0.15) g.hdsa++;
        if (goal) {
          g.ga++;
          if (xg >= 0.15) g.hdga++;
        }
      }
    }
    if (goal) return this.#score(id, strength, facts);
    if (blocked) {
      this.#stats[blocker].blocks++;
      this.#teams[1 - i].blocks++;
      this.#emit("shot", side, `${this.#name(blocker)} blocks ${this.#name(id)}.`, {
        ...facts,
        other: blocker,
        outcome: "blocked",
        importance,
      });
      if (rng() < 0.62) this.#take(foe, to);
      else this.#recover(club);
      return;
    }
    if (missed) {
      this.#emit("shot", side, `${this.#name(id)} misses the net.`, {
        ...facts,
        other: keeper,
        outcome: "missed",
        importance,
      });
      if (rng() < 0.55) this.#take(foe, to);
      else this.#recover(club);
      return;
    }
    this.#emit("shot", side, `${this.#name(keeper)} stops ${this.#name(id)}.`, {
      ...facts,
      other: keeper,
      outcome: "saved",
      importance,
    });
    const r = rng();
    if (r < 0.34) {
      this.#emit("stoppage", foe.side, `${this.#name(keeper)} covers the puck.`);
      this.#stop(this.#dot(69, dir));
    } else if (r < 0.52) {
      const out: Point = [(76 + rng() * 7) * dir, (rng() - 0.5) * 18];
      if (!this.#play({ kind: "loose", live: true, dur: 0.5, to: out })) return;
      this.#puck = out;
      this.#rebound = true;
      this.#recover(club);
    } else {
      const out: Point = [90 * dir, (rng() < 0.5 ? -1 : 1) * 28];
      if (this.#play({ kind: "loose", live: true, dur: 0.9, to: out })) this.#take(foe, out);
    }
  }
  #take(club: Club, at: Point) {
    this.#with = club.side;
    this.#passers = [];
    this.#rebound = false;
    this.#puck = at;
    this.#recover(club);
  }
  #score(id: string, strength: string, facts: Partial<MatchEvent>) {
    const side = this.#with,
      i = sideIndex(side),
      club = this.#club(side),
      foe = this.#club(other(side));
    this.#stats[id].g++;
    this.#teams[i].score++;
    this.#byPeriod[i][this.#period - 1]++;
    const assists = this.#passers
      .filter((p) => p !== id && club.byId.has(p))
      .slice(0, this.#rng() < 0.75 ? 2 : 1);
    for (const a of assists) this.#stats[a].a++;
    if (strength === "PP") {
      this.#teams[i].ppGoals++;
      const out = this.#penalties.findIndex((p) => p.side === foe.side && p.minutes === 2);
      if (out >= 0) this.#penalties.splice(out, 1);
    } else {
      for (const p of club.ice) this.#stats[p].plusMinus++;
      for (const p of foe.ice) this.#stats[p].plusMinus--;
    }
    this.#emit("goal", side, `${this.#name(id)} scores.`, {
      ...facts,
      other: foe.pulled ? undefined : foe.goalie,
      assists,
      outcome: "goal",
      importance: 4,
    });
    this.#play({
      kind: "celebrate",
      live: false,
      dur: 6,
      to: [74 * this.#dir(side), 34],
      carrier: id,
    });
    if (this.#period > 3) return this.#final();
    this.#stop([0, 0], 6);
  }
  #penalise(club: Club) {
    const id = club.ice[Math.floor(this.#rng() * club.ice.length)];
    const infraction = infractions[Math.floor(this.#rng() * infractions.length)];
    this.#penalties.push({ player: id, side: club.side, infraction, minutes: 2, remaining: 120 });
    this.#stats[id].pim += 2;
    const i = sideIndex(club.side);
    this.#teams[i].pim += 2;
    this.#teams[1 - i].ppChances++;
    this.#emit(
      "penalty",
      club.side,
      `${this.#name(id)}, two minutes for ${infraction.toLowerCase()}.`,
      {
        player: id,
        minutes: 2,
        importance: 2,
        x: this.#puck[0],
        y: this.#puck[1],
      },
    );
    this.#stop(this.#dot(-69, this.#dir(club.side)), 7);
  }
  #injure(club: Club, id: string) {
    const [description, base] = injuries[Math.floor(this.#rng() * injuries.length)];
    const days = Math.max(2, Math.round(base * (0.5 + this.#rng() * 1.5)));
    club.out.add(id);
    this.#injuries.push({ player: id, description, days });
    this.#emit("injury", club.side, `${this.#name(id)} leaves the game. ${description}.`, {
      player: id,
      days,
      importance: 1,
    });
    this.#change(club);
  }
  #attempt() {
    const so = this.#shootout,
      turn = so.round % 2;
    const club = this.#clubs[turn],
      foe = this.#clubs[1 - turn],
      dir = this.#dir(club.side);
    const list = so.order[turn];
    const id = list[Math.floor(so.round / 2) % list.length];
    this.#with = club.side;
    this.#carrier = id;
    club.ice = [id];
    foe.ice = [];
    club.pulled = foe.pulled = false;
    this.#puck = [0, 0];
    this.#leaving.clear();
    this.#bodies.set(id, { x: -6 * dir, y: 0, vx: 0, vy: 0 });
    this.#play({ kind: "dead", live: false, dur: 1.5, to: [0, 0], carrier: id });
    const at: Point = [74 * dir, (this.#rng() - 0.5) * 14];
    this.#play({ kind: "carry", live: false, dur: 3.8, to: at, carrier: id });
    this.#puck = at;
    const goal =
      this.#rng() <
      clamp(
        0.32 + (this.#rating(id, "shooting") - this.#rating(foe.goalie, "goaltending")) / 160,
        0.12,
        0.55,
      );
    const to: Point = [(goal ? 91 : 85.5) * dir, (this.#rng() - 0.5) * 4.6];
    this.#play({ kind: "shot", live: false, dur: 0.35, to, carrier: id });
    if (goal) so.goals[turn]++;
    so.round++;
    this.#emit(
      "shootout",
      club.side,
      goal
        ? `${this.#name(id)} scores in the shootout.`
        : `${this.#name(foe.goalie)} stops ${this.#name(id)}.`,
      {
        player: id,
        other: foe.goalie,
        outcome: goal ? "goal" : "saved",
        importance: 3,
        x: at[0],
        y: at[1],
        to: { x: to[0], y: to[1] },
      },
    );
    this.#play({ kind: "dead", live: false, dur: 1.2, to });
    const taken = [Math.ceil(so.round / 2), Math.floor(so.round / 2)];
    const left = taken.map((n) => Math.max(0, 3 - n));
    const [h, a] = so.goals;
    const settled =
      so.round >= 6 ? taken[0] === taken[1] && h !== a : h > a + left[1] || a > h + left[0];
    if (!settled) return;
    const winner = h > a ? 0 : 1;
    // The winning club gets one goal in the final score. No player or goalie is charged for it.
    this.#teams[winner].score++;
    this.#byPeriod[winner][4]++;
    this.#final();
  }

  // Skating. Drawn from the script, and never feeds back into it.
  #move(p: Play, dur: number) {
    const from = { ...this.#seen };
    const end = this.#t + dur;
    const dirs = this.#clubs.map((c) => this.#dir(c.side));
    const shootout = this.#period === 5 && !this.setup.rules.playoff;
    for (let k = Math.ceil((this.#t - 1e-9) / STEP); k * STEP < end - 1e-9; k++) {
      const now = k * STEP,
        gone = now - this.#t,
        u = clamp(gone / (dur || 1), 0, 1);
      const ids: string[] = [];
      const targets: { id: string; to: Point; top: number; due?: number }[] = [];
      const puckAim: Point =
        p.kind === "pass" || p.kind === "carry" ? p.to : [this.#seen.x, this.#seen.y];
      this.#clubs.forEach((c, ci) => {
        const dir = dirs[ci];
        c.ice.forEach((id, i) => {
          let to: Point,
            top = 27,
            due: number | undefined;
          if (shootout) {
            to = p.kind === "dead" ? [-6 * dir, 0] : p.to;
            due = dur - gone;
          } else if (p.spot) to = this.#lineup(c, i, p.spot);
          else if (p.kind === "celebrate") {
            to =
              c.side === this.#with
                ? [p.to[0] + ((i % 3) - 1) * 5, p.to[1] - (i % 2) * 5]
                : this.#lineup(c, i, [0, 0]);
            top = 18;
          } else {
            to = this.#place(c, i, puckAim);
            to = [
              to[0] + Math.sin(now * 0.7 + i * 2 + ci) * 3,
              to[1] + Math.cos(now * 0.6 + i * 3 + ci) * 3,
            ];
          }
          if (p.live && (id === p.receiver || (id === p.carrier && p.kind === "carry"))) {
            to = p.to;
            top = 34;
            due = dur - gone;
          }
          targets.push({ id, to, top, due });
        });
        if (p.live) {
          // The closest defender pressures the puck.
          if (c.side !== this.#with && c.ice.length) {
            const near = targets
              .filter((x) => c.ice.includes(x.id))
              .sort((a, b) => this.#gap(a.id) - this.#gap(b.id))[0];
            near.to = [clamp(this.#seen.x - dir * 4, -97, 97), this.#seen.y * 0.95];
          }
        }
        if (!c.pulled) {
          const gx = -RINK.goalLine * dir;
          const ax = this.#seen.x - gx,
            ay = this.#seen.y;
          const n = Math.hypot(ax, ay) || 1;
          targets.push({
            id: c.goalie,
            to: [gx + dir * Math.max(1.5, (Math.abs(ax) / n) * 5), clamp((ay / n) * 5, -3.4, 3.4)],
            top: 14,
          });
        }
      });
      for (const [id, gone] of this.#leaving) {
        const x = gone.side === "home" ? -18 : 18;
        const b = this.#bodies.get(id);
        if (!b || gone.until < now || Math.hypot(b.x - x, b.y + 41) < 4) {
          this.#leaving.delete(id);
          this.#bodies.delete(id);
        } else targets.push({ id, to: [x, -41], top: 26 });
      }
      const motion = new Float32Array(targets.length * 4);
      targets.forEach(({ id, to, top, due }, i) => {
        let b = this.#bodies.get(id);
        if (!b) {
          const c = this.#clubs[0].byId.has(id) ? 0 : 1;
          b =
            this.#clubs[c].goalie === id
              ? { x: to[0], y: to[1], vx: 0, vy: 0 }
              : { x: c ? 18 : -18, y: -41, vx: 0, vy: 12 };
          this.#bodies.set(id, b);
        }
        let vx = to[0] - b.x,
          vy = to[1] - b.y;
        const far = Math.hypot(vx, vy);
        const pace = Math.min(top, due === undefined ? far * 1.3 : far / Math.max(0.12, due));
        vx = far ? (vx / far) * pace : 0;
        vy = far ? (vy / far) * pace : 0;
        const grip = due === undefined ? 0.32 : 0.6;
        b.vx += (vx - b.vx) * grip;
        b.vy += (vy - b.vy) * grip;
        b.x = clamp(b.x + b.vx * STEP, -98, 98);
        b.y = clamp(b.y + b.vy * STEP, -41, 41);
        ids.push(id);
        motion.set([b.x, b.y, b.vx, b.vy], i * 4);
      });
      const stick = (id: string | undefined): Point => {
        const b = id && this.#bodies.get(id);
        if (!b) return p.to;
        const v = Math.hypot(b.vx, b.vy) || 1;
        return [b.x + (b.vx / v) * 3, b.y + (b.vy / v) * 3];
      };
      let puck: Point,
        z = 0;
      if (p.kind === "carry") {
        const s = stick(p.carrier),
          w = clamp(gone / 0.3, 0, 1);
        puck = [from.x + (s[0] - from.x) * w, from.y + (s[1] - from.y) * w];
      } else if (p.kind === "pass") {
        // Held for a beat, then on its way.
        const hold = 0.25,
          s = stick(p.carrier),
          r = stick(p.receiver);
        const w = clamp((u - hold) / (1 - hold), 0, 1);
        puck = w
          ? [
              this.#release[0] + (r[0] - this.#release[0]) * w,
              this.#release[1] + (r[1] - this.#release[1]) * w,
            ]
          : [from.x + (s[0] - from.x) * (u / hold), from.y + (s[1] - from.y) * (u / hold)];
        if (!w) this.#release = puck;
      } else if (p.kind === "shot") {
        puck = [from.x + (p.to[0] - from.x) * u, from.y + (p.to[1] - from.y) * u];
        z = Math.sin(u * Math.PI) * 2;
      } else if (p.kind === "loose") {
        const w = 1 - (1 - u) ** 2;
        puck = [from.x + (p.to[0] - from.x) * w, from.y + (p.to[1] - from.y) * w];
      } else puck = p.spot && u > 0.6 ? p.spot : [from.x, from.y];
      this.#seen = { x: clamp(puck[0], -99, 99), y: clamp(puck[1], -41.5, 41.5), z };
      this.#frames.push({
        t: now,
        period: this.#period,
        clock: p.live ? Math.max(0, this.#clock - gone) : this.#clock,
        running: p.live,
        onIce: ids,
        motion,
        puck: this.#seen,
        carrier: p.kind === "carry" || (p.kind === "pass" && u < 0.25) ? (p.carrier ?? null) : null,
        possession: p.live || shootout ? this.#with : null,
      });
    }
  }
  #release: Point = [0, 0];
  #gap(id: string) {
    const b = this.#bodies.get(id);
    return b ? Math.hypot(b.x - this.#seen.x, b.y - this.#seen.y) : 999;
  }
  #lineup(club: Club, i: number, spot: Point): Point {
    const dir = this.#dir(club.side);
    // The best faceoff player takes the dot, defenders stay back.
    const taker = [...club.ice].sort(
      (a, b) => this.#rating(b, "faceoffs") - this.#rating(a, "faceoffs"),
    )[0];
    if (club.ice[i] === taker) return [spot[0] - dir * 2.6, spot[1]];
    const slot = club.ice.filter((id) => id !== taker).indexOf(club.ice[i]);
    const [dx, dy] = (
      [
        [3, -16],
        [3, 16],
        [18, -9],
        [18, 9],
        [10, 0],
      ] as Point[]
    )[slot];
    return [clamp(spot[0] - dir * dx, -97, 97), clamp(spot[1] + dy, -39, 39)];
  }
}

export const previewEngine: SimulationEngine = {
  info,
  open: async (setup, log) => new PreviewSession(setup, true, log),
  result: async (setup, log) => new PreviewSession(setup, false, log).finishNow(),
};
