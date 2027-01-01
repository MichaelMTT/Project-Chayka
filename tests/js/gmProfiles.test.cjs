const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "lines",
        "look",
        "storage",
        "coach",
        "managers",
        "specialities",
        "careerIdentity",
      ].map((file) => import("../../src/renderer/sim/franchise/" + file + ".mts")),
    )),
  );
const profile = (x) => ({
  name: "Avery Lee",
  age: 41,
  id: crypto.randomUUID(),
  look: structuredClone(x.presets[0].look),
});
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), seed: 29, clubs: 8, playoffClubs: 4, games: 28 });

test("a GM profile never changes the signed staff, role strengths or game setup", async () => {
  const x = await load(),
    l = league(x),
    before = structuredClone(l),
    gm = profile(x);
  const a = x.newCareer(x.managedBy(l, gm)),
    b = x.newCareer(
      x.managedBy(league(x), { ...gm, name: "Brook Jordan", look: x.presets[1].look }),
    );
  assert.notEqual(a.id, b.id);
  assert.deepEqual(l, before);
  assert.equal(a.coach, undefined);
  assert.deepEqual(a.staff, before.staff);
  assert.deepEqual(b.staff, a.staff);
  assert.deepEqual(x.setupFor(a, a.schedule[0]), x.setupFor(l, l.schedule[0]));
  const saved = x.checkLeague(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(saved.gm, gm);
  assert.notEqual(a.gm.look, gm.look);
  assert.deepEqual(saved.staff, before.staff);
  for (const role of ["Head coach", "Assistant coach", "Goalie coach", "Scout", "Trainer"]) {
    const staff = a.staff.filter((s) => s.role === role);
    assert.ok(new Set(staff.map((s) => x.specialOf(a, s).strong)).size > 1);
    for (const s of staff) {
      const spec = x.specialOf(a, s);
      assert.deepEqual(spec, x.specialOf(b, s));
      assert.deepEqual(spec, x.specialOf(saved, s));
      assert.ok(x.skillOf(a, s, [spec.strong]) > x.skillOf(a, s, [spec.weak]));
    }
  }
});

test("legacy coach identity and job survive reload and cannot be overwritten", async () => {
  const x = await load(),
    gm = profile(x),
    guest = league(x);
  assert.equal(x.managedBy(guest, null), guest);
  const l = x.beCoach(guest, {
    name: "Jordan Legacy",
    birth: "1980-01-01",
    past: "forward",
    nation: "CAN",
    look: gm.look,
  });
  const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(restored.staff, l.staff);
  assert.deepEqual(restored.coach, l.coach);
  assert.throws(() => x.managedBy(restored, gm));
  assert.throws(() => x.checkLeague({ ...restored, gm }));
  assert.throws(() => x.checkLeague({ ...league(x), gm: { ...gm, id: "invalid" } }));
});

test("active profiles are local and removal leaves existing franchises intact", async (t) => {
  const x = await load(),
    gm = profile(x),
    saved = x.managedBy(league(x), gm);
  let value = "{";
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => value,
      setItem: (_, v) => {
        value = v;
      },
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
  });
  assert.deepEqual(x.readManagers(), { profiles: [], active: null });
  x.saveManagers({ profiles: [gm, { ...gm, age: 3 }], active: gm.id });
  assert.deepEqual(x.readManagers(), { profiles: [gm], active: gm.id });
  x.saveManagers({ profiles: [], active: gm.id });
  assert.equal(x.readManagers().active, null);
  assert.deepEqual(saved.gm, gm);
});

test("nationality is optional and preserved only from an explicit manager selection", async () => {
  const x = await load(),
    gm = profile(x),
    l = league(x);
  assert.equal(x.gmLabel(gm), gm.name);
  assert.equal(x.managedBy(l, gm).gm.nation, undefined);
  for (const nation of ["", null, 123, "NA", "EUR", "INT", "ZZZ", "constructor"])
    assert.equal(x.validGM({ ...gm, nation }), false);
  const n = x.managedBy(l, { ...gm, nation: "FIN" });
  assert.equal(x.gmLabel(n.gm), "Avery Lee \u00b7 Finland");
  assert.equal(x.checkLeague(JSON.parse(JSON.stringify(n))).gm.nation, "FIN");
  assert.deepEqual(l.staff, n.staff);
});
