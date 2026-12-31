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
  finalHold?: number;
};
type Order = {
  side: Side;
  commands: Command[];
  done: (r: Receipt[]) => void;
  fail: (e: unknown) => void;
};
type AdvanceTarget = "period" | "end";
/** When a coaching change showed on the ice, or that a newer one took its place first */
export type Effect = { t: number; period: number; clock: number } | "replaced";
const pause = (ms = 0) => new Promise((done) => setTimeout(done, ms));
type Options = {
  log?: TimedCommand[];
  mode?: Mode;
  speed?: number;
  autoReplay?: boolean;
  whistles?: boolean;
};
/**
 * Runs one match for the screen: keeps the engine a little ahead of the viewer, moves the viewing
 * time and passes coaching commands on. It holds no hockey logic.
 */
export class MatchController {
  readonly tape = new Tape();
  readonly setup: MatchSetup;
  readonly engine: EngineInfo;
  readonly #engine: SimulationEngine;
  time = 0;
  /** Furthest moment seen. The interface never shows results past it. */
  seen = 0;
  mode: Mode;
  speed: number;
  playing = false;
  /** A finished game played again. It takes no commands. */
  readonly recorded: boolean;
  autoReplay: boolean;
  /** Pause at every whistle, so changes can be made without hurry */
  whistles = false;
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
  #orders: Order[] = [];
  #sending = false;
  #skipping = false;
  #advance: { target: AdvanceTarget; cancelled: boolean } | null = null;
  #reached = new Map<Receipt, { from: number; found?: Effect }>();

