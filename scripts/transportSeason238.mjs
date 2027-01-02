import "./transportPin238.mjs";
// Predeclared synthetic calendar holdout. Eight clubs x 28 plus affiliates and playoffs.
// Require every paired report identical except engine metadata. Never skip a blocked day.
// Same policy for both arms: use assistantRoster only at a documented stop.
import assert from "node:assert/strict";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { advance, assistantRoster, blocker } from "../src/renderer/sim/franchise/season.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { archive } from "../src/renderer/sim/franchise/replay.mts";
import { route, prepare, seal, reader } from "./transport238.mts";

import { createHash } from "node:crypto";
import { pack, restore } from "./transportCodec238.mjs";
const codec = process.argv.includes("--codec");
const retained = codec || process.argv.includes("--retained");
const full = retained || process.argv.includes("--full");
for (const seed of full ? [retained ? 2387222 : 2387221] : [2387101, 2387102]) {
  const start = createLeague({
    ...defaultConfig(),
    seed,
    ...(full ? {} : { clubs: 8, games: 28, playoffClubs: 4 }),
  });
  const expected = [];
  const keys = new Set();
  let baselineBytes;
  for (const arm of codec ? [route] : [liveEngine, route]) {
    let l = structuredClone(start),
      n = 0,
      stops = 0;
    const begin = performance.now();
    const pending = new Map(),
      kept = new Set();
    let packed = 0,
      bytes = 0,
      replayed = 0;
    const runner = {
      ...arm,
      async result(s, t) {
        const input =
          arm === route
            ? prepare(s, {
                version: 2,
                players: s.teams.flatMap((team) =>
                  team.players.map((p) => ({
                    player: p.id,
                    skills: {
                      [p.position === "G" ? "goalie.positioning" : "skater.shotVolume"]:
                        retained && p.position !== "G"
                          ? {
                              kind: "fictional-prior",
                              low: 35,
                              value: 45 + (createHash("sha256").update(p.id).digest()[0] % 30),
                              high: 85,
                            }
                          : {
                              kind: "unknown",
                            },
                    },
                  })),
                ),
              })
            : s;
        const r = await arm.result(input, t);
        if (retained) pending.set(s, input);
        const key = createHash("sha256")
          .update(JSON.stringify({ ...r, engine: null }))
          .digest("hex");
        if (codec) {
          /* Size-only repeat. Prior paired run established neutral reports. */
        } else if (arm === liveEngine) expected.push(key);
        else assert.equal(key, expected[n], s.matchId);
        n++;
        if (full && n % 500 === 0) console.log(seed, arm.info.version, n, l.date);
        return r;
      },
    };
    for (let week = 0; week < 90 && l.phase !== "Draft"; week++) {
      if (blocker(l)) {
        l = assistantRoster(l);
        stops++;
      }
      const files = [];
      const x = await advance(
        l,
        runner,
        "week",
        undefined,
        undefined,
        retained
          ? (league, g, s, r) => {
              const input = pending.get(s);
              assert.ok(input);
              const args = [league, g, input, [], r];
              files.push(arm === route ? seal(...args) : archive(...args));
            }
          : undefined,
      );
      pending.clear();
      for (const item of files) {
        const file = await item;
        assert.ok(!kept.has(file.key));
        kept.add(file.key);
        if (arm === liveEngine) keys.add(file.key);
        else if (!codec) assert.ok(keys.has(file.key));
        const json = JSON.stringify(file);
        bytes += Buffer.byteLength(json);
        if (codec) {
          const text = JSON.stringify(await pack(file));
          packed += Buffer.byteLength(text);
          assert.equal(JSON.stringify(await restore(JSON.parse(text))), json);
        }
        if (kept.size === 1 || kept.size % 40 === 0) {
          assert.equal((await reader(JSON.parse(json))).info.version, arm.info.version);
          replayed++;
        }
      }
      if (l.date === x.league.date && l.phase === x.league.phase)
        throw Error([l.date, l.phase, x.note]);
      l = x.league;
    }
    if (retained) {
      bytes += Buffer.byteLength(JSON.stringify(l));
      if (codec) {
        console.log({
          packed: packed + Buffer.byteLength(JSON.stringify(l)),
          raw: bytes,
          kept: kept.size,
        });
        assert.equal(kept.size, 188);
        assert.equal(n, 2666);
      } else if (arm === liveEngine) baselineBytes = bytes;
      else assert.equal(kept.size, keys.size);
      if (!codec) console.log({ bytes, ratio: bytes / baselineBytes, kept: kept.size, replayed });
    }
    console.log({
      seed,
      version: arm.info.version,
      date: l.date,
      phase: l.phase,
      n,
      stops,
      scheduleResults: l.schedule.filter((g) => g.result).length,
      seconds: (performance.now() - begin) / 1000,
      jsonChars: JSON.stringify(l).length,
    });
    assert.equal(l.phase, "Draft");
    if (!codec) assert.equal(n, expected.length);
    if (full) assert.ok(n >= 1344);
  }
}
