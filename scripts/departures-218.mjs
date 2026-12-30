import { LiveMatch as Current } from "../src/renderer/engine/live.mts";
import { LiveMatch as Prior } from "../src/renderer/sim/engine/frozen/live-0.21.0/live.mts";
const LiveMatch = process.argv.includes("--prior") ? Prior : Current;
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { leaving } from "../src/renderer/sim/match/pose.mts";
import assert from "node:assert/strict";

const league = createLeague({ ...defaultConfig(), seed: 100 });
const stats = {},
  counts = {
    dead: 0,
    play: 0,
    peak: 0,
    under: 0,
    over: 0,
    returns: 0,
    wrong: 0,
    held: 0,
    activeMarked: 0,
  };
for (const seed of [7001, 7002, 7003])
  for (const entry of ["Carry in", "Dump and chase"]) {
    const s = setupFor(league, league.schedule[0]);
    s.seed = seed;
    for (const t of s.teams) t.adapts = false;
    const m = new LiveMatch(s, true);
    m.setTactics(0, { ...s.teams[0].tactics, entry });
    const all = new Map(m.teams.flatMap((t) => t.roster.map((p) => [p.id, p])));
    const tags = new Map();
    const set = m.leaving.set.bind(m.leaving),
      remove = m.leaving.delete.bind(m.leaving);
    let action = "";
    let lastFrame;
    for (const name of ["deploy", "exchange", "pull", "swapGoalie", "join"]) {
      const orig = m[name].bind(m);
      m[name] = (...args) => {
        const prev = action;
        action = name;
        if (name === "join" && !args[3]) counts.returns++;
        const result = orig(...args);
        action = prev;
        return result;
      };
    }
    m.leaving.set = (p, end) => {
      const box = !p.ejected && m.teams[p.i].box.has(p.id);
      const kind = box
        ? "box"
        : action === "pull" || action === "swapGoalie"
          ? p.goalie
            ? "goalie"
            : "extra"
          : action === "exchange"
            ? "routine"
            : m.phase === "dead"
              ? "whistle"
              : m.teams.some((t) => t.pulled)
                ? "emptyNetUnit"
                : m.teams.some((t) => t.ice.some((q) => q.hurt)) || p.hurt
                  ? "injury"
                  : "other";
      const row = (stats[kind] ??= {
        starts: 0,
        dead: 0,
        play: 0,
        extra: 0,
        mismatch: 0,
        farExit: 0,
        farLast: 0,
        ended: 0,
        maxTicks: 0,
      });
      row.starts++;
      tags.set(p, { row, start: m.tick, box });
      return set(p, end);
    };
    m.leaving.delete = (p) => {
      if (m.leaving.has(p) && !p.on && action === "") {
        const { row, start, box } = tags.get(p);
        row.ended++;
        row.maxTicks = Math.max(row.maxTicks, m.tick - start);
        const x = box
          ? p.i
            ? 6
            : -6
          : p.goalie
            ? p.i
              ? 18
              : -18
            : (p.i ? 1 : -1) * [27, 17.5, 8, 22, 12.5, 17.5][p.slot];
        const y = box ? 42.5 : -42.5;
        if (Math.hypot(p.x - x, p.y - y) > 5) row.farExit++;
        const i = lastFrame?.onIce.indexOf(p.id) ?? -1;
        if (
          i >= 0 &&
          Math.hypot(lastFrame.motion[4 * i] - x, lastFrame.motion[4 * i + 1] - y) > 5
        ) {
          row.farLast++;
          row.example ??= [
            seed,
            entry,
            p.id,
            m.tick,
            start,
            lastFrame.motion[4 * i],
            lastFrame.motion[4 * i + 1],
            x,
            y,
          ];
        }
      }
      return remove(p);
    };
    const snap = m.snap.bind(m);
    m.snap = () => {
      snap();
      if (m.done || m.phase === "shootout") return;
      const frame = m.frames.at(-1);
      lastFrame = frame;
      const gone = leaving(
        frame,
        (id) => all.get(id).i,
        (id) => all.get(id).goalie,
      );
      const ids = new Set(m.teams.flatMap((t) => t.ice.concat(t.pulled ? [] : [t.goalie])));
      if (m.holder && !ids.has(m.holder)) counts.held++;
      assert.equal(new Set(frame.onIce).size, frame.onIce.length);
      for (const p of ids) {
        assert.ok(frame.onIce.includes(p.id));
        if (gone.has(p.id)) counts.activeMarked++;
      }
      for (const t of m.teams) {
        const actual = t.ice.length + Number(!t.pulled);
        if (actual < t.count + 1) counts.under++;
        if (actual > t.count + 1 || actual > 6) counts.over++;
        const n = frame.onIce.filter((id) => all.get(id).i === t.i).length;
        counts.peak = Math.max(counts.peak, n);
        if (n > 6) counts[m.phase]++;
        for (const p of m.leaving.keys())
          if (p.i === t.i && !ids.has(p)) {
            const { row } = tags.get(p);
            row[m.phase]++;
            if (n > 6 && m.phase === "play") row.extra++;
            if (!gone.has(p.id)) {
              row.mismatch++;
              counts.wrong++;
            }
          }
      }
      m.frames.length = 0;
    };
    m.run(70000, () => {});
    assert.ok(m.done);
  }
assert.equal(counts.over + counts.under + counts.held + counts.activeMarked, 0);
if (LiveMatch === Current)
  for (const row of [stats.whistle, stats.box])
    assert.equal(row.farLast + row.play + row.farExit, 0);
console.log(JSON.stringify({ counts, stats }));
