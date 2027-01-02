// Build first: node scripts/sprintBuild238.mjs --posture
// Then: node --test scripts/close238/posture.test.mjs
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { prepare, route } from "../../trials/sprint238/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { count, spread } from "./jump.mjs";
import { games } from "./play.mjs";
import { cases, shot, stage } from "./stage.mjs";

const m = stage(),
  all = [...cases()];
// Draw204 changes draw selection only. Test the entire pinned span8 save grid without regenerating it.
import { drawVersion } from "../registerDraw238.mts";
// keeper1 must give a usual keeper the same grid.
const draw = route.info.version === drawVersion || route.info.version.includes("keeper1-");
const file = new URL(
  `../../tests/fixtures/close238/${draw || route.info.version.includes("span8-") ? "span8" : "posture"}.json`,
  import.meta.url,
);
const saves = (o = {}) => all.map((c) => +shot(m, { ...c, cover: +c.screened, ...o }).saved);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// These fail on reach.4.
test("Codex's case: 14.69 and 14.71 ft are the same shot", () => {
  for (const end of [0, 1])
    for (const screened of [false, true])
      assert.ok(
        Math.abs(count(m, 14.69, { end, screened }) - count(m, 14.71, { end, screened })) <= 1,
      );
});
for (const end of [0, 1])
  for (const cover of [0, 0.5, 1])
    test(`no step over 1% from 6 to 60 ft, net ${end}, screen ${cover}`, () => {
      const worst = spread(m, { end, cover, screened: cover > 0.5 });
      assert.ok(worst.share <= 0.01, JSON.stringify(worst));
    });
// Beyond about 30 ft a screen changes nothing: known, see the report.
test("from 16 to 25 ft more of a screen costs saves, a little at a time", () => {
  for (const out of [16, 18, 20, 22, 25]) {
    const n = Array.from({ length: 21 }, (_, i) => count(m, out, { cover: i / 20 }));
    assert.ok(n[0] > n[20] + 10);
    n.slice(1).forEach((v, i) =>
      assert.ok(v <= n[i] + 2 && n[i] - v <= 8, out + ": " + n.join(" ")),
    );
  }
});
test("a misread shortens the limbs and never the body", () => {
  const still = saves({ misread: 99 }),
    sure = saves(),
    half = saves({ misread: 0.5 });
  still.forEach((v, i) => assert.ok(v <= half[i] && half[i] <= sure[i]));
  assert.ok(sum(still) < sum(half) && sum(half) < sum(sure));
});
test("nothing passes through the head", () => {
  for (const out of [10, 20, 30, 50]) assert.ok(shot(m, { out, target: 0, height: 3.8 }).saved);
});
test("a save that leaves a rebound costs movement, and the recovery grade shortens it", () => {
  const s = stage(),
    t = s.teams[0],
    g = t.goalie;
  const moved = (at, recovery = 50) => {
    s.labDelta = (p, k) => (p === g && k === "recovery" ? (recovery - 50) / 25 : 0);
    s.fallen = at === undefined ? undefined : { keeper: g, at: s.tick - at };
    s.labSaveRebound = undefined;
    Object.assign(g, { x: -86 * s.dir(0), y: 0, vx: 0, vy: 0 });
    s.go(g, g.x, 2.5, 1);
    s.skate();
    return g.vy;
  };
  assert.ok(moved(0) < moved(20) && moved(20) < moved(45) && moved(45) < moved());
  assert.equal(moved(60), moved());
  assert.ok(moved(20, 35) < moved(20) && moved(20) < moved(20, 65));
});

