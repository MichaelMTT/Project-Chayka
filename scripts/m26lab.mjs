import assert from "node:assert/strict";
import { quickEngine } from "./quick.mjs";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["create", "season", "market", "scouting", "storage"].map(
      (n) => import("../src/renderer/sim/franchise/" + n + ".mts"),
    ),
  )),
);
for (const seed of [26, 27, 28]) {
  let l = x.createLeague({ ...x.defaultConfig(), seed });
  function opening() {
    const clubs = l.clubs
      .filter((c) => c.id !== l.user)
      .map((c) => ({ ...x.payroll(l, c.id), id: c.id }));
    console.log(
      seed,
      l.date,
      Math.min(...clubs.map((c) => c.used - l.config.floor)),
      Math.min(...clubs.map((c) => c.space)),
      Math.max(...clubs.map((c) => c.contracts)),
    );
    assert.deepEqual(
      clubs.filter((c) => c.space < 0 || c.used < l.config.floor || c.contracts > 50),
      [],
    );
  }
  opening();
  for (let i = 0; i < 60; i++) {
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, quickEngine, "phase")).league;
    if (l.phase === "Playoffs") {
      assert.equal(l.schedule.filter((g) => !g.series && g.result).length, 1344);
    }
    if (l.phase === "Draft" && l.draft) {
      assert.equal(l.draft.order.length, 32);
      assert.equal(l.series.length, 15);
    }
    if (l.phase === "Regular season" && l.season === 2027) break;
  }
  assert.equal(l.season, 2027, x.blocker(l)?.text);
  assert.equal(l.phase, "Regular season");
  assert.equal(l.history.length, 1);
  x.checkLeague(JSON.parse(JSON.stringify(l)));
  opening();
}
