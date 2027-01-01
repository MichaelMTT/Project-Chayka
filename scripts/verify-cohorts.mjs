// Offline calendar lab only. Uses the game's real draft/market operations with
// synthetic match results, never a production save or a live-engine claim.
import assert from "node:assert/strict";
import { quickEngine } from "./quick.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { openCohorts } from "../src/renderer/sim/franchise/cohorts.mts";
import { advance, blocker, assistantRoster } from "../src/renderer/sim/franchise/season.mts";
import { prospects, onClock, runDraft } from "../src/renderer/sim/franchise/scouting.mts";
import { checkLeague } from "../src/renderer/sim/franchise/storage.mts";
import { prospectBoard } from "../src/renderer/sim/franchise/prospectBoard.mts";
const reload = (l) => openCohorts(checkLeague(JSON.parse(JSON.stringify(l))));
for (const upgraded of [false, true]) {
  const raw = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: upgraded ? 42 : 26,
  });
  let l = upgraded ? reload(raw) : openCohorts(raw);
  const drafted = new Set();
  for (let year = 2027; year <= 2030; year++) {
    const original = prospects(l).map((p) => p.id);
    const future = prospectBoard(l, year + 1).filter((r) => r.eligibility === "eligible");
    let picks = 0,
      passed = [],
      july = false;
    for (let i = 0; l.season === year - 1 && i < 230; i++) {
      if (l.draft && onClock(l)) {
        l = runDraft(l, true);
        picks = l.draft.made.length;
        for (const t of l.draft.made) {
          assert.ok(original.includes(t.playerId));
          assert.ok(!drafted.has(t.playerId));
          drafted.add(t.playerId);
        }
        passed = prospects(l).map((p) => p.id);
      } else if (blocker(l)) l = assistantRoster(l);
      const step = await advance(l, quickEngine, "phase");
      l = step.league;
      if (!july && l.phase === "Free agency") {
        july = true;
        l = reload(l);
        assert.equal(prospects(l).length, 0);
      }
    }
    assert.equal(l.season, year, l.date);
    assert.ok(july);
    assert.equal(picks, l.clubs.length * l.config.draftRounds);
    l = reload(l);
    const now = new Set(prospects(l).map((p) => p.id));
    assert.ok(future.length && future.every((x) => now.has(x.id)));
    assert.ok([...now].every((id) => !drafted.has(id)));
    const returns = passed.filter((id) => now.has(id)).length;
    console.log({
      upgraded,
      year,
      eligible: original.length,
      picks,
      returns,
      graduating: future.length,
      next: now.size,
    });
  }
}
