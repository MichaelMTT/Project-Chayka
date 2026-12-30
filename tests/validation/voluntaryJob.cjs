// Opt-in generated calendar check for the current balance. No user profile or external data.
const assert = require("node:assert/strict");
(async () => {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "careerMetrics",
        "core",
        "create",
        "scouting",
        "season",
        "employment",
        "jobTransfer",
        "managers",
        "careerIdentity",
        "look",
        "office",
        "storage",
      ].map((f) => import("../../src/renderer/sim/franchise/" + f + ".mts")),
    )),
  );
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const seed = 12;
  let l = x.newCareer(
    x.managedBy(
      x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed }),
      { id: crypto.randomUUID(), name: "Alex", age: 40, look: x.presets[0].look },
    ),
  );
  const target = x.addDays(x.seasonDates(l.season).camp, -1);
  for (let i = 0; i < 160 && l.date < target; i++) {
    l = (
      await x.advance(
        l,
        quickEngine,
        l.phase === "Free agency" ? (x.addDays(l.date, 7) > target ? "day" : "week") : "month",
      )
    ).league;
    if (l.draft) l = x.runDraft(l, true);
    else if (x.blocker(l)) {
      l = x.assistantRoster(l);
      x.fitCap(l, l.user, (p) => x.waive(l, p));
    }
  }

  const last = l.history[0];
  assert.equal(l.date, target);
  assert.equal(last.champion, l.user);
  const original = JSON.stringify(l),
    prior = x.careerSnapshot(l);
  const offer = l,
    owner = last.standings.at(-1).clubId;
  assert.equal(offer.employment?.offer?.clubId, owner);
  assert.equal(x.transferBlocker(offer, offer.employment.offer.id), null);
  assert.equal(l.news.filter((n) => n.title === "GM invitation").length, 1);
  const stayed = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(stayed.user, l.user);
  assert.throws(() => x.acceptInvitation(stayed, offer.employment.offer.id));
  const accepted = x.reviewInvitation(offer)(offer);
  assert.equal(JSON.stringify(l), original);
  const next = x.checkLeague(JSON.parse(JSON.stringify(accepted)));
  const board = x.careerSnapshot(next, prior);
  assert.ok(x.isCareerSnapshot(board));
  assert.equal(board.seasons.find((s) => s.season === l.season).clubId, l.user);
  assert.equal(board.seasons.find((s) => s.season === l.season).champion, true);
  assert.equal(board.seasons.find((s) => s.season === next.season).clubId, owner);
  assert.equal(next.user, owner);
  assert.equal(next.assistant.off, true);
  assert.deepEqual(next.history, l.history);
  assert.equal(next.scouting.secondOpinionScout, undefined);
  assert.equal(next.date, x.seasonDates(l.season).camp);
  const followed = await x.advance(next, quickEngine, "day");
  assert.equal(x.checkLeague(JSON.parse(JSON.stringify(followed.league))).user, owner);
  console.log(
    "Verified generated owner offer, handoff, credits and next day",
    l.date,
    l.user,
    next.date,
    next.user,
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
