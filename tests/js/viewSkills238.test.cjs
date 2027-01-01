const test = require("node:test");
const assert = require("node:assert/strict");
const { viewSkills } = require("../../scripts/viewSkills238.mts");
const { catalogue } = require("../../scripts/skillCatalogue.mjs");
const view = { viewer: "organization", player: "target", position: "LW", asOf: "2027-03-01" };
function reports(position = "LW", overrides = {}) {
  return catalogue.entries
    .filter((r) => r.scope === (position === "G" ? "goalie" : "skater"))
    .map(({ id }) => {
      const midpoint = overrides[id] ?? 75;
      return Object.freeze({
        viewer: view.viewer,
        player: view.player,
        position,
        kind: "scout-range",
        visible: true,
        version: catalogue.version,
        skill: id,
        date: view.asOf,
        low: midpoint - 3,
        high: midpoint + 3,
      });
    });
}
const project = (rows, position = "LW") => viewSkills({ ...view, position }, rows);
const fit = (p, name) => p.roles.find((x) => x.name === name)?.fit;

test("equal synthetic overall and identical pillar averages can favour opposite roles", () => {
  const wing = reports("LW", {
    "skater.wristAccuracy": 95,
    "skater.snapAccuracy": 93,
    "skater.passing": 55,
    "skater.puckControl": 57,
  });
  const creator = reports("LW", {
    "skater.wristAccuracy": 55,
    "skater.snapAccuracy": 57,
    "skater.passing": 95,
    "skater.puckControl": 93,
  });
  const a = viewSkills({ ...view, overall: 80 }, wing);
  const b = viewSkills({ ...view, overall: 80 }, creator);
  assert.deepEqual(a.categories, b.categories);
  assert.deepEqual(Object.keys(a.categories), ["Offense", "Defense", "Physicals", "Intangibles"]);
  assert.equal(a.roles[0].name, "Sniper");
  assert.equal(b.roles[0].name, "Playmaker");
  assert.ok(fit(a, "Sniper").low > fit(a, "Playmaker").high);
  assert.ok(fit(b, "Playmaker").low > fit(b, "Sniper").high);
  assert.deepEqual(project([...wing].reverse()), a);
});

test("goalie and skater evidence never mix, centre draws and point shots affect only applicable roles", () => {
  const goalie = reports("G");
  const g = project(goalie, "G");
  assert.deepEqual(g.roles, [
    { name: "Goalie", fit: { low: 72, high: 78 } },
    { name: "Puck-moving goalie", fit: { low: 72, high: 78 } },
  ]);
  assert.deepEqual(project(goalie), project([]));
  assert.deepEqual(project([...goalie, ...reports()], "G"), g);
  assert.equal(
    fit(
      project(
        goalie.filter((x) => x.skill !== "goalie.tracking"),
        "G",
      ),
      "Goalie",
    ),
    null,
  );
  const changed = { "skater.faceoffs": 95, "skater.slapPower": 95 };
  for (const pos of ["C", "LW", "RW", "LD", "RD"]) {
    const p = project(reports(pos, changed), pos);
    assert.equal(fit(p, "Two-way").low > 72, pos === "C");
    assert.equal(fit(p, "Sniper").low > 72, pos.endsWith("D"));
  }
});

test("partial evidence cannot enter by proxies, hidden fields, fictional priors or a different viewer", () => {
  const blank = project([]);
  const target = reports().find((r) => r.skill === "skater.wristAccuracy");
  const partial = reports().filter((r) => r.skill !== target.skill);
  const before = project(partial);
  assert.equal(before.categories.Offense, null);
  assert.equal(fit(before, "Sniper"), null);
  assert.ok(fit(before, "Playmaker"));
  for (const patch of [
    { viewer: "other" },
    { player: "other" },
    { visible: false },
    { position: "C" },
    { kind: "fictional-prior" },
    { kind: "unknown" },
    { kind: "raw" },
    { value: 77 },
    { skill: "skater.shotVolume" },
    { skill: "skater.primaryDistribution" },
    { version: "old" },
    { date: "2027-02-29" },
    { date: "2026-02-28" },
    { date: "2027-03-02" },
    { low: 78 },
    { high: 100 },
    { low: 0 },
    { low: NaN },
  ]) {
    assert.deepEqual(project([...partial, { ...target, ...patch }]), before);
  }
  const bomb = () => {
    throw Error("hidden read");
  };
  assert.deepEqual(
    project([
      ...partial,
      {
        ...target,
        get high() {
          return bomb();
        },
      },
    ]),
    before,
  );
  assert.deepEqual(
    viewSkills(
      {
        ...view,
        get ratings() {
          return bomb();
        },
        get potential() {
          return bomb();
        },
      },
      partial,
    ),
    before,
  );
  assert.deepEqual(project(reports().map((r) => ({ ...r, kind: "fictional-prior" }))), blank);
  assert.deepEqual(project(reports().map((r) => ({ ...r, visible: false }))), blank);
  assert.throws(() => viewSkills({ ...view, asOf: "invalid" }, partial));
});

test("same-date conflict widens uncertainty, later visible review replaces it and ties remain stable", () => {
  const initial = reports();
  const extra = { ...initial.find((r) => r.skill === "skater.passing"), low: 49, high: 96 };
  const widened = project([...initial, extra]);
  assert.deepEqual(fit(widened, "Playmaker"), { low: 60, high: 87 });
  assert.deepEqual(widened, project([extra, ...initial]));
  assert.deepEqual(project([...initial, { ...extra, date: "2026-03-01" }]), project(initial));
  assert.deepEqual(
    project(initial).roles.map((r) => r.name),
    ["Sniper", "Playmaker", "Two-way", "Shutdown"],
  );
  assert.deepEqual(project(JSON.parse(JSON.stringify(initial))), project(initial));
});
test("attribute evidence carries only dated, viewer-authorized estimates", () => {
  const row = reports().find((x) => x.skill === "skater.passing");
  const value = (rows) => project(rows).evidence.find((x) => x.skill === row.skill);
  const unknown = { skill: row.skill, pillar: "Offense", label: "Unknown" };
  assert.deepEqual(value([]), unknown);
  assert.deepEqual(value([{ ...row, viewer: "other" }]), unknown);
  assert.deepEqual(value([{ ...row, kind: "fictional-prior" }]), unknown);
  assert.deepEqual(value([row]), {
    ...unknown,
    label: "Scout estimate",
    date: view.asOf,
    range: { low: 72, high: 78 },
  });
  assert.equal(project([row]).categories.Offense, null);
});

test("puck-moving fit uses disclosed goalie evidence without inventing outlet or changing shot stopping", () => {
  const rows = reports("G", { "goalie.puckHandling": 90, "goalie.outlet": 85 });
  const full = project(rows, "G"),
    partial = project(
      rows.filter((x) => x.skill !== "goalie.outlet"),
      "G",
    );
  assert.equal(full.roles[0].name, "Puck-moving goalie");
  assert.deepEqual(fit(full, "Goalie"), fit(partial, "Goalie"));
  assert.equal(fit(partial, "Puck-moving goalie"), null);
  assert.equal(partial.categories.Offense, null);
  assert.equal(full.categories.Offense.low > full.categories.Defense.low, true);
  assert.deepEqual(full.categories.Intangibles, partial.categories.Intangibles);
});
