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
  // Seed 218's opening benches at ecb7e36, before position-first selection.
  // Restore only the changed assignments and the pre-short-unit shape BEFORE
  // development. The original digest still covers every saved slot afterwards.
  const original = {
    nor: {
      forwards: [
        ["p5", "p1", "p9"],
        ["p6", "p3", "p10"],
        ["p11", "p2", "p4"],
        ["p7", "p21", "p8"],
      ],
      extra: ["p5", "p1", "p6", "p16", "p9", "p3"],
    },
    har: {
      forwards: [
        ["p40", "p36", "p44"],
        ["p41", "p37", "p45"],
        ["p42", "p39", "p46"],
        ["p57", "p56", "p43"],
      ],
      defence: [
        ["p51", "p48"],
        ["p52", "p49"],
        ["p50", "p53"],
      ],
      powerPlay: [
        ["p48", "p40", "p36", "p41", "p37"],
        ["p51", "p45", "p44", "p42", "p43"],
      ],
      extra: ["p40", "p36", "p41", "p48", "p44", "p37"],
    },
    ced: {
      defence: [
        ["p86", "p87"],
        ["p83", "p84"],
        ["p85", "p88"],
      ],
      extra: ["p75", "p71", "p73", "p86", "p80", "p76"],
    },
    ash: {
      forwards: [
        ["p110", "p106", "p114"],
        ["p115", "p107", "p111"],
        ["p112", "p108", "p117"],
        ["p109", "p126", "p116"],
      ],
      extra: ["p114", "p106", "p110", "p118", "p107", "p115"],
    },
    lak: {
      forwards: [
        ["p145", "p141", "p149"],
        ["p150", "p142", "p146"],
        ["p147", "p143", "p151"],
        ["p148", "p161", "p144"],
      ],
      defence: [
        ["p156", "p153"],
        ["p154", "p157"],
        ["p158", "p155"],
      ],
      powerPlay: [
        ["p154", "p149", "p145", "p150", "p141"],
        ["p156", "p146", "p142", "p144", "p147"],
      ],
    },
    rid: {
      forwards: [
        ["p184", "p176", "p180"],
        ["p181", "p177", "p185"],
        ["p182", "p178", "p186"],
        ["p183", "p179", "p187"],
      ],
      defence: [
        ["p188", "p189"],
        ["p191", "p192"],
        ["p198", "p193"],
      ],
      extra: ["p184", "p176", "p180", "p188", "p181", "p177"],
    },
    pts: {
      forwards: [
        ["p219", "p211", "p215"],
        ["p220", "p212", "p221"],
        ["p217", "p213", "p218"],
        ["p216", "p214", "p222"],
      ],
      defence: [
        ["p223", "p226"],
        ["p224", "p225"],
        ["p227", "p228"],
      ],
      extra: ["p219", "p211", "p212", "p223", "p220", "p215"],
    },
    gra: {
      defence: [
        ["p261", "p262"],
        ["p258", "p259"],
        ["p263", "p260"],
      ],
      extra: ["p250", "p247", "p246", "p261", "p254", "p248"],
    },
  };
  for (const c of l.clubs) {
    const { forwards, defence, powerPlay, penaltyKill, goalies, extra } = c.lines;
    c.lines = { forwards, defence, powerPlay, penaltyKill, goalies, extra, ...original[c.id] };
  }
  x.checkLeague(l);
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
          .replaceAll("in Lines & Systems under Captains", "on the Roster page, under Leaders")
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
