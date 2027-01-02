// Run once after --span (control), then again after --draw204.
import assert from "node:assert/strict";
import { stage } from "./stage.mjs";
import { route } from "./play.mjs";
const changed = route.info.version === "0.36.0-lab.draw204-9c1b65ecd851b8d9";
if (!changed) assert.equal(route.info.version, "0.36.0-lab.span8-533291db50f32d0c");
for (const [qualifies, wing, centre, swap, expected] of [
  [true, 95, 35, true, true],
  [true, 35, 95, true, false],
  [true, 75, 75, true, true],
  [true, 95, 35, false, false],
  [false, 95, 35, true, false],
]) {
  const m = stage();
  const chosen = m.teams.map((t) => {
    const [w, c] = t.ice;
    assert.equal(w.sheet.position, "LW");
    assert.equal(c.sheet.position, "C");
    w.sheet.alternate = qualifies ? "C" : undefined;
    if (!qualifies) w.sheet.familiarity = { slot: "C", tier: 2 };
    w.sheet.ratings.faceoffs = wing;
    c.sheet.ratings.faceoffs = centre;
    if (swap) {
      w.slot = 1;
      c.slot = 0;
    }
    w.assign(w.slot);
    c.assign(c.slot);
    const pick = changed && expected ? w : c;
    assert.equal(m.taker(t).id, pick.id);
    const spots = t.ice.map((p) => m.lineup(t, p, m.dead.spot));
    assert.equal(new Set(spots.map(String)).size, 5);
    assert.deepEqual(m.lineup(t, pick, m.dead.spot), [-2.4 * m.dir(t.i), 0]);
    return pick;
  });
  const previous = m.teams.flatMap((t) => t.ice.map((p) => [p, p.slot, p.stat.fow + p.stat.fol]));
  m.drop();
  for (const [p, slot, n] of previous) {
    assert.equal(p.stat.fow + p.stat.fol, n + Number(chosen.includes(p)));
    assert.equal(p.slot, slot);
  }
}
console.log(route.info.version, "5 paired drops, both clubs, distinct spots and taker credit");
// Actual whistle deployment, including shorthanded exclusion and OT shape.
for (const phase of [
  "even",
  "special",
  "three",
  "postseason",
  "boxed",
  "hurt",
  "ejected",
  "untrained",
])
  for (const side of [0, 1]) {
    const m = stage();
    const t = m.teams[side],
      opp = m.teams[1 - side];
    const [w, c, r] = t.ice;
    w.sheet.alternate = phase === "untrained" ? undefined : "C";
    w.sheet.familiarity = undefined;
    w.sheet.ratings.faceoffs = 95;
    c.sheet.ratings.faceoffs = 35;
    m.setup.rules.playoff = phase === "postseason";
    m.period = phase === "three" || phase === "postseason" ? 4 : 1;
    for (const team of m.teams) {
      const [wing, centre, right, leftD, rightD] = team.ice;
      if (phase === "special") {
        wing.sheet.alternate = "C";
        wing.sheet.ratings.faceoffs = 95;
        centre.sheet.ratings.faceoffs = 35;
      }
      team.line = 0;
      team.unit = 0;
      team.lines.forwards[0] = [centre.id, wing.id, right.id];
      team.lines.powerPlay[0] = [leftD.id, centre.id, wing.id, right.id, rightD.id];
      team.lines.penaltyKill[0] = [wing.id, centre.id, leftD.id, rightD.id];
      team.lines.threeOnThree = [[wing.id, centre.id, leftD.id]];
    }
    if (phase === "special") m.penalise(r, undefined, "Hooking", 2, false);
    if (phase === "boxed") m.penalise(w, undefined, "Hooking", 2, false);
    if (phase === "hurt" || phase === "ejected") w[phase] = true;
    for (const team of m.teams) m.deploy(team, true);
    const absent = ["boxed", "hurt", "ejected"].includes(phase);
    assert.equal(t.ice.includes(w), !absent, phase);
    assert.equal(
      t.ice.length,
      phase === "three" ? 3 : phase === "special" || phase === "boxed" ? 4 : 5,
      phase,
    );
    const taker = m.taker(t);
    if (!absent) assert.equal(taker.id, changed && phase !== "untrained" ? w.id : c.id, phase);
    if (phase === "special") {
      assert.equal(opp.ice.length, 5);
      assert.equal(m.taker(opp).slot, changed ? 1 : 0);
    }
    for (const team of m.teams) {
      assert.ok(m.ready(team, m.taker(team)));
      assert.equal(new Set(team.ice.map((p) => p.id)).size, team.ice.length);
    }
    const ratings = JSON.stringify([w.sheet.ratings, c.sheet.ratings]);
    const n = taker.stat.fow + taker.stat.fol;
    m.drop();
    assert.equal(taker.stat.fow + taker.stat.fol, n + 1);
    assert.equal(JSON.stringify([w.sheet.ratings, c.sheet.ratings]), ratings);
  }
console.log("16 whistle deployments on both sides");
