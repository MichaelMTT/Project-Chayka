// Exact gates on the shootout alone. Build first: node scripts/shootout238/build.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { LiveMatch } from "../../trials/shootout238-3.5/live.mts";
import { load, setups, shootout } from "./lab.mjs";

const cases = [...setups(9510001, 9510004)];
test("ends exactly when the trailing club can no longer catch up, for both orders", () => {
  for (const first of [0, 1])
    for (let bits = 0; bits < 2 ** 12; bits++) {
      const m = Object.create(LiveMatch.prototype);
      m.so = { goals: [0, 0], taken: [0, 0] };
      m.teams = [0, 1].map(() => ({ score: 2, t: { score: 2 } }));
      m.end = () => {};
      // Brute force: can any way of finishing the three rounds change or level the result?
      const open = (g, t) => {
        const left = t.map((n) => Math.max(0, 3 - n));
        const ends = new Set();
        for (let a = 0; a <= left[0]; a++)
          for (let b = 0; b <= left[1]; b++) ends.add(Math.sign(g[0] + a - g[1] - b));
        return ends.size > 1 || ends.has(0);
      };
      for (let n = 0; n < 12; n++) {
        const i = n % 2 ? 1 - first : first;
        m.so.taken[i]++;
        m.so.goals[i] += (bits >> n) & 1;
        const { goals: g, taken: t } = m.so;
        // In sudden death the second club always has its reply.
        const over = n < 6 ? !open(g, t) : t[0] === t[1] && g[0] !== g[1];
        assert.equal(m.settled(), over, `${first} ${bits} ${n}`);
        if (!over) continue;
        const win = g[0] > g[1] ? 0 : 1;
        assert.deepEqual([m.teams[win].score, m.teams[1 - win].score], [3, 2]);
        break;
      }
    }
});
test("away first: goals on attempts 1 and 3 do not decide it, a miss on 4 does", () => {
  const m = Object.create(LiveMatch.prototype);
  m.teams = [0, 1].map(() => ({ score: 0, t: { score: 0 } }));
  m.end = () => {};
  m.so = { goals: [0, 2], taken: [1, 2] };
  assert.equal(m.settled(), false);
  m.so = { goals: [0, 2], taken: [2, 2] };
  assert.equal(m.settled(), true);
});
test("clubs alternate from the chosen side, and nobody repeats before the shorter list is used up", () => {
  for (const c of cases.slice(0, 4))
    for (const first of ["home", "away"])
      for (const short of [0, 5, 14]) {
        const input = load(c.setup, c.seed);
        input.rules.shootoutFirst = first;
        const barred = input.teams[0].players.filter((p) => p.position !== "G").slice(0, short);
        // Everyone misses for 44 attempts, to see whole rotations. Only the order is under test.
        let n = 0;
        const { fly238 } = LiveMatch.prototype;
        const real = new LiveMatch(structuredClone(input), false);
        Object.assign(real, { period: 4, clock: 0, tick: 36000, started: true });
        for (const p of real.teams[0].roster) {
          if (barred.some((q) => q.id === p.id)) p[short === 5 ? "hurt" : "ejected"] = true;
          // A player in the box for a minor still shoots.
          else if (!p.goalie && !real.teams[0].box.list.length)
            real.teams[0].box.add({ player: p.id, infraction: "Hooking", minutes: 2, short: true });
        }
        const minor = real.teams[0].box.list[0].player;
        real.openPeriod();
        real.fly238 = function (a, ...rest) {
          if (a.outcome === "pending") a.outcome = "missed";
          fly238.call(this, a, ...rest);
        };
        while (n < 44) {
          real.step();
          n = real.events.filter((e) => e.type === "shootout").length;
        }
        const tries = real.events.filter((e) => e.type === "shootout");
        tries.forEach((e, k) =>
          assert.equal(e.side, k % 2 ? (first === "home" ? "away" : "home") : first),
        );
        const pool = Math.min(...real.so.order.map((x) => x.length));
        assert.equal(pool, 18 - short);
        for (const side of ["home", "away"]) {
          const ids = tries.filter((e) => e.side === side).map((e) => e.player);
          ids.forEach((id, k) => assert.equal(ids.indexOf(id), k % pool));
          assert.ok(!ids.some((id) => barred.some((p) => p.id === id)));
          if (side === "home" && pool < 22)
            assert.ok(
              real.so.order[0].some((p) => p.id === minor),
              "a minor excluded a shooter",
            );
        }
      }
});
test("a shot that misses the net stays a miss whatever the keeper does", () => {
  let misses = 0;
  const first = (c, tweak) => {
    const r = shootout(LiveMatch, load(c.setup, c.seed), { tweak, attempts: 1 });
    return r.tries[0];
  };
  for (const c of setups(9510001, 9510012)) {
    const plain = first(c);
    // Same shooter and random numbers. The keeper is dropped out of reach or widened only after release.
    const gone = first(
      c,
      (m) =>
        (m.plane = ((f) => (a, g, known) => ({
          ...f.call(m, a, g, known),
          ...(known !== false && { saved: false }),
        }))(m.plane)),
    );
    const wall = first(
      c,
      (m) =>
        (m.plane = ((f) => (a, g, known) => ({
          ...f.call(m, a, g, known),
          ...(known !== false && { saved: true }),
        }))(m.plane)),
    );
    if (plain.outcome === "missed") {
      misses++;
      assert.deepEqual(gone, plain);
      assert.deepEqual(wall, plain);
      assert.match(plain.text, /hits the (post|crossbar)|shoots (wide|high)/);
    } else {
      assert.equal(gone.outcome, "goal");
      assert.equal(wall.outcome, "saved");
      assert.match(wall.text, /stops/);
    }
  }
  assert.ok(misses > 5);
});
test("the target exists before the result, and the keeper stays home until the puck is touched", () => {
  for (const c of cases) {
    const order = [];
    const { release238 } = LiveMatch.prototype;
    shootout(LiveMatch, load(c.setup, c.seed), {
      tweak(m) {
        m.release238 = function (p, g, d) {
          release238.call(this, p, g, d);
          order.push(this.so.shot.outcome);
          assert.ok(Number.isFinite(this.so.shot.to.y) && this.so.shot.rise >= 0.1);
        };
        const step = m.step;
        m.step = function () {
          step.call(this);
          const g = this.teams[1 - this.so.by.i].goalie;
          if (this.so.step === 0) assert.ok(Math.abs(Math.abs(g.x) - 86) < 1e-9 && g.y === 0);
        };
      },
    });
    assert.ok(order.every((x) => x === "pending" || x === "missed"));
  }
});
