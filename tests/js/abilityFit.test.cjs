// J2: abilities suit the player's position and strengths, also when the ratings lie close together.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["abilities", "core", "create", "season", "scouting"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const skills = ["skating", "shooting", "passing", "puck", "defence", "physical"];
const league = (x, seed) => x.createLeague({ ...x.defaultConfig(), seed });
const regulars = (l) => Object.values(l.players).filter((p) => p.status === "club");
/** The same players with ratings as close together as those of the real lineups */
function flat(x, l) {
  for (const p of regulars(l)) {
    if (p.position === "G") continue;
    const base = x.overall(p);
    skills.forEach((k, i) => {
      // Up to 3 points either way, from the player's own id
      const by = ((+p.id.slice(1) * (i * 2 + 3)) % 7) - 3;
      p.ratings[k] = Math.min(99, base + by);
    });
    p.ratings.faceoffs = base + (p.position === "C" ? -7 + (+p.id.slice(1) % 13) : -20);
    p.abilities = x.starting(p);
  }
  return l;
}
const has = (p, key) => p.abilities.some((a) => a.key === key);
/** Share of held abilities whose ratings are below the middle for the position */
function misfits(x, list) {
  let bad = 0,
    all = 0;
  for (const g of ["C", "W", "D"]) {
    const own = list.filter((p) => x.group(p.position) === g);
    for (const key of x.abilityKeys) {
      const off = (p) => mean(x.abilities[key].from.map((r) => p.ratings[r])) - x.overall(p);
      const middle = own.map(off).sort((a, b) => a - b)[own.length >> 1];
      const holders = own.filter((p) => has(p, key));
      all += holders.length;
      bad += holders.filter((p) => off(p) < middle).length;
    }
  }
  return bad / all;
}

test("abilities build on what a player is good at, with spread and with close ratings", async () => {
  const x = await load();
  const share = misfits(x, regulars(league(x, 4))),
    close = misfits(x, regulars(flat(x, league(x, 4))));
  assert.ok(share < 0.12, `${share} of the abilities do not fit`);
  assert.ok(close < 0.07, `${close} do not fit when ratings lie close together`);
});

test("defenders with close ratings get a defender's abilities", async () => {
  const x = await load();
  const own = regulars(flat(x, league(x, 6))).filter((p) => x.group(p.position) === "D");
  const count = (key) => own.filter((p) => has(p, key)).length;
  assert.ok(count("release") < own.length * 0.06, `${count("release")} have Quick release`);
  for (const key of ["stick", "block", "hitter"])
    assert.ok(count(key) > count("release") * 2, `${key}: ${count(key)}`);
});

test("one clear strength decides the first ability", async () => {
  const x = await load();
  const star = regulars(league(x, 4)).find(
    (p) => p.position === "LW" && x.overall(p) >= 88 && p.abilities.length,
  );
  const first = (position, over) => {
    const p = structuredClone({ ...star, position });
    for (const k of skills) p.ratings[k] = 88;
    p.ratings.faceoffs = 70;
    Object.assign(p.ratings, over);
    return x.starting(p)[0].key;
  };
  assert.equal(first("LW", { shooting: 95 }), "release");
  assert.equal(first("LW", { skating: 95 }), "burst");
  assert.equal(first("C", { passing: 95 }), "tape");
  assert.equal(first("LW", { puck: 95 }), "hands");
  assert.equal(first("LD", { defence: 95 }), "stick");
  assert.equal(first("RD", { physical: 95 }), "hitter");
});

test("every ability exists in a league, and the best tier comes first", async () => {
  const x = await load();
  const own = regulars(league(x, 4));
  for (const key of x.abilityKeys)
    assert.ok(
      own.some((p) => has(p, key)),
      `nobody has ${key}`,
    );
  for (const p of own) {
    const tiers = p.abilities.map((a) => a.tier);
    assert.deepEqual(
      tiers,
      [...tiers].sort((a, b) => b - a),
    );
    assert.deepEqual(x.starting(p), p.abilities, "always the same for one player");
  }
});

test("a fading player keeps the ability that suits best", async () => {
  const x = await load();
  const l = league(x, 4);
  const low = regulars(l).filter((p) => p.position !== "G" && x.overall(p) <= 76);
  for (const p of low) {
    for (const k of skills) p.ratings[k] = 74;
    p.ratings.passing = 80;
    p.abilities = ["tape", "block"].map((key) => ({ key, tier: 1 }));
  }
  for (let i = 0; i < 4; i++) x.reviewAbilities(l);
  const lost = (key) => low.filter((p) => !has(p, key)).length;
  assert.ok(lost("block") > low.length * 0.4, `${lost("block")} lost Shot blocker`);
  assert.ok(lost("tape") < lost("block") / 2, `${lost("tape")} lost Tape to tape`);
});

test("the yearly review still gives and takes abilities", async () => {
  const x = await load();
  const l = league(x, 9);
  const was = new Map(regulars(l).map((p) => [p.id, new Set(p.abilities.map((a) => a.key))]));
  // Half of them get better and half worse.
  for (const p of regulars(l)) {
    const by = +p.id.slice(1) % 2 ? 5 : -5;
    for (const k of Object.keys(p.ratings)) p.ratings[k] = Math.min(99, p.ratings[k] + by);
  }
  for (let i = 0; i < 3; i++) x.reviewAbilities(l);
  let won = 0,
    lost = 0;
  for (const p of regulars(l)) {
    const now = new Set(p.abilities.map((a) => a.key));
    assert.ok(now.size <= 3 && now.size === p.abilities.length);
    won += [...now].filter((k) => !was.get(p.id).has(k)).length;
    lost += [...was.get(p.id)].filter((k) => !now.has(k)).length;
  }
  assert.ok(won > 50 && lost > 50, `${won} won and ${lost} lost`);
});
