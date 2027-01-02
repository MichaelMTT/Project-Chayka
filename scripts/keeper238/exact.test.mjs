// Gates A1 to A5 and B5. Build first: node scripts/keeper238/build.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as draw from "../../candidates/draw204/transport238.mts";
import { LiveMatch as Draw } from "../../candidates/draw204/live.mts";
import { played } from "../../src/renderer/engine/curve.mts";
import { artFrom, localTeams, looksFor } from "../../src/renderer/sim/franchise/art.mts";
import { createLeague, defaultConfig } from "../../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../../src/renderer/sim/franchise/lines.mts";
import { digest } from "../../src/renderer/sim/engine/digest.mts";
import { engine, engineFor } from "../../src/renderer/sim/engine/registry.mts";
import { careerRoute } from "../../trials/keeper238-0.4/career.mjs";
import { LiveMatch } from "../../trials/keeper238-0.4/live.mts";
import { prepare, route } from "../../trials/keeper238-0.4/transport238.mts";
import { cases } from "../close238/stage.mjs";
import { synthetic } from "../sprintSkills238.mts";
import { build, chosen } from "./build.mjs";
import { games, packet } from "./shots.mjs";

const usual = played({ goaltending: 88 }, "G").goaltending;
const keepers = (setup, rating) => {
  const s = structuredClone(setup);
  for (const t of s.teams)
    for (const p of t.players) if (p.position === "G") p.ratings.goaltending = rating;
  return s;
};
test("A1, A2: a keeper of 88 plays draw204 exactly, and neutral grades are no grades", async () => {
  for (const { seed, setup } of games(9631001, 9631003)) {
    const s = keepers(setup, 88);
    for (const arm of ["unknown", "cohort"]) {
      const v = synthetic(s, { seed, arm });
      assert.equal(
        digest(await route.result(prepare(s, v), [])),
        digest(await draw.route.result(draw.prepare(s, v), [])),
      );
    }
    const graded = async (arm) =>
      digest(await route.result(prepare(setup, synthetic(setup, { seed, arm })), []));
    assert.equal(await graded("neutral"), await graded("unknown"));
  }
});
test("A3, A4: no released or earlier file changed, and the shootout is the same text", () => {
  const git = (...a) => execFileSync("git", a, { encoding: "utf8" });
  const frozen = "src/renderer/engine src/renderer/sim/engine/frozen candidates/draw204".split(" ");
  assert.equal(git("diff", "--stat", "d23113bc", "--", ...frozen), "");
  const wrapper = "src/renderer/sim/engine/liveEngine.mts";
  assert.equal(git("diff", "--stat", "d23113bc", "--", wrapper), "");
  assert.equal(engine().info.version, "0.35.0");
  const part = (s) => s.slice(s.indexOf("  // Shootout\n"), s.indexOf("  // Output\n"));
  const before = part(readFileSync("candidates/draw204/live.mts", "utf8"));
  assert.ok(before.length > 1000);
  assert.equal(part(build(chosen).files["live.mts"]), before);
  assert.equal(build(chosen).version, route.info.version);
});

