// J27: the staff give advice on a recall. They look at different things, so they can disagree.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["advice", "core", "create", "growth", "lines", "market", "medical"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, seed = 5) => x.createLeague({ ...x.defaultConfig(), seed });
/** A player of the affiliate at a position, of this age and rating */
function make(x, l, kind, age, rating) {
  const p = x.roster(l, l.user, "minors").find((q) => x.kindOf(q) === kind);
  p.birth = `${+l.date.slice(0, 4) - age}-01-01`;
  for (const k of Object.keys(p.ratings)) p.ratings[k] = rating;
  p.injury = p.suspension = null;
  return p;
}
const say = (x, l, p) => Object.fromEntries(x.recallAdvice(l, p.id).map((a) => [a.staff.role, a]));
const ready = (x, l, kind) =>
  x.roster(l, l.user).filter((p) => x.kindOf(p) === kind && x.available(l, p));
/** Hurts the lowest rated until this many can play */
function hurt(x, l, kind, left, days = 60) {
  const list = ready(x, l, kind).sort((a, b) => x.overall(a) - x.overall(b));
  for (const p of list.slice(0, Math.max(0, list.length - left)))
    p.injury = { description: "Broken hand", until: x.addDays(l.date, days), days };
}

test("two of the staff disagree about a recall, each with evidence, a limit and a date", async () => {
  const x = await load(),
    l = league(x);
  // The old 80-rated centre displaced a 74-rated right wing. Best lines now
  // keeps the winger and only recommends a recall that improves centre depth.
  const p = make(x, l, "F", 20, 80);
  assert.equal(p.position, "C");
  assert.equal(say(x, l, p)["Head coach"].yes, false);
  // Recreate the original third-line assignment and development opportunity.
  for (const key of Object.keys(p.ratings)) p.ratings[key] = 83;
  const at = say(x, l, p);
  assert.match(at["Head coach"].why, /play on line 3/);
  assert.match(at["Assistant coach"].why, /14:11/);
  assert.deepEqual(Object.keys(at), ["Head coach", "Assistant coach", "Trainer"]);
  assert.equal(at["Head coach"].yes, true);
  assert.equal(at["Assistant coach"].yes, false);
  for (const a of Object.values(at)) {
    assert.ok(a.why.length > 20 && a.unsure.length > 20);
    assert.ok(a.again > l.date, a.again);
  }
  assert.match(x.verdict(Object.values(at)), /^They disagree/);
});

test("the head coach goes by who would dress", async () => {
  const x = await load(),
    l = league(x);
  assert.equal(say(x, l, make(x, l, "F", 28, 40))["Head coach"].yes, false);
  const star = say(x, l, make(x, l, "F", 28, 95))["Head coach"];
  assert.equal(star.yes, true);
  assert.match(star.why, /line 1/);
  // The player who is named as sitting out really leaves the best lines.
  const out = Object.values(l.players).find((q) => star.why.includes(q.name));
  assert.ok(out && out.clubId === l.user && out.status === "club");
});

test("the coach who teaches goes by the same numbers as growth", async () => {
  const x = await load(),
    l = league(x);
  const young = say(x, l, make(x, l, "D", 20, 40))["Assistant coach"];
  assert.equal(young.yes, false);
  assert.match(young.why, /sit out/);
  assert.equal(say(x, l, make(x, l, "F", 20, 90))["Assistant coach"].yes, true);
  assert.equal(say(x, l, make(x, l, "D", 26, 40))["Assistant coach"].yes, true);
  assert.equal(say(x, l, make(x, l, "D", 25, 40))["Assistant coach"].yes, false);
  // A goalie coach speaks for goalies.
  const g = say(x, l, make(x, l, "G", 21, 95));
  assert.deepEqual(Object.keys(g), ["Head coach", "Goalie coach", "Trainer"]);
  assert.equal(g["Goalie coach"].yes, true);
  assert.equal(say(x, l, make(x, l, "G", 21, 40))["Goalie coach"].yes, false);
});

test("the trainer goes by who can play, and looks again when the doctors do", async () => {
  const x = await load(),
    l = league(x);
  const p = make(x, l, "D", 24, 60);
  hurt(x, l, "D", 6);
  const short = say(x, l, p).Trainer;
  assert.equal(short.yes, true);
  assert.match(short.why, /6 defensemen/);
  const checks = x
    .roster(l, l.user)
    .filter((q) => x.kindOf(q) === "D" && !x.healthy(l, q))
    .map((q) => x.medical(l, q).next);
  assert.equal(short.again, checks.sort()[0]);
  for (const q of x.roster(l, l.user)) q.injury = null;
  while (ready(x, l, "D").length < 7) make(x, l, "D", 24, 60).status = "club";
  assert.equal(say(x, l, make(x, l, "D", 24, 60)).Trainer.yes, false);
});

test("nobody advises a player who cannot play, and an empty post gives no advice", async () => {
  const x = await load(),
    l = league(x);
  const p = make(x, l, "F", 28, 95);
  p.injury = { description: "Broken hand", until: x.addDays(l.date, 30), days: 30 };
  assert.equal(x.verdict(x.recallAdvice(l, p.id)), "Everyone says no");
  p.injury = null;
  l.staff = l.staff.filter((s) => s.clubId !== l.user || s.role !== "Trainer");
  assert.deepEqual(Object.keys(say(x, l, p)), ["Head coach", "Assistant coach"]);
  l.staff = l.staff.filter((s) => s.clubId !== l.user);
  assert.equal(x.verdict(x.recallAdvice(l, p.id)), "You have nobody to ask");
  // Only the user's own affiliate
  const other = Object.values(l.players).find((q) => q.status === "minors" && q.clubId !== l.user);
  assert.deepEqual(x.recallAdvice(l, other.id), []);
});

test("it also works when the club cannot dress a team, and changes nothing", async () => {
  const x = await load(),
    l = league(x);
  hurt(x, l, "D", 5);
  assert.equal(x.shortOf(x.roster(l, l.user).filter((p) => x.available(l, p))), "D");
  const before = JSON.stringify(l);
  assert.equal(say(x, l, make(x, l, "D", 22, 60))["Head coach"].yes, true);
  assert.equal(say(x, l, make(x, l, "F", 22, 60))["Head coach"].yes, false);
  hurt(x, l, "G", 1);
  assert.match(say(x, l, make(x, l, "G", 22, 60))["Head coach"].why, /short of goalies/);
  const same = JSON.stringify(l);
  for (const p of x.roster(l, l.user, "minors")) x.recallAdvice(l, p.id);
  assert.equal(JSON.stringify(l), same);
  assert.equal(JSON.parse(before).rng, l.rng);
});