// What has to stay true.
test("no rule by shot type, and the broad rating counts from keeper1 on only", () => {
  const base = saves();
  for (const type of ["One-timer", "Slap shot", "Snap shot", "Tip"])
    assert.deepEqual(saves({ type }), base);
  const [low, high] = [35, 95].map((old) => saves({ old }));
  if (route.info.version.includes("keeper1-")) {
    low.forEach((v, i) => assert.ok(v <= base[i] && base[i] <= high[i]));
    assert.ok(sum(low) < sum(base) && sum(base) < sum(high));
  } else for (const v of [low, high]) assert.deepEqual(v, base);
});
test("both nets play the same", () => assert.deepEqual(saves({ end: 1 }), saves()));
test("higher grades never lose a save, gain some, and stay in their own area", () => {
  const key = all.map((c) => shot(m, c).key),
    gains = {};
  for (const k of ["glove", "blocker", "lowCoverage", "tracking"]) {
    const [low, mid, high] = [35, 50, 65].map((v) => saves({ grades: { [k]: v }, misread: 0.5 }));
    low.forEach((v, i) => {
      assert.ok(v <= mid[i] && mid[i] <= high[i], k);
      if (k !== "tracking" && key[i] !== k) assert.equal(v, high[i]);
    });
    gains[k] = sum(high) - sum(low);
    assert.ok(gains[k] > 0, k);
  }
  console.log("saves gained from 35 to 65 in", all.length, "shots", gains);
});
test("grades at 50 play like none, and a watched match is the simulated match", async () => {
  const seed = 9110002,
    { setup } = games(seed, 1).next().value;
  const [neutral, none] = ["neutral", "unknown"].map((arm) =>
    prepare(setup, synthetic(setup, { seed, arm })),
  );
  const session = await route.open(neutral, []);
  await session.advance(17.3);
  await session.advance(Infinity);
  const watched = session.report();
  session.close();
  const simulated = await route.result(neutral, []);
  assert.deepEqual(simulated, {
    ...watched,
    events: watched.events.filter((e) => e.type !== "pass"),
  });
  assert.deepEqual(simulated, await route.result(none, []));
});
test("controlled shots are the recorded ones", () => {
  const now = { version: route.info.version, saved: saves().join("") };
  if (
    now.version === "0.36.0-lab.cue7-071586654c142ff3" ||
    now.version === "0.36.0-lab.cue6-3caf5c5c0802b265" ||
    now.version === "0.36.0-lab.joint5-ba1cdc12d142a624"
  )
    return assert.equal(now.saved, JSON.parse(readFileSync(file, "utf8")).saved);
  if (draw) {
    const original = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(original.version, "0.36.0-lab.span8-533291db50f32d0c");
    return assert.equal(now.saved, original.saved);
  }
  if (process.env.WRITE) writeFileSync(file, JSON.stringify(now, null, 1) + "\n");
  assert.deepEqual(now, JSON.parse(readFileSync(file, "utf8")));
});
// As in reachSweep238, which places him 2.34 ft away. With part of a block he covers that at once.
test("a moving keeper still gets to a puck he missed a tick earlier, and nothing scores from behind", () => {
  const late = stage();
  late.labDelta = () => 0;
  for (const t of late.teams) {
    const d = late.dir(t.i),
      g = late.teams[1 - t.i].goalie,
      p = t.ice[0];
    const a = {
      kind: "shot",
      type: "Wrist shot",
      by: p,
      keeper: g,
      outcome: "pending",
      start: 500,
      end: 502,
      seconds: 16 / 98,
      from: { x: 73 * d, y: 0 },
      to: { x: 89 * d, y: 0 },
      rise: 0.8,
      xg: 0.07,
      previous: { x: 81 * d, y: 2 * d },
    };
    // The fixture starts mid-flight. Set the clear release cue before measuring reach
    // so the first flyShot step cannot change the observation time under the probe.
    if (late.observe238)
      a.sight = {
        cover: 0,
        distance: Math.hypot(a.from.x - a.previous.x, a.previous.y),
        cue: { at: 0, ...a.from, vx: 80 * d, vy: 0, cover: 0 },
      };
    late.tick = 501;
    Object.assign(g, a.previous);
    a.previous.y = (late.plane(a, g).reach + 0.005) * d;
    Object.assign(g, a.previous);
    late.flight = a;
    late.flyShot(a);
    assert.equal(a.outcome, "pending");
    g.y -= d;
    late.tick = 502;
    late.flyShot(a);
    assert.equal(a.outcome, "saved");
    for (const x of [89, 90]) {
      Object.assign(late.puck, { x: d * x, y: 6 });
      Object.assign(p, { x: d * x, y: 6 });
      late.fire(p, t, "Wrist shot", 0, { distance: 6, angle: 90 }, false);
      assert.ok(["blocked", "missed"].includes(late.flight.outcome));
    }
  }
});