// Made here: nobody in these rows is a real player.
function supplied(rating) {
  const clubs = ["city,nickname,short,division,field,trim"];
  const players = [
    "game_id,first_name,last_name,birth_date,portrait_id,league,team,position,jersey",
  ];
  const skills =
    "Agility,Speed,Passing,Acceleration,Faceoffs,Slap shot accuracy,Wrist shot accuracy,Slap shot power,Wrist shot power,Offensive awareness,Deking,Puck control,Hand eye,Defensive awareness,Stick checking,Shot blocking,Balance,Body checking,Strength".split(
      ",",
    );
  const ratings = ["game_id,birth_date,portrait_id,overall,hand," + skills];
  const spots = ["G", "G", "LD", "LD", "LD", "LD", "RD", "RD", "RD", "RD"];
  for (let i = 0; i < 8; i++) {
    clubs.push(["City", i, "X" + i, i >> 1, "#111111", "#dddddd"].join());
    for (let j = 1; j <= 23; j++) {
      const id = i * 100 + j,
        pos = spots[j - 1] ?? ["C", "LW", "RW"][j % 3];
      players.push(
        [id, "Test", "Number" + id, "2000-01-01", id, "NHL", "City " + i, pos, j].join(),
      );
      const overall = pos === "G" ? rating : 78 + (id % 9);
      ratings.push([id, "2000-01-01", id, overall, "Left", ...skills.map(() => 80)].join());
    }
  }
  const art = artFrom({
    clubs: clubs.join("\n"),
    players: players.join("\n"),
    ratings: ratings.join("\n"),
  });
  const teams = localTeams(art, looksFor(art, 8));
  const config = { ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 9632001 };
  return createLeague(config, undefined, teams);
}
test("A5: real-player rows through the linked route keep the rating, and count it once", async () => {
  const seen = {};
  for (const rating of [55, 95]) {
    const l = supplied(rating);
    const raw = setupFor(l, l.schedule[0]);
    const dressed = raw.teams.flatMap((t) => t.players).filter((p) => p.position === "G");
    for (const p of dressed) {
      assert.equal(l.players[p.id].real, true);
      assert.ok(Math.abs(p.ratings.goaltending - rating) <= 2);
    }
    l.previewEngine = { id: route.info.id, version: route.info.version };
    let sent;
    const { job } = await import("../../trials/keeper238-0.4/transport238.mts");
    const { runner } = careerRoute(
      () => l,
      l.previewEngine,
      (data) => ((sent = structuredClone(data)), job(data)),
    );
    const report = await runner.result(raw, []);
    const grades = sent.setup.lab.vector.players.filter((v) =>
      dressed.some((p) => p.id === v.player),
    );
    assert.ok(grades.length >= 2);
    for (const { skills } of grades) {
      assert.equal(skills["goalie.glove"].kind, "legacy-prior");
      assert.ok(Object.values(skills).every((g) => ["legacy-prior", "unknown"].includes(g.kind)));
    }
    // The prior says where the number came from. Taking it away changes nothing.
    const bare = structuredClone(sent.setup);
    for (const v of bare.lab.vector.players)
      if (dressed.some((p) => p.id === v.player))
        for (const k of Object.keys(v.skills)) v.skills[k] = { kind: "unknown" };
    assert.equal(digest(await route.result(bare, [])), digest(report));
    // draw204 is given the same packet
    const old = structuredClone(sent.setup);
    old.lab.version = draw.route.info.version;
    seen[rating] = { now: digest(report), before: await draw.route.result(old, []) };
  }
  assert.notEqual(seen[55].now, seen[95].now);
});
test("B5: rating and grade add up in the reach, once, and never help the shooter choose", () => {
  const { seed, setup } = games(9630001, 9630001).next().value;
  const m = new LiveMatch(packet(setup, seed), false),
    old = new Draw(packet(setup, seed), false);
  const shot = (e, c, rating, grade, known = true) => {
    const g = e.teams[1].goalie,
      d = e.dir(0);
    e.labDelta = (p, k) =>
      p === g && ["glove", "blocker", "lowCoverage"].includes(k) ? (grade - 50) / 25 : 0;
    g.effective.goaltending = rating;
    Object.assign(e, { phase: "play", tick: 500 });
    Object.assign(g, { x: 86.5 * d, y: ((c.side * 2.5) / c.out + c.off) * d });
    const far = Math.hypot(c.out, c.target - c.side);
    return e.plane(
      {
        by: e.teams[0].ice[0],
        from: { x: (89 - c.out) * d, y: c.side * d },
        to: { x: 89 * d, y: c.target * d },
        cover: +c.screened,
        seconds: far / 98,
        start: 0,
        end: Math.max(1, Math.round(far / 9.8)),
        rise: c.height,
        read: 0,
      },
      g,
      known,
    );
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " " + b);
  let parts = 0;
  for (const c of cases()) {
    const zero = shot(old, c, 70, 50).reach;
    // Hit square on the body or through a closed gap there is no reach to add to.
    if (zero === 1 || zero === 0) continue;
    parts++;
    for (const q of [55, 75, 94.6]) {
      const by = ((chosen * (q - usual)) / 25) * 0.3;
      const a = shot(m, c, q, 50).reach,
        b = shot(m, c, q, 70).reach;
      if (a && b) {
        near(a - zero, by);
        near(b - a, 0.8 * 0.3);
      }
    }
    assert.deepEqual(shot(m, c, 55, 50, false), shot(m, c, 95, 50, false));
    assert.deepEqual(shot(old, c, 55, 50), shot(old, c, 95, 50));
  }
  assert.ok(parts > 1000);
});
test("the game cannot pick the trial", () => assert.equal(engineFor(route.info), undefined));