  static async open(engine: SimulationEngine, setup: MatchSetup, options: Options = {}) {
    const c = new MatchController(await engine.open(setup, options.log), setup, options, engine);
    await c.#pump();
    return c;
  }
  constructor(
    session: MatchSession,
    setup: MatchSetup,
    options: Options,
    engine: SimulationEngine,
  ) {
    this.#engine = engine;
    this.engine = engine.info;
    this.#session = session;
    this.setup = setup;
    this.recorded = !!options.log;
    this.mode = options.mode ?? "Full match";
    this.speed = options.speed ?? 4;
    this.autoReplay = options.autoReplay ?? true;
    this.whistles = !this.recorded && (options.whistles ?? false);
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
  get advanceTarget() {
    return this.#advance?.target;
  }
  /** Commands to replay this game, oldest first, in the form the engine takes. */
  get log(): TimedCommand[] {
    return this.receipts
      .filter((r) => r.status === "accepted")
      .map(({ at, side, command }) => ({ at, side, command }))
      .reverse();
  }

  async #pump() {
    if (this.#busy || this.tape.done || this.#closed || this.#skipping || this.#advance) return;
    this.#busy = true;
    try {
      const need = () =>
        this.mode === "Instant"
          ? Infinity
          : this.mode === "Full match"
            ? this.time + Math.max(3, this.speed * 0.5)
            : // Highlights look for the next moment worth showing.
              (this.tape.next(this.time, this.mode)?.to ?? Infinity) + 20;
      while (
        !this.tape.done &&
        !this.#closed &&
        !this.intermission &&
        !this.#advance &&
        !this.#skipping &&
        !this.#orders.length &&
        this.#session.time < need()
      ) {
        const step = this.mode === "Full match" ? need() : this.#session.time + 45;
        this.tape.add(await this.#session.advance(step));
        // Leave time to draw during long searches.
        if (this.mode !== "Full match") await pause();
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
    if (this.#closed || this.#advance || this.#skipping) return;
    if (this.replay) {
      const r = this.replay;
      if (r.finalHold !== undefined) {
        r.finalHold -= dt;
        if (r.finalHold > 0) return;
      } else {
        this.time += dt * r.speed;
        // A sudden-death winner can share the final frame. Show it on both
        // the rink and the slower score panel before returning or moving on.
        if (this.time >= r.to && this.tape.done && r.to === this.tape.end) {
          this.time = r.to;
          r.finalHold = 0.5;
          this.#tell();
          return;
        }
      }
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
      // A goal keeps the screen until its banner is gone, then its replay comes, then the next one.
      if (this.goal && w && w.from > to) to = this.time;
      else if (w) to = Math.max(to, w.from);
      else if (this.goal) to = this.tape.done ? Math.min(to, this.tape.end) : this.time;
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
        if (this.whistles && (e.type === "stoppage" || e.type === "timeout")) {
          to = e.t;
          this.playing = false;
          break;
        }
      }
    this.#land(to);
  }
  #land(to: number) {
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
    if (this.#advance) return this.cancelAdvance();
    if (this.replay) return this.endReplay();
    if (on && this.intermission) this.intermission = null;
    this.playing = on && !this.over;
    if (this.playing) void this.#pump();
    this.#tell();
  }
  setMode(mode: Mode) {
    this.mode = mode;
    if (mode === "Instant" && !this.#advance) {
      this.intermission = null;
      this.replay = null;
      this.playing = true;
    }
    void this.#pump();
    this.#tell();
  }
  setWhistles(on: boolean) {
    this.whistles = on;
    this.#tell();
  }
  setSpeed(speed: number) {
    // Automated playback can still run faster than the viewer menu.
    this.speed = Math.min(120, Math.max(speeds[0], speed));
    void this.#pump();
    this.#tell();
  }
  /** Goes to the next highlight, simulating up to it when needed. */
  async skip() {
    if (this.over || this.#closed || this.#advance || this.#skipping) return;
    if (this.intermission || this.replay || this.goal) {
      if (this.replay) this.endReplay();
      this.intermission = this.goal = null;
    }
    this.#skipping = true;
    this.playing = false;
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
        if (this.#busy || this.#orders.length) await pause(10);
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
      if (!this.over && !this.intermission && !this.whistles) this.playing = true;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.#skipping = false;
      this.waiting = false;
      this.#tell();
    }
  }
  /** Advance the live game, or jump through an archived game using the same recorded boundaries. */
  async advanceTo(target: AdvanceTarget) {
    if (this.over || this.#closed || this.#advance || this.#skipping || this.replay) return;
    const request = { target, cancelled: false };
    this.#advance = request;
    // A live coaching decision can only take effect at the furthest moment already seen.
    const from = this.recorded || this.finished ? this.time : this.seen;
    const resume = this.playing;
    this.playing = false;
    this.waiting = true;
    this.#tell();
    try {
      while (!this.#closed && !request.cancelled) {
        // Apply existing orders at their visible timestamp before trusting any buffered future.
        if (this.#busy || this.#sending) {
          await pause(1);
          continue;
        }
        const boundary =
          target === "period"
            ? this.tape.events.find((event) => event.t > from && event.type === "period-end")
            : undefined;
        if (boundary && !this.#last(boundary)) {
          this.goal = null;
          this.intermission = boundary;
          this.#land(boundary.t);
          break;
        }
        if (this.tape.done) {
          this.goal = null;
          this.intermission = null;
          this.#land(this.tape.end);
          break;
        }
        this.#busy = true;
        try {
          const now = this.#session.time;
          const frame = this.tape.frames.at(-1);
          const shootout = this.tape.states.at(-1)?.strength === "Shootout";
          // The game clock cannot run faster than engine time. Use its remaining time to
          // approach the horn without opening the next period in a fresh live session.
          const step =
            target === "end" || !frame || shootout
              ? 45
              : Math.min(45, Math.max(0.1, frame.clock - (now - frame.t)));
          this.tape.add(await this.#session.advance(Math.round((now + step) * 1e6) / 1e6));
          if (this.tape.done) this.report ??= this.#session.report();
        } finally {
          this.#busy = false;
        }
        await pause();
      }
    } catch (e) {
      if (!this.#closed) this.error = e instanceof Error ? e.message : String(e);
    } finally {
      if (request.cancelled) this.playing = resume;
      this.#advance = null;
      this.waiting = false;
      this.#tell();
    }
  }
  cancelAdvance() {
    if (this.#advance) this.#advance.cancelled = true;
  }
  /** Moves within what has been seen. */
  seek(t: number) {
    if (this.#advance) return;
    this.replay = null;
    this.queue = [];
    this.goal = this.intermission = null;
    this.time = Math.max(0, Math.min(this.seen, t));
    this.over = this.finished && this.time >= this.tape.end - 0.001;
    this.#tell();
  }
  watch(event: MatchEvent, auto = false) {
    if (this.#advance) return;
    this.queue = [];
    this.#show(event, auto);
  }
  /** Plays moments one after another. Ending the replay ends all of them. */
  watchAll([first, ...rest]: MatchEvent[]) {
    if (!first || this.#advance) return;
    this.queue = rest;
    this.#show(first);
  }
  #show(event: MatchEvent, auto = false) {
    const back = this.replay?.back ?? this.time;
    const resume = this.replay?.resume ?? (auto || this.playing);
    this.replay = {
      from: Math.max(opening(event), event.t - 10),
      // Never past what has been seen: a change made now must not alter it.
      to: Math.min(Math.max(this.seen, event.t), event.t + (event.type === "goal" ? 3 : 1.5)),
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
    return (await this.sendAll(side, [command]))[0];
  }
  /**
   * Sends changes that belong together. They take effect at the furthest moment the user has seen, in
   * every mode and at every speed, and all at the same moment.
   */
  sendAll(side: Side, commands: Command[]) {
    if (this.recorded)
      return Promise.reject(Error("This is a recording. Coaching changes cannot be made."));
    return new Promise<Receipt[]>((done, fail) => {
      this.#orders.push({ side, commands, done, fail });
      void this.#deliver();
    });
  }
  async #deliver() {
    if (this.#sending) return;
    this.#sending = true;
    let mine = false;
    try {
      // The engine finishes the stretch it is on.
      while (this.#busy) await pause(1);
      this.#busy = mine = true;
      while (this.#orders.length) {
        if (this.#closed) throw Error("The game is closed.");
        await this.#rewind();
        // Whatever came in meanwhile belongs to the same moment.
        const orders = this.#orders.splice(0);
        for (const o of orders) {
          try {
            const out: Receipt[] = [];
            for (const c of o.commands) out.push(await this.#session.send(o.side, c));
            this.receipts = [...[...out].reverse(), ...this.receipts];
            // A command can change the engine's state at once.
            this.tape.add(await this.#session.advance(this.#session.time));
            o.done(out);
          } catch (e) {
            o.fail(e);
          }
        }
      }
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.playing = false;
      for (const o of this.#orders.splice(0)) o.fail(e);
    } finally {
      this.#sending = false;
      if (mine) this.#busy = false;
      this.#tell();
      if (!this.error) void this.#pump();
    }
  }
  /**
   * Takes the engine back to the furthest moment seen. What it played after that is thrown away, and
   * the same game is played up to there again from its setup and its accepted commands.
   */
  async #rewind() {
    const { tape } = this;
    // The rink already moves towards the next sample, so that one counts as seen.
    const next = tape.frames[Tape.at(tape.frames, this.seen - 1e-6) + 1];
    const now = next?.t ?? this.seen;
    if (this.#session.time <= now + 1e-6) return;
    tape.cut(now);
    this.report = null;
    this.over = false;
    this.queue = this.queue.filter((e) => e.t <= now);
    this.waiting = true;
    this.#tell();
    const { log } = this;
    const again = await this.#engine.open(
      this.setup,
      log.filter((c) => c.at < now - 1e-6),
    );
    let drawn = performance.now(),
      done = false;
    for (let t = 0; t < now && !done;) {
      t = Math.min(now, t + 60);
      ({ done } = await again.advance(t));
      if (this.#closed) {
        again.close();
        throw Error("The game is closed.");
      }
      // The screen keeps drawing meanwhile.
      if (performance.now() - drawn > 10) {
        await pause();
        drawn = performance.now();
      }
    }
    // Earlier changes from this same moment come before the new one.
    for (const c of log) if (c.at >= now - 1e-6) await again.send(c.side, c.command);
    await again.advance(again.time);
    this.#session.close();
    this.#session = again;
    this.waiting = false;
    tape.done = done;
    if (done) this.report = again.report();
  }
  /** Where a change made now takes effect */
  get front() {
    const s = sample(this.tape.frames, this.seen);
    return { period: s?.frame.period ?? 1, clock: s?.clock ?? 0 };
  }
  /** The user went back, so a change takes effect later than what is on screen. */
  get behind() {
    return !this.replay && !this.finished && this.time < this.seen - 0.05;
  }
  /** The moment a coaching change showed on the ice, once the viewer has reached it. */
  effect(r: Receipt): Effect | undefined {
    if (r.status !== "accepted") return;
    if (r.applies === "immediately") return { t: r.at, period: r.period, clock: r.clock };
    const memo = this.#reached.get(r) ?? { from: r.at };
    this.#reached.set(r, memo);
    memo.found ??= this.#find(r, memo);
    return memo.found;
  }
  #find(r: Receipt, memo: { from: number }): Effect | undefined {
    const type = {
      "next-unit": "coaching",
      lines: "coaching",
      goalie: "goalie-change",
      timeout: "timeout",
    }[r.command.type as string];
    const newer = this.receipts
      .slice(0, this.receipts.indexOf(r))
      .filter(
        (x) => x.status === "accepted" && x.side === r.side && x.command.type === r.command.type,
      )
      .at(-1);
    let at: { t: number; period: number; clock: number } | undefined;
    if (type)
      at = this.tape.events.find(
        (e) =>
          e.type === type &&
          e.side === r.side &&
          e.t >= r.at &&
          e.t <= this.seen &&
          (r.command.type === "next-unit"
            ? e.t > r.at &&
              !!e.deployed &&
              e.deployed.unit === r.command.request?.unit &&
              e.deployed.index === r.command.request.index
            : !e.deployed),
      );
    else {
      // Matching has no event of its own. It decides from the bench's next change on. A skater who
      // appears on the other side comes from the penalty box.
      const own = new Set(
        this.setup.teams[r.side === "home" ? 0 : 1].players
          .filter((p) => p.position !== "G")
          .map((p) => p.id),
      );
      const { frames } = this.tape;
      let i = Math.max(1, Tape.at(frames, memo.from) + 1);
      for (; i < frames.length && frames[i].t <= this.seen; i++)
        if (
          frames[i].onIce.some(
            (id, k) =>
              own.has(id) && frames[i].motion[k * 4 + 1] < 0 && !frames[i - 1].onIce.includes(id),
          )
        ) {
          at = frames[i];
          break;
        }
      memo.from = this.seen;
    }
    if (newer && (!at || newer.at <= at.t)) return "replaced";
    return at && { t: at.t, period: at.period, clock: at.clock };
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
