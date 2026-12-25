const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../src/renderer/sim/franchise/backups.mts");

test("a copy is due once a month and at every new phase", async () => {
  const { backupDue } = await load();
  const l = { date: "2026-11-03", phase: "Regular season" };
  assert.ok(backupDue(undefined, l));
  assert.ok(!backupDue({ date: "2026-11-01", phase: "Regular season" }, l));
  assert.ok(backupDue({ date: "2026-10-31", phase: "Regular season" }, l));
  assert.ok(backupDue({ date: "2026-11-01", phase: "Preseason" }, l));
});
test("the newest copies and one from each earlier season stay, in any order", async () => {
  const { expired, makeBackup } = await load();
  let list = [];
  // Ten seasons of twelve monthly copies, trimmed after each like the game does.
  for (let i = 0; i < 120; i++) {
    const season = 2026 + Math.floor(i / 12);
    list.push(
      makeBackup({ id: "bl-a-2026", date: "2026-01-01", season, phase: "x" }, "calendar", i),
    );
    const drop = new Set(expired([...list].reverse()));
    list = list.filter((b) => !drop.has(b.key));
  }
  assert.ok(list.length <= 10);
  assert.deepEqual(
    list.slice(-6).map((b) => b.made),
    [114, 115, 116, 117, 118, 119],
  );
  assert.deepEqual([...new Set(list.map((b) => b.season))], [2031, 2032, 2033, 2034, 2035]);
});
