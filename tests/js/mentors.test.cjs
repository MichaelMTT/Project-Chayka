const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "friends",
        "growth",
        "leaders",
        "market",
        "mentors",
        "morale",
        "plans",
        "storage",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const small = (x) => x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 218 });
const worth = (p, n) => {
  for (const skill of Object.keys(p.ratings)) p.ratings[skill] = n;
};
function room(x) {
  const l = small(x);
  const [p, mentor, other, young, defence] = x.roster(l, l.user).filter((p) => p.position !== "G");
  for (const [q, position, age, rating] of [
    [p, "LW", 20, 65],
    [mentor, "C", 33, 94],
    [other, "RW", 31, 92],
    [young, "LW", 21, 60],
    [defence, "LD", 31, 90],
  ]) {
    q.position = position;
    q.birth = `${l.season - age}-01-01`;
    q.nation = q.id;
    q.career = [];
    delete q.alternate;
    worth(q, rating);
  }
  mentor.ratings.shooting = 98;
  mentor.ratings.faceoffs = 99;
  p.potential = 90;
  x.clubOf(l, l.user).together = {};
  return { l, p, mentor, other, young, defence };
}
const terms = { where: "club", target: 18 };

test("choose an available main-club mentor of the same kind, strongest leadership first", async () => {
  const x = await load();
  const { l, p, mentor, other, young, defence } = room(x);
  const choose = (id) => x.savePlan(l, p.id, terms, undefined, { mentor: id });
  const options = x.mentorChoices(l, p);
  for (const q of [mentor, other]) assert.ok(options.some(({ player }) => player === q));
  for (let i = 1; i < options.length; i++)
    assert.ok(options[i - 1].leadership.score >= options[i].leadership.score);
  const rival = l.clubs.find((c) => c.id !== l.user);
  for (const id of [p.id, young.id, defence.id, x.roster(l, rival.id)[0].id, "missing"])
    assert.throws(() => choose(id), /available mentor/);
  young.status = "minors";
  young.birth = mentor.birth;
  assert.throws(() => choose(young.id), /available mentor/);
  young.birth = p.birth;
  young.status = "club";
  p.status = "minors";
  assert.throws(() => choose(mentor.id), /available mentor/);
  p.status = "club";
  const assigned = choose(mentor.id);
  assert.throws(
    () => x.savePlan(assigned, young.id, terms, undefined, { mentor: mentor.id }),
    /available mentor/,
  );
  assert.equal(
    x.savePlan(assigned, p.id, { where: "minors" }).players[p.id].plan.mentor,
    mentor.id,
  );
  assert.equal(
    x.savePlan(assigned, p.id, terms, undefined, { mentor: null }).players[p.id].plan.mentor,
    undefined,
  );
});

test("mentoring adds a normalized lean on top of focus with fixed ties and centre-only faceoffs", async () => {
  const x = await load();
  const { l, p, mentor } = room(x);
  assert.equal(x.mentorSkill(p, mentor), "shooting");
  assert.equal(x.mentorSkill({ ...p, position: "C" }, mentor), "faceoffs");
  assert.equal(x.mentorSkill({ ...p, position: "C" }, { ...mentor, position: "RW" }), "shooting");
  assert.equal(
    x.mentorSkill(p, { ...mentor, ratings: { ...mentor.ratings, skating: 98 } }),
    "skating",
  );
  p.focus = "Shooting";
  const kind = x.forwardKind(p);
  const a = x.shares(p, kind, 20);
  const b = x.shares(p, kind, 20, "shooting");
  const { weights } = await import("../../src/renderer/engine/curve.mts");
  const weighted = (shares) =>
    Object.entries(shares).reduce((sum, [k, v]) => sum + v * (weights.W[k] ?? 0), 0);
  assert.ok(Math.abs(weighted(a) - 1) < 1e-12);
  assert.ok(Math.abs(weighted(b) - 1) < 1e-12);
  assert.ok(Math.abs(b.shooting / b.skating / (a.shooting / a.skating) - 1.4) < 1e-12);

  const paired = x.savePlan(l, p.id, terms, undefined, { mentor: mentor.id });
  const plain = x.savePlan(structuredClone(l), p.id, terms);
  x.develop(plain, 8);
  x.develop(paired, 8);
  assert.equal(paired.rng, plain.rng);
  assert.ok(paired.players[p.id].ratings.shooting > plain.players[p.id].ratings.shooting);
  assert.ok(Math.abs(x.overall(paired.players[p.id]) - x.overall(plain.players[p.id])) <= 1);
});

