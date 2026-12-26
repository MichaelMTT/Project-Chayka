import type {
  Command,
  EngineInfo,
  MatchEvent,
  MatchReport,
  MatchSession,
  MatchSetup,
  Receipt,
  Side,
  SimulationEngine,
  TimedCommand,
} from "../engine/contract.mts";
import { inMode, opening, sample, speeds, Tape, type Mode } from "./playback.mts";

export type Replay = {
  from: number;
  to: number;
  back: number;
  resume: boolean;
  event: MatchEvent;
  speed: number;
};
type Options = { log?: TimedCommand[]; mode?: Mode; speed?: number; autoReplay?: boolean };
/**
 * Runs one match for the screen: keeps the engine a little ahead of the viewer, moves the viewing
 * time and passes coaching commands on. It holds no hockey logic.
 */
export class MatchController {
  readonly tape = new Tape();
  readonly setup: MatchSetup;
  readonly engine: EngineInfo;
  time = 0;
  /** Furthest moment seen. The interface never shows results past it. */
  seen = 0;
  mode: Mode;
  speed: number;
  playing = false;
  /** A finished game played again. It takes no commands. */
  readonly recorded: boolean;
  autoReplay: boolean;
  replay: Replay | null = null;
  /** Moments still to come when several are watched in a row */
  queue: MatchEvent[] = [];
  /** The goal being celebrated */
  goal: { event: MatchEvent; left: number } | null = null;
  /** Shown between periods until the user goes on */
  intermission: MatchEvent | null = null;
  over = false;
  receipts: Receipt[] = [];
  error = "";
  waiting = false;
  report: MatchReport | null = null;
  version = 0;
  #session: MatchSession;
  #busy = false;
  #closed = false;
  #listeners = new Set<() => void>();
  #told = 0;
  #handled = new Set<number>();

