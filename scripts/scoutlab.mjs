// node scripts/scoutlab.mjs
import { previewEngine } from "../src/renderer/sim/engine/preview.mts";
import { addDays } from "../src/renderer/sim/franchise/core.mts";
import { createLeague, defaultConfig, seasonDates } from "../src/renderer/sim/franchise/create.mts";
import { scoutNormal, watch } from "../src/renderer/sim/franchise/scoutViews.mts";
import {
  onClock,
  openDraft,
  prospects,
  report,
  runDraft,
} from "../src/renderer/sim/franchise/scouting.mts";
import { advance } from "../src/renderer/sim/franchise/season.mts";
import { checkLeague } from "../src/renderer/sim/franchise/storage.mts";

const make = (seed) =>
  createLeague({ ...defaultConfig(), seed, clubs: 8, playoffClubs: 4, games: 28 });
const mean = (rows) => rows.reduce((sum, n) => sum + n, 0) / rows.length;
const seeds = Array.from({ length: 16 }, (_, i) => i + 1);
const classes = seeds.map(make);
const sample = Array.from({ length: 20_000 }, (_, i) =>
  scoutNormal("lab", "scout", `p${i}`, "look", i % 4),
);
const centre = mean(sample);
console.log(
  `Hash normals: mean ${centre.toFixed(4)}, deviation ${Math.sqrt(mean(sample.map((n) => (n - centre) ** 2))).toFixed(4)}`,
);

console.log("Potential ranges across 16 draft classes, three single-scout samples per rating.");
console.log(
  "Miss is distance outside the range, zero for a hit. At 0% the club has no scout opinion.",
);
console.log("Rating  Scouted    Inside  Width  Mean miss  Miss by 15+  Centre MAE");
const ranges = (rating) => {
  const labels = ["0%", "30%", "60%", "100%", "2nd look"];
  const results = labels.map(() => []);
  for (const original of classes) {
    for (let i = 0; i < 3; i++) {
      const scout = `scout-${i}`;
      const l = { ...original, scouting: { ...original.scouting, knowledge: {} } };
      const pool = prospects(l);
      for (const [stage, coverage] of [0, 30, 60, 100, 100].entries()) {
        if (stage === 4) l.date = addDays(l.date, 45);
        for (const p of pool) {
          if (coverage) {
            watch(l, p, scout, rating, coverage);
            l.scouting.knowledge[p.id] = coverage;
          }
          const [low, high] = report(l, p).ceiling;
          const miss = Math.max(0, low - p.potential, p.potential - high);
          const estimate = (low + high) / 2;
          results[stage].push({ miss, width: high - low, error: Math.abs(p.potential - estimate) });
        }
      }
    }
  }
  const percent = (v) => (v * 100).toFixed(1).padStart(6) + "%";
  for (const [i, label] of labels.entries()) {
    const rows = results[i];
    console.log(
      `${rating}      ${label.padEnd(8)} ${percent(mean(rows.map((r) => Number(r.miss === 0))))}` +
        ` ${mean(rows.map((r) => r.width))
          .toFixed(1)
          .padStart(6)}` +
        ` ${mean(rows.map((r) => r.miss))
          .toFixed(2)
          .padStart(10)}` +
        ` ${percent(mean(rows.map((r) => Number(r.miss >= 15)))).padStart(12)}` +
        ` ${mean(rows.map((r) => r.error))
          .toFixed(2)
          .padStart(11)}`,
    );
  }
};
for (const rating of [40, 65, 90]) ranges(rating);

console.log("\nCPU drafted potential across 16 eight-club drafts (displayed rating scale).");
for (const legacy of [true, false]) {
  const first = [],
    later = [];
  for (const original of classes) {
    const l = structuredClone(original);
    const pool = prospects(l);
    // Both versions give the assistant the same shortlist while CPU clubs use their own boards.
    l.scouting.list = pool.map((p) => p.id);
    if (legacy) l.scouting.knowledge[pool[0].id] = 1;
    l.date = seasonDates(l.season).draft;
    openDraft(l);
    const draft = runDraft(l, true);
    for (const pick of draft.draft.made)
      if (pick.clubId !== l.user)
        (pick.overall <= l.clubs.length ? first : later).push(
          draft.players[pick.playerId].potential,
        );
  }
  console.log(
    `${legacy ? "Old" : "New"}: first round ${mean(first).toFixed(2)} (n=${first.length}), later rounds ${mean(later).toFixed(2)} (n=${later.length})`,
  );
}

const bytes = (l) => Buffer.byteLength(JSON.stringify(checkLeague(l).scouting));
let l = make(26);
const year = l.season;
let endOfDraft = 0;
for (let step = 0; l.season === year && step < 80; step++) {
  l = (await advance(l, previewEngine, l.phase === "Free agency" ? "phase" : "month")).league;
  if (onClock(l)) {
    l = runDraft(l, true);
    endOfDraft = bytes(l);
  }
}
if (l.season === year || !endOfDraft) throw Error("The lab career did not finish its season.");
console.log(
  `Scouting in one save (seed 26): ${endOfDraft} bytes after the draft, ${bytes(l)} bytes at the next camp.`,
);
