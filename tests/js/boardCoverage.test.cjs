const test = require("node:test");
const assert = require("node:assert/strict");

test("#218 both board checkers leave distinct net-front and slot coverage", async () => {
  const { defendSpot } = await import("../../src/renderer/engine/shape.mts");
  const { defendSpot: before } =
    await import("../../src/renderer/sim/engine/frozen/live-0.25.0/shape.mts");
  const { defaultTactics, tacticChoices } =
    await import("../../src/renderer/sim/engine/contract.mts");
  const slots = [0, 1, 2, 3, 4];
  for (const side of [-1, 1])
    for (const coverage of tacticChoices.coverage)
      for (const plan of ["normal", "press", "protect"]) {
        const base = {
          px: -75,
          py: side * 25,
          side,
          zone: -1,
          count: 5,
          edge: 0,
          plan,
          tactics: { ...defaultTactics, coverage },
        };
        for (const chaser of slots)
          for (const second of slots) {
            if (chaser === second) continue;
            const read = { ...base, chaser, second };
            const remaining = slots.filter((s) => s !== chaser && s !== second);
            const spots = (fn) => remaining.map((s) => fn(s, read));
            const previous = spots(before),
              now = spots(defendSpot);
            const net = ([x, y]) => x === -83 && y === -2 * side;
            const slot = ([x]) => x === -71;
            assert.equal(now.filter(net).length, 1);
            assert.equal(now.filter(slot).length, 1);
            assert.equal(new Set(now.map(String)).size, 3);
            if (previous.some(net) && previous.some(slot)) assert.deepEqual(now, previous);
            for (const change of [
              { emptyNet: true },
              { edge: -1 },
              { edge: 1 },
              { count: 4 },
              { count: 3 },
              { second: undefined },
              { zone: 0, px: 0 },
              { zone: 1, px: 75 },
            ]) {
              const other = { ...read, ...change };
              for (const s of slots) assert.deepEqual(defendSpot(s, other), before(s, other));
            }
          }
      }
});