test("develop without mentors preserves the entire career and RNG from main", async () => {
  const x = await load();
  const l = small(x);
  await require("./legacyAbilityInputs.cjs")(l);
  // Keep the schema 11 inputs for this development fixture. #231 replaced the
  // opening owner targets and their message, which are unrelated to mentors.
  l.office.goals.splice(
    1,
    2,
    { kind: "result", target: 7280000, worth: 9 },
    { kind: "crowd", target: 0.89, worth: 6 },
  );
  assert.equal(l.news[0].title, "The owner's goals for the season");
  l.news[0].body =
    "Make the playoffs. Make at least $7.28M. Fill 89% of the seats over the season. Review the agreement in the Front office before the first game.";
  // Neutral staff give main (dc1f8d2) and the pre-change branch the same coaching.
  l.staff = [];
  for (const months of [2, 3, 4]) x.develop(l, months);
  assert.equal(l.rng, 4038735949);
  // Compare the career with the original schema 11 fixture.
  assert.equal(
    createHash("sha256")
      .update(
        // Two pages were renamed since. Only these sentences of the news changed.
        // The AHL season has another shape and length since schema 15, so it is left out.
        JSON.stringify({ ...l, schema: 11, affiliate: undefined })
          .replaceAll("on the Coaching page, under Captains", "on the Roster page, under Leaders")
          .replaceAll(
            "Review the agreement in the Front office",
            "Review the agreement on the Owner page",
          ),
      )
      .digest("hex"),
    "418fb6efd57607681f081561771de6426eda07041c826145c8daad75b8ce3c54",
  );
});

test("a mentor rests on reassignment, survives a drop in leadership, and ends at tidy", async () => {
  const x = await load();
  const { l, p, mentor, young } = room(x);
  const paired = x.savePlan(l, p.id, terms, undefined, { mentor: mentor.id });
  const player = paired.players[p.id];
  const active = () => x.activeMentor(paired, player);
  for (const q of [player, mentor]) {
    q.status = "minors";
    assert.equal(active(), undefined);
    assert.match(x.mentorText(paired, player, player.plan), /rests until both/);
    assert.ok(
      !x.moraleReasons(paired, player).some((r) => r.label === `Learns from ${mentor.name}`),
    );
    x.tidyPlans(paired, true);
    assert.equal(player.plan.mentor, mentor.id);
    if (q === player)
      assert.throws(
        () => x.savePlan(paired, young.id, terms, undefined, { mentor: mentor.id }),
        /available mentor/,
      );
    q.status = "club";
    assert.equal(active(), mentor);
  }
  worth(mentor, 5);
  mentor.birth = `${l.season - 28}-01-01`;
  assert.equal(x.leadership(paired, mentor).word, "Modest");
  x.tidyPlans(paired);
  assert.equal(active(), mentor);
  mentor.status = "retired";
  assert.equal(active(), undefined);
  assert.doesNotThrow(() => x.checkLeague(paired));
  x.tidyPlans(paired);
  assert.equal(player.plan.mentor, undefined);
});

test("the bond puts the mentor first, lifts the young player's morale and uses the existing trade reaction", async () => {
  const x = await load();
  const { l, p, mentor, other } = room(x);
  const club = x.clubOf(l, l.user);
  club.together = {
    [[p.id, other.id].sort().join("+")]: 25,
  };
  p.nation = other.nation;
  const before = x.friendsOf(l, l.user);
  assert.equal(before.get(p.id)[0].id, other.id);
  const morale = x.moraleReasons(l, mentor);
  const paired = x.savePlan(l, p.id, terms, undefined, { mentor: mentor.id });
  const player = paired.players[p.id];
  const friends = x.friendsOf(paired, l.user);
  assert.equal(friends.get(p.id)[0].id, mentor.id);
  assert.ok(friends.get(p.id)[0].why.includes("mentor"));
  assert.deepEqual(friends.get(mentor.id), before.get(mentor.id));
  assert.deepEqual(x.moraleReasons(paired, mentor), morale);
  assert.deepEqual(
    x.moraleReasons(paired, player).filter((r) => r.label === `Learns from ${mentor.name}`),
    [{ label: `Learns from ${mentor.name}`, by: 4 }],
  );
  const rival = l.clubs.find((c) => c.id !== l.user);
  club.leaders = { captain: mentor.id, alternates: [] };
  x.swap(paired, { clubs: [l.user, rival.id], players: [[mentor.id], []], picks: [[], []] });
  assert.deepEqual(club.trades.at(-1).by[p.id], { why: "friend", id: mentor.id });
  const reaction = x
    .moraleReasons(paired, player)
    .filter((r) =>
      [`Misses ${mentor.name}`, "The captain is gone", "Thinks the club is selling"].includes(
        r.label,
      ),
    );
  assert.deepEqual(
    reaction.map((r) => r.label),
    [`Misses ${mentor.name}`],
  );
  assert.doesNotThrow(() => x.checkLeague(paired));
  x.tidyPlans(paired);
  assert.equal(player.plan.mentor, undefined);
});

test("goalies get the bond and morale with no skill lean", async () => {
  const x = await load();
  const l = small(x);
  const [p, mentor] = x.roster(l, l.user).filter((p) => p.position === "G");
  p.birth = `${l.season - 20}-01-01`;
  mentor.birth = `${l.season - 35}-01-01`;
  worth(mentor, 99);
  const terms = { where: "club", target: 0.5 };
  const paired = x.savePlan(structuredClone(l), p.id, terms, undefined, { mentor: mentor.id });
  const goalie = paired.players[p.id];
  assert.equal(x.mentorSkill(goalie, mentor), undefined);
  assert.equal(x.friendsOf(paired, l.user).get(p.id)[0].id, mentor.id);
  assert.ok(
    x
      .moraleReasons(paired, goalie)
      .some((r) => r.label === `Learns from ${mentor.name}` && r.by === 4),
  );
  x.develop(paired, 4);
  x.develop(l, 4);
  assert.deepEqual(goalie.ratings, l.players[p.id].ratings);
  assert.equal(paired.rng, l.rng);
});