  static async open(engine: SimulationEngine, setup: MatchSetup, options: Options = {}) {
    const c = new MatchController(
      await engine.open(setup, options.log),
      setup,
      options,
      engine.info,
    );
    await c.#pump();
    return c;
  }
  constructor(session: MatchSession, setup: MatchSetup, options: Options, engine: EngineInfo) {
    this.engine = engine;
    this.#session = session;
    this.setup = setup;
    this.recorded = !!options.log;
    this.mode = options.mode ?? "Full match";
    this.speed = options.speed ?? 4;
    this.autoReplay = options.autoReplay ?? true;
  }
  subscribe = (f: () => void) => {
    this.#listeners.add(f);
    return () => void this.#listeners.delete(f);
  };
  snapshot = () => this.version;
  #tell() {
    this.version++;
    this.#told = performance.now();
    this.#listeners.forEach((f) => f());
  }
  /** The viewer has seen the whole game, even if they have since gone back in it. */
  get finished() {
    return this.tape.done && this.seen >= this.tape.end - 0.001;
  }
  get ahead() {
    return this.#session.time;
  }
  /** Commands to replay this game, oldest first, in the form the engine takes. */
  get log(): TimedCommand[] {
    return this.receipts
      .filter((r) => r.status === "accepted")
      .map(({ at, side, command }) => ({ at, side, command }))
      .reverse();
  }

  async #pump() {
    if (this.#busy || this.tape.done || this.#closed) return;
    this.#busy = true;
    try {
      const need = () =>
        this.mode === "Instant"
          ? Infinity
          : this.mode === "Full match"
            ? this.time + Math.max(3, this.speed * 0.5)
            : // Highlights look for the next moment worth showing.
              (this.tape.next(this.time, this.mode)?.to ?? Infinity) + 20;
      while (!this.tape.done && !this.#closed && this.#session.time < need()) {
        const step = this.mode === "Full match" ? need() : this.#session.time + 45;
        this.tape.add(await this.#session.advance(step));
        // Leave time to draw during long searches.
        if (this.mode !== "Full match") await new Promise((done) => setTimeout(done));
      }
      if (this.tape.done && !this.report && !this.#closed) this.report = this.#session.report();
      this.error = "";
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.playing = false;
    } finally {
      this.#busy = false;
      this.#tell();
    }
  }

  /** Called once per drawn frame with real seconds. */
  tick(dt: number) {
    if (this.#closed) return;
    if (this.replay) {
      const r = this.replay;
      this.time += dt * r.speed;
      if (this.time >= r.to) {
        const next = this.queue.shift();
        if (next) this.#show(next);
        else this.endReplay();
      }
      this.#paint();
      return;
    }
    if (this.goal) {
      this.goal.left -= dt;
      if (this.goal.left <= 0) {
        const { event } = this.goal;
        this.goal = null;
        // At high speed an automatic replay would take longer than the period.
        if (this.autoReplay && this.speed <= 16 && this.playing && this.mode !== "Instant")
          return this.watch(event, true);
      }
    }
    if (!this.playing || this.over || this.intermission) return void this.#paint();
    const pace = this.goal ? Math.min(this.speed, 2) : this.speed;
    let to = this.time + dt * pace;
    if (this.mode === "Instant") to = this.tape.done ? this.tape.end : this.time;
    else if (this.mode !== "Full match") {
      const w = this.tape.next(this.time, this.mode);
      if (w) to = Math.max(to, w.from);
      else to = this.tape.done ? this.tape.end : this.time;
    }
    const limit = this.tape.done ? this.tape.end : Math.max(this.time, this.tape.end - 0.2);
    this.waiting = to > limit && !this.tape.done;
    this.#go(Math.min(to, limit));
    void this.#pump();
    this.#paint();
  }
  #go(to: number) {
    const from = this.time;
    if (this.mode !== "Instant")
      for (
        let i = Tape.at(this.tape.events, from) + 1;
        i < this.tape.events.length && this.tape.events[i].t <= to;
        i++
      ) {
        const e = this.tape.events[i];
        if (this.#handled.has(e.id)) continue;
        this.#handled.add(e.id);
        if (e.type === "goal") {
          to = e.t;
          this.goal = { event: e, left: this.speed > 16 ? 1.2 : 3 };
          break;
        }
        if (
          e.type === "period-end" &&
          !this.#last(e) &&
          !["Key", "Goals only"].includes(this.mode)
        ) {
          to = e.t;
          this.intermission = e;
          this.playing = false;
          break;
        }
      }
    this.time = to;
    this.seen = Math.max(this.seen, to);
    // A sudden-death goal shares its timestamp with the final whistle.
    // Let its banner and optional replay finish before closing the game.
    if (this.tape.done && !this.goal && to >= this.tape.end - 0.001) {
      this.over = true;
      this.playing = false;
      this.goal = null;
    }
  }
  #last(e: MatchEvent) {
    return this.tape.events.some((x) => x.type === "final" && Math.abs(x.t - e.t) < 0.01);
  }
  #paint() {
    // Panels update eight times a second. The rink draws every frame on its own.
    if (performance.now() - this.#told > 125) this.#tell();
  }

  play(on = !this.playing) {
    if (this.replay) return this.endReplay();
    if (on && this.intermission) this.intermission = null;
    this.playing = on && !this.over;
    if (this.playing) void this.#pump();
    this.#tell();
  }
  setMode(mode: Mode) {
    this.mode = mode;
    if (mode === "Instant") {
      this.intermission = null;
      this.replay = null;
      this.playing = true;
    }
    void this.#pump();
    this.#tell();
  }
  setSpeed(speed: number) {
    this.speed = Math.min(speeds.at(-1)!, Math.max(speeds[0], speed));
    void this.#pump();
    this.#tell();
  }
  /** Goes to the next highlight, simulating up to it when needed. */
  async skip() {
    if (this.over || this.#closed) return;
    if (this.intermission || this.replay || this.goal) {
      if (this.replay) this.endReplay();
      this.intermission = this.goal = null;
    }
    const mode = this.mode === "Full match" || this.mode === "Instant" ? "Extended" : this.mode;
    const now = this.tape.next(this.time, mode);
    // Already in one: go to the one after it.
    const after = now && now.from <= this.time ? now.to : this.time;
    this.waiting = true;
    this.#tell();
    try {
      while (!this.#closed) {
        const w = this.tape.next(after, mode);
        if (w && (this.tape.done || this.tape.end > w.to + 1)) {
          this.#go(Math.max(this.time, w.from));
          break;
        }
        if (this.tape.done) {
          this.#go(this.tape.end);
          break;
        }
        if (this.#busy) await new Promise((r) => setTimeout(r, 10));
        else {
          this.#busy = true;
          try {
            this.tape.add(await this.#session.advance(this.#session.time + 45));
            if (this.tape.done) this.report ??= this.#session.report();
          } finally {
            this.#busy = false;
          }
        }
      }
      if (!this.over && !this.intermission) this.playing = true;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.waiting = false;
      this.#tell();
    }
  }
  /** Moves within what has been seen. */
  seek(t: number) {
    this.replay = null;
    this.queue = [];
    this.goal = this.intermission = null;
    this.time = Math.max(0, Math.min(this.seen, t));
    this.over = this.finished && this.time >= this.tape.end - 0.001;
    this.#tell();
  }
  watch(event: MatchEvent, auto = false) {
    this.queue = [];
    this.#show(event, auto);
  }
  /** Plays moments one after another. Ending the replay ends all of them. */
  watchAll([first, ...rest]: MatchEvent[]) {
    if (!first) return;
    this.queue = rest;
    this.#show(first);
  }
  #show(event: MatchEvent, auto = false) {
    const back = this.replay?.back ?? this.time;
    const resume = this.replay?.resume ?? (auto || this.playing);
    this.replay = {
      from: Math.max(opening(event), event.t - 10),
      to: Math.min(
        this.tape.done ? this.tape.end : Infinity,
        event.t + (event.type === "goal" ? 3 : 1.5),
      ),
      back,
      resume,
      event,
      speed: auto ? 1.5 : 1,
    };
    this.time = this.replay.from;
    this.goal = null;
    this.#tell();
  }
  endReplay() {
    if (!this.replay) return;
    const { back, resume } = this.replay;
    this.queue = [];
    this.replay = null;
    this.time = back;
    this.playing = resume && !this.over;
    this.#tell();
  }
  async send(side: Side, command: Command) {
    if (this.recorded) throw Error("This is a recording. Coaching changes cannot be made.");
    try {
      const r = await this.#session.send(side, command);
      this.receipts = [r, ...this.receipts];
      // A command can change the engine's state at once.
      this.tape.add(await this.#session.advance(this.#session.time));
      return r;
    } finally {
      this.#tell();
    }
  }
  /** The moment a coaching change showed on the ice, once the viewer has reached it. */
  effect(r: Receipt): MatchEvent | undefined {
    const type = { lines: "coaching", goalie: "goalie-change", timeout: "timeout" }[
      r.command.type as string
    ];
    if (!type || r.status !== "accepted") return;
    return this.events().find((e) => e.type === type && e.side === r.side && e.t >= r.at);
  }
  shot() {
    return sample(this.tape.frames, this.time);
  }
  state() {
    return this.tape.state(this.time);
  }
  events() {
    return this.tape.eventsTo(this.time);
  }
  marks() {
    return this.tape.events.filter((e) => e.t <= this.seen && inMode(e, "Goals only"));
  }
  close() {
    this.#closed = true;
    this.#session.close();
    this.#listeners.clear();
  }
}
