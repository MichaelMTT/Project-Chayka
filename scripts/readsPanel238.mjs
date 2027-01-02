import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import assert from "node:assert/strict";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { route, prepare } from "../trials/sprint238/transport238.mts";
import { synthetic, takeReads } from "./sprintSkills238.mts";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { isDeepStrictEqual } from "node:util";
assert.match(route.info.version, /lab\.(reads|combined)/);
const joint = route.info.version.includes("combined");
const keys = [
  "skater.offensiveAwareness",
  "skater.defensiveAwareness",
  "skater.gapControl",
  "skater.passing",
  "skater.interception",
  "goalie.outlet",
  "goalie.endurance",
];
const jointKeys = [...keys.slice(0, 5), "skater.strength", "skater.netFront"];
if (isMainThread) {
  const totals = {};
  const result = await Promise.all(
    Array.from(
      { length: 4 },
      (_, k) =>
        new Promise((ok, fail) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: k,
            argv: process.argv.slice(2),
          });
          worker.on("message", ok);
          worker.on("error", fail);
          worker.on("exit", (c) => {
            if (c) fail(Error(String(c)));
          });
        }),
    ),
  );
  for (const r of result)
    for (const [k, v] of Object.entries(r)) {
      const t = (totals[k] ??= {});
      for (const [a, b] of Object.entries(v)) t[a] = (t[a] ?? 0) + b;
    }
  console.log(route.info.version);
  for (const [name, row] of Object.entries(totals))
    console.log(
      name,
      JSON.stringify(row, (k, v) => (typeof v === "number" ? +v.toFixed(4) : v)),
    );
} else {
  const stats = {};
  let row, key;
  const add = (name, n = 1) => (row[name] = (row[name] ?? 0) + n);
  const proto = LiveMatch.prototype;
  const hook = (name, handler) => {
    const original = proto[name];
    proto[name] = function (...args) {
      return handler.call(this, original, ...args);
    };
  };

  if (joint) {
    hook("lines", function (fn, before) {
      const t = this.teams[0].t,
        prev = t.entries;
      const f = this.flight;
      const ret = fn.call(this, before);
      if (key && t.entries > prev) {
        if (f?.kind === "pass") {
          add("passEntries");
          this.crossing = f;
        } else add("carryEntries");
      }
      return ret;
    });
    hook("hit", function (fn, q, p, ...rest) {
      const r = fn.call(this, q, p, ...rest);
      if (key && !p.i && this.phase === "play") {
        add("checks");
        this.awaitHit = this.tick;
      }
      return r;
    });
    hook("loose", function (fn, ...args) {
      if (this.awaitHit === this.tick) {
        add("hitLoss");
        delete this.awaitHit;
      }
      return fn.apply(this, args);
    });
    hook("insideShare", function (fn, p, q) {
      const share = fn.call(this, p, q);
      if (share) {
        add("shoves");
        add("displacementFactor", 1 - (p.i ? -share : share));
      }
      return share;
    });
  }
  for (const method of ["findSpace", "coverWeak"])
    hook(method, function (fn, p, spot, d, other, ...rest) {
      if (!key || p.i !== 0 || (!joint && key !== (method === "findSpace" ? keys[0] : keys[1])))
        return fn.call(this, p, spot, d, other, ...rest);
      const distance = () =>
        Math.min(
          ...(method === "findSpace" ? other.ice.filter((q) => q.down <= this.tick) : [other]).map(
            (q) => Math.hypot(spot[0] * d - q.x, spot[1] * d - q.y),
          ),
        );
      const before = distance();
      fn.call(this, p, spot, d, other, ...rest);
      const delta = distance() - before;
      if (joint && delta) {
        add(method + "N");
        add(method + "Sum", delta);
        return;
      }
      if (delta) {
        add("adjustments");
        add("ft", delta);
        if (method === "findSpace" ? delta > 0 : delta < 0) add("closerToObjective");
      }
    });
  hook("rushGap", function (fn, p, q, d) {
    const v = fn.call(this, p, q, d);
    if (((key && joint) || key === keys[2]) && p.i === 0 && v !== 4) {
      add("adjustments");
      add(joint ? "gapFt" : "ft", v);
    }
    return v;
  });
  hook("send", function (fn, p, q, t, press) {
    const { x, y } = this.puck;
    const dist = Math.hypot(q.x - x, q.y - y);
    const r = fn.call(this, p, q, t, press);
    if (!p.i && ((key && joint) || key === keys[3]) && this.flight?.kind === "pass") {
      const time = dist / Math.min(76, Math.max(48, 46 + dist * 0.35));
      add("passes");
      add(
        "ft",
        Math.hypot(
          this.flight.at.x - q.x - q.vx * time * 0.9,
          this.flight.at.y - q.y - q.vy * time * 0.9,
        ),
      );
    }
    return r;
  });
  hook("passed", function (fn, f, q, at) {
    if (joint && key && this.crossing === f) {
      if (q) add("entryCaught");
      delete this.crossing;
    }
    if (((key && joint) || key === keys[3]) && !f.from.i && !f.free) {
      add("resolved");
      if (q) add("completed");
    }
    return fn.call(this, f, q, at);
  });
  // Second random draw after an interception threshold and before another
  // candidate or catch is the stick-control draw, but timeouts can also run.
  // Use object identity: disruption calls passed at the CURRENT puck while
  // still before the deadline. Exclude the deadline tick from both counts.
  hook("flyPass", function (fn, f) {
    const valid = ((key && joint) || key === keys[4]) && f.from.i && !f.free && this.tick < f.until;
    const old = f.tried.size,
      r = fn.call(this, f);
    if (valid && f.tried.size > old) {
      add("attempts", f.tried.size - old);
      if (this.didCut === f) add("cuts");
    }
    return r;
  });
  hook("passed", function (fn, f, q, at) {
    if (!q && this.flight === f && this.tick < f.until) this.didCut = f;
    return fn.call(this, f, q, at);
  });
  hook("goalieHandles", function (fn, speed) {
    const previous = this.labDelta;
    if (key === keys[5])
      this.labDelta = (p, k) => {
        if (!p.i && k === "outlet") {
          this.rimTick = this.tick;
          this.intended = this.nearest(0, this.puck)[0];
          add("releases");
        }
        return previous(p, k);
      };
    try {
      const r = fn.call(this, speed);
      if (key === keys[5] && this.rimTick === this.tick) {
        const a = this.intended,
          b = this.puck;
        // Project free glide with stock drag until nearest approach. This
        // diagnostic assumes a constant receiver velocity without a competing stick.
        let x = b.x,
          y = b.y,
          vx = b.vx,
          vy = b.vy,
          min = Infinity;
        for (let j = 1; j <= 20; j++) {
          x += 0.1 * vx;
          y += 0.1 * vy;
          vx *= 0.955;
          vy *= 0.955;
          min = Math.min(min, Math.hypot(x - a.x - 0.1 * j * a.vx, y - a.y - 0.1 * j * a.vy));
        }
        add("projectedFt", min);
      }
      return r;
    } finally {
      this.labDelta = previous;
    }
  });
  hook("control", function (fn, p, ...args) {
    const r = fn.call(this, p, ...args);
    if (this.rimTick !== undefined) {
      if (this.tick - this.rimTick <= 20 && this.holder === p) {
        add(p.i ? "lost" : "kept");
        if (p === this.intended) add("intended");
      }
      delete this.rimTick;
    }
    return r;
  });
  hook("stop", function (fn, ...args) {
    delete this.rimTick;
    return fn.apply(this, args);
  });
  hook("push", function (fn, p, cap, grip, ...args) {
    const vx = p.vx,
      vy = p.vy;
    const use =
      key === keys[6] &&
      args.length === 2 &&
      cap === 13 &&
      p.goalie &&
      !p.i &&
      !this.flight &&
      this.holder &&
      this.phase === "play" &&
      grip !== 34;
    const shadow = use ? { ...p } : undefined;
    if (shadow) fn.call(this, shadow, cap, 34, ...args);
    const r = fn.call(this, p, cap, grip, ...args);
    if (use) {
      add("loaded");
      const dv = Math.hypot(p.vx - vx, p.vy - vy);
      const diff = Math.hypot(p.vx - shadow.vx, p.vy - shadow.vy);
      if (diff > 1e-9) {
        add("changedStep");
        add("speedDelta", dv - Math.hypot(shadow.vx - vx, shadow.vy - vy));
      }
      if (Math.abs(dv - grip / 10) < 1e-6) {
        add("binding");
        add("gripChange", grip - 34);
      }
    }
    return r;
  });
  for (let j = 0; j < 2; j++) {
    const seed = (joint ? 8584201 : 8460101) + workerData * 2 + j;
    const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
    for (const g of l.schedule.slice(0, 4)) {
      const s = setupFor(l, g),
        run = (o) => {
          const vector = synthetic(s, { seed, ...o, key: joint ? "skater.passing" : o.key });
          if (joint && o.arm === "single")
            for (const { skills } of vector.players) {
              const value = skills["skater.passing"];
              if (value?.kind === "fictional-prior")
                for (const id of jointKeys) skills[id] = { ...value };
            }
          return route.result(prepare(s, vector), []);
        };
      key = null;
      row = stats.base ??= {};
      const stock = await engine().result(s, []),
        n = await run({ arm: "neutral" });
      assert.deepEqual(await run({ arm: "unknown" }), n);
      assert.deepEqual({ ...n, engine: null }, { ...stock, engine: null });
      add("matched");
      for (key of joint
        ? ["joint"]
        : process.argv.includes("--keeper-only")
          ? keys.slice(5)
          : keys) {
        let low;
        for (const direction of [-1, 1]) {
          row = stats[key + direction] ??= {};
          takeReads();
          const r = await run({ arm: "single", key, direction });
          const reads = takeReads();
          assert.ok(
            Object.entries(reads).every(
              ([k, v]) => !v.changed || (joint ? jointKeys.includes(k) : k === key),
            ),
          );
          const count = joint
            ? Object.values(reads).reduce((sum, v) => sum + v.changed, 0)
            : (reads[key]?.changed ?? 0);
          if (joint) {
            add("entered", r.final.teams[0].entries);
            add("crossed", r.final.teams[0].entriesCarried);
            for (const t of r.final.teams)
              for (const name of ["shots", "entries", "hits", "pim"]) add(name, t[name]);
            add("goals", r.score[0] + r.score[1] - Number(r.finish === "SO"));
          }
          add("calls", count);
          add("eligibleGames", +(count > 0));
          if (joint && direction === 1) {
            const pim = (x) => x.final.teams.reduce((s, t) => s + t.pim, 0);
            add("squaredPimDiff", (pim(r) - pim(low)) ** 2);
          }
          if (direction === -1) low = r;
          else add("changed", +!isDeepStrictEqual(low, r));
        }
      }
    }
  }
  parentPort.postMessage(stats);
}
