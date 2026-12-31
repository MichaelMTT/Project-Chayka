const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "advice",
        "affiliate",
        "agenda",
        "backups",
        "core",
        "create",
        "growth",
        "lines",
        "market",
        "plans",
        "records",
        "scouting",
        "season",
        "storage",
        "subjects",
      ].map((n) => import(`${sim}franchise/${n}.mts`)),
    )),
    await import("../../scripts/quick.mjs"),
  );
const small = (x, extra = {}) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5, ...extra });
const own = (x, l, where = "club", position) =>
  x
    .roster(l, l.user, where)
    .find((p) => x.canPlan(l, p) && (position ? p.position === position : p.position !== "G"));
const news = (l) => l.news.filter((n) => n.title.endsWith("'s development review"));
const ours = (l, g) => g.home === l.user || g.away === l.user;
const next = (l, schedule = l.schedule) =>
  schedule.find((g) => ours(l, g) && !g.result && !g.score);

async function game(x, l, p, { minutes = 18, hurt, thrown, goalie, playoff, slot } = {}) {
  const g = next(l);
  l.date = g.date;
  if (playoff) {
    g.series = "test-series";
    l.series = [{ id: g.series, clubs: [g.home, g.away], wins: [0, 0] }];
  }
  const setup = x.setupFor(l, g);
  const r = await x.quickEngine.result(setup);
  if (slot) {
    const lines = setup.teams[g.home === l.user ? 0 : 1].lines;
    const [units, index] = ["LD", "RD"].includes(slot)
      ? [lines.defence, ["LD", "RD"].indexOf(slot)]
      : [lines.forwards, ["LW", "C", "RW"].indexOf(slot)];
    const row = units.find((unit) => unit.includes(p.id));
    if (row) {
      const prior = row.indexOf(p.id);
      [row[prior], units[0][index]] = [units[0][index], row[prior]];
    } else units[0][index] = p.id;
  }
  r.injuries = hurt ? [{ player: p.id, days: 3, description: "Upper body" }] : [];
  if (thrown) r.suspensions = [{ player: p.id, games: 1, reason: "Match penalty" }];
  if (goalie) {
    const side = g.home === l.user ? 0 : 1;
    setup.teams[side].lines.goalies = goalie;
    r.final.goalies[side] = goalie[1]; // The goalie who finishes the game may be different.
  } else {
    r.final.players[p.id] ??= { ...Object.values(r.final.players)[0] };
    r.final.players[p.id].toi = minutes * 60;
  }
  x.recordGame(l, g, r, setup);
}

test("ten eligible games give each player one linked review, with healthy scratches counted", async () => {
  const x = await load();
  let l = small(x, { injuries: true, games: 56 });
  const { id } = own(x, l),
    other = x.roster(l, l.user).find((p) => p.id !== id && x.canPlan(l, p) && p.position !== "G");
  l = x.savePlan(l, id, { where: "club", target: 18 });
  l = x.savePlan(l, other.id, { where: "club", target: 18 });
  const p = l.players[id];
  p.injury = { until: "2099-01-01", description: "Upper body" };
  await game(x, l, p, { minutes: 0 });
  p.injury = null;
  p.suspension = { games: 1, reason: "Match penalty" };
  await game(x, l, p, { minutes: 0 });
  assert.equal(p.suspension, null);
  await game(x, l, p, { hurt: true });
  p.injury = null;
  await game(x, l, p, { thrown: true });
  p.suspension = null;
  await game(x, l, p, { playoff: true });
  assert.deepEqual(p.plan.log, []);
  l.players[other.id].plan.log = [];
  for (let k = 0; k < 9; k++) await game(x, l, p, { minutes: k === 0 ? 0 : 18 });
  assert.equal(news(l).length, 0);
  assert.deepEqual(p.plan.log[0], ["club", 0]);
  await game(x, l, p);
  assert.deepEqual(p.plan.log, []);
  assert.equal(p.plan.last.minutes, 18);
  assert.equal(p.plan.last.sat, 1);
  assert.equal(p.plan.last.verdict, "On plan");
  assert.equal(news(l).length, 2);
  assert.notEqual(news(l)[0].id, news(l)[1].id);
  const note = news(l).find((n) => n.playerId === p.id);
  assert.equal(note.kind, "Club");
  assert.equal(x.subjectOf(l, note).id, p.id);
  assert.equal(x.reviewText(p, p.plan.last), note.body);
  assert.match(note.body, /next updated on Jan 1/);
  assert.match(note.body, /confidence/);
});

test("affiliate reports supply game minutes and a plan survives reassignment and recall", async () => {
  const x = await load();
  let l = small(x);
  const p = own(x, l, "minors");
  delete p.alternate;
  const slot = x.learningChoices(p)[0];
  l = x.savePlan(l, p.id, { where: "minors" }, undefined, { learning: slot });
  l.players[p.id].plan.learning.games = 9;
  const g = next(l, l.affiliate.schedule);
  l.date = g.date;
  const setup = x.affiliateSetup(l, g);
  const report = await x.quickEngine.result(setup);
  const original = p.id;
  const engine = {
    result: (s) => {
      if (s.matchId !== g.id) return x.quickEngine.result(s);
      report.final.players[original] ??= { ...Object.values(report.final.players)[0] };
      report.final.players[original].toi = 12 * 60;
      return report;
    },
  };
  l.affiliate.stats[p.id] = { ...x.blank(l.season, false, l.user), gp: 4, toi: 4600 };
  await x.playGames(l, engine);
  assert.deepEqual(l.players[p.id].plan.log, [["minors", 12]]);
  assert.equal(l.affiliate.stats[p.id].toi, 5320);
  assert.equal(l.players[p.id].plan.learning.games, 9);
  const farm = next(l, l.affiliate.schedule);
  l.date = farm.date;
  l.players[p.id].injury = { until: "2099-01-01", description: "Upper body" };
  await x.playGames(l, x.quickEngine);
  assert.equal(l.players[p.id].plan.log.length, 1);
  l.players[p.id].injury = null;
  // Make cap and roster space for a normal recall.
  l.config.cap *= 2;
  l.config.roster += 2;
  l.players[p.id].contract.entry = true;
  delete l.players[p.id].firstDeal;
  l = x.callUp(l, p.id);
  await game(x, l, l.players[p.id], { slot });
  l = x.sendDown(l, p.id);
  assert.equal(l.players[p.id].status, "minors");
  assert.equal(l.players[p.id].plan.learning.games, 10);
  assert.deepEqual(x.planOf(l, l.players[p.id]).log, [
    ["minors", 12],
    ["club", 18],
  ]);
});

test("goalie reviews measure starts over games, with backups distinguished from scratches", async () => {
  const x = await load();
  let l = small(x);
  const young = x.roster(l, l.user).find((p) => p.position === "G");
  young.birth = `${l.season - 23}-07-01`;
  l = x.savePlan(l, young.id, { where: "club", target: 0.5 });
  const p = l.players[young.id],
    backup = x.roster(l, l.user).find((q) => q.position === "G" && q !== p);
  for (let i = 0; i < 10; i++)
    await game(x, l, p, { goalie: i < 4 ? [p.id, backup.id] : [backup.id, p.id] });
  assert.equal(p.plan.last.played, 4);
  assert.equal(p.plan.last.sat, 0);
  assert.equal(p.plan.last.verdict, "On plan");
  assert.match(news(l)[0].body, /with 4 starts/);

  const farm = x.roster(l, l.user, "minors").find((q) => q.position === "G");
  farm.birth = young.birth;
  l = x.savePlan(l, farm.id, { where: "minors" });
  const g = next(l, l.affiliate.schedule);
  l.date = g.date;
  await x.playGames(l, x.quickEngine);
  const starters = x.affiliateSetup(l, g).teams[g.home === l.user ? 0 : 1].lines.goalies;
  assert.deepEqual(l.players[farm.id].plan.log, [
    ["minors", starters.includes(farm.id) ? starters[0] === farm.id : null],
  ]);
});

test("plans end on a trade, a claim, a change of club or aging out at camp", async () => {
  const x = await load();
  let l = small(x);
  const p = own(x, l),
    rival = l.clubs.find((c) => c.id !== l.user).id;
  delete p.alternate;
  l = x.savePlan(l, p.id, { where: "club", target: 18 }, undefined, {
    learning: x.learningChoices(p)[0],
  });
  const traded = structuredClone(l);
  x.swap(traded, { clubs: [l.user, rival], players: [[p.id], []], picks: [[], []] });
  assert.equal(traded.players[p.id].clubId, rival);
  assert.equal(x.planOf(traded, traded.players[p.id]), undefined);
  const returned = structuredClone(traded);
  x.swap(returned, { clubs: [l.user, rival], players: [[], [p.id]], picks: [[], []] });
  assert.equal(returned.date, l.date);
  assert.equal(returned.players[p.id].clubId, l.user);
  assert.equal(x.planOf(returned, returned.players[p.id]), undefined);
  assert.equal(returned.players[p.id].plan, undefined);
  x.tidyPlans(traded);
  assert.equal(traded.players[p.id].plan, undefined);

  const claimed = structuredClone(l);
  claimed.config.cap *= 2;
  claimed.config.roster += 2;
  claimed.waivers.push({
    playerId: p.id,
    clubId: l.user,
    date: x.addDays(l.date, -1),
    claims: [rival],
  });
  x.settleWaivers(claimed, [rival]);
  assert.equal(claimed.players[p.id].clubId, rival);
  assert.equal(x.planOf(claimed, claimed.players[p.id]), undefined);
  claimed.date = x.addDays(l.schedule.filter((g) => ours(l, g)).at(-1).date, 1);
  claimed.config.nhlRules = false;
  l = (await x.advance(claimed, x.quickEngine, "day")).league;
  assert.equal(l.players[p.id].plan, undefined);

  const nextClub = structuredClone(claimed);
  nextClub.user = rival;
  assert.equal(x.planOf(nextClub, nextClub.players[p.id]), undefined);
  const age = small(x);
  const two = x
    .roster(age, age.user)
    .filter((q) => q.position !== "G" && q.contract.years > 1)
    .slice(0, 2);
  let camp = age;
  for (const [i, q] of two.entries()) {
    q.birth = `${age.season - 24 + i}-06-01`;
    delete q.alternate;
    camp = x.savePlan(camp, q.id, { where: "club", target: 18 }, undefined, {
      learning: x.learningChoices(q)[0],
    });
    camp.players[q.id].plan.learning.games = 12;
    camp.players[q.id].plan.log.push(["club", 18]);
  }
  const start = x.seasonDates(camp.season).camp;
  camp.date = x.addDays(start, -1);
  camp.phase = "Free agency";
  camp.history = [{ standings: camp.clubs.map((c) => ({ clubId: c.id })) }];
  camp = (await x.advance(camp, x.quickEngine, "day")).league;
  assert.equal(camp.date, start);
  assert.equal(camp.players[two[0].id].plan, undefined);
  const stays = camp.players[two[1].id];
  assert.equal(stays.plan.date, start);
  assert.equal(stays.plan.season, camp.season);
  assert.equal(stays.plan.overall, x.overall(stays));
  assert.deepEqual(stays.plan.log, []);
  assert.equal(stays.plan.learning.games, 12);
  assert.equal(news(camp).length, 0);
});

test("second positions count only games dressed in the learning slot with ice time", async () => {
  const x = await load();
  let l = small(x, { games: 56, injuries: true });
  const { id } = own(x, l, "club", "LW");
  delete l.players[id].alternate;
  l = x.savePlan(l, id, { where: "club", target: 18 }, undefined, { learning: "RW" });
  const p = l.players[id];
  p.plan.log = Array.from({ length: 9 }, () => ["club", 18]);
  await game(x, l, p, { slot: "RW", hurt: true });
  assert.equal(p.plan.log.length, 9);
  assert.equal(p.plan.learning.games, 1);
  p.injury = null;
  await game(x, l, p, { slot: "RW" });
  assert.match(news(l)[0].body, /Learning RW: 2 of 40 games/);
  await game(x, l, p, { slot: "LW" });
  await game(x, l, p, { slot: "RW", minutes: 0 });
  await game(x, l, p, { slot: "RW", playoff: true });
  const g = next(l);
  const setup = x.setupFor(l, g);
  const side = g.home === l.user ? 0 : 1;
  const team = setup.teams[side].lines;
  team.forwards = team.forwards.map((unit) => unit.map((id) => (id === p.id ? "other" : id)));
  team.powerPlay[0][0] = p.id;
  const r = { final: { players: { [p.id]: { toi: 90 } }, goalies: [] }, injuries: [] };
  x.watchPlans(l, "club", g, r, setup);
  team.forwards[0][2] = p.id;
  l.phase = "Training camp";
  x.watchPlans(l, "club", g, r, setup);
  assert.equal(p.plan.learning.games, 2);
  l.phase = "Regular season";
  assert.match(x.learningText(p.plan.learning), /Learning RW: 2 of 40 games/);
  assert.match(x.reviewText(p, p.plan.last), /Learning RW: 2 of 40 games/);

  for (let n = 3; n <= 39; n++) await game(x, l, p, { slot: "RW" });
  assert.equal(p.plan.learning.games, 39);
  assert.equal(p.alternate, undefined);
  const before = x.fit(p, "RW");
  await game(x, l, p, { slot: "RW" });
  assert.equal(p.alternate, "RW");
  assert.equal(p.plan.learning, undefined);
  assert.ok(x.fit(p, "RW") >= before);
  assert.equal(x.fit(p, "RW"), x.overallAs(p.ratings, "RW"));
  await game(x, l, p, { slot: "RW" });
  const letters = l.news.filter((n) => n.title === `${p.name} can now play RW`);
  assert.equal(letters.length, 1);
  assert.equal(letters[0].playerId, id);
  assert.doesNotThrow(() => x.checkLeague(l));
});

test("second position choices are limited to skaters of the same kind and plans keep their progress", async () => {
  const x = await load();
  let l = small(x);
  const p = own(x, l, "club", "LW");
  delete p.alternate;
  const terms = { where: "club", target: 18 };
  const save = (learning, plan = terms, focus) => x.savePlan(l, p.id, plan, focus, { learning });
  assert.deepEqual(x.learningChoices(p), ["C", "RW"]);
  assert.deepEqual(x.learningChoices({ position: "LD" }), ["RD"]);
  assert.deepEqual(x.learningChoices({ position: "RD" }), ["LD"]);
  for (const slot of ["LW", "LD", "RD", "G"]) assert.throws(() => save(slot), /second position/);
  for (const [position, alternate] of [
    ["G", undefined],
    ["LW", "C"],
  ]) {
    Object.assign(l.players[p.id], { position, alternate });
    assert.deepEqual(x.learningChoices(l.players[p.id]), []);
    assert.throws(
      () => save("RW", position === "G" ? { where: "minors" } : terms),
      /second position/,
    );
  }
  Object.assign(l.players[p.id], { position: "LW", alternate: undefined });
  l = save("C");
  l.players[p.id].plan.learning.games = 12;
  l = save(undefined, { where: "club", target: 20 }, "Shooting");
  l = save("C", { where: "minors" });
  assert.deepEqual(l.players[p.id].plan.learning, { slot: "C", games: 12 });
  l = save("RW", { where: "minors" });
  assert.deepEqual(l.players[p.id].plan.learning, { slot: "RW", games: 0 });
  l = save(null, { where: "minors" });
  assert.equal(l.players[p.id].plan.learning, undefined);
  l = save("C");
  assert.equal(x.endPlan(l, p.id).players[p.id].plan, undefined);
});

test("a defenseman learns from the other side of an even-strength pair", async () => {
  const x = await load();
  let l = small(x);
  const p = own(x, l, "club", "LD");
  delete p.alternate;
  l = x.savePlan(l, p.id, { where: "club", target: 20 }, undefined, { learning: "RD" });
  const g = l.schedule.find((g) => g.away === l.user);
  const setup = x.setupFor(l, g);
  setup.teams[1].lines.defence = [[p.id, "other"]];
  const report = { final: { players: { [p.id]: { toi: 120 } }, goalies: [] }, injuries: [] };
  x.watchPlans(l, "club", g, report, setup);
  assert.equal(l.players[p.id].plan.learning.games, 0);
  setup.teams[1].lines.defence = [
    ["other", p.id],
    ["duplicate", p.id],
  ];
  x.watchPlans(l, "club", g, report, { ...setup, rules: { playoff: true } });
  assert.equal(l.players[p.id].plan.learning.games, 0);
  x.watchPlans(l, "club", g, report, setup);
  assert.equal(l.players[p.id].plan.learning.games, 1);
});

test("J25.1 counts the time in the recorded even-strength lines", async () => {
  const x = await load();
  const base = small(x);
  const p = own(x, base, "club", "LD");
  delete p.alternate;
  const l = x.savePlan(base, p.id, { where: "club", target: 20 }, undefined, { learning: "RD" });
  const g = l.schedule.find((g) => g.away === l.user);
  const setup = x.setupFor(l, g);
  const starting = { ...setup.teams[1].lines, defence: [[p.id, "other"]] };
  const learning = { ...starting, defence: [["other", p.id]] };
  const scratched = { ...starting, defence: [["other", "another"]] };
  const change = (at, lines, side = "away") => ({ at, side, command: { type: "lines", lines } });
  const opening = { t: 5, period: 1, clock: 1200, type: "faceoff" };
  const newLines = (t, clock, side = "away") => ({
    t,
    period: 2,
    clock,
    side,
    type: "coaching",
    text: "New lines are out.",
  });
  const plan = l.players[p.id].plan;
  for (const [label, initial, commands, events, games] of [
    ["exact half", starting, [change(1900, learning)], [newLines(2000, 600)], 1],
    ["less than half", starting, [change(1900, learning)], [newLines(2000, 599)], 0],
    ["moved out before halfway", learning, [change(1900, starting)], [newLines(2000, 601)], 0],
    [
      "changed twice",
      learning,
      [change(1100, starting), change(2200, learning)],
      [{ ...newLines(1100, 300), period: 1 }, newLines(2200, 300)],
      1,
    ],
    ["last pregame lines win", starting, [change(0, starting), change(4, learning)], [], 1],
    ["pregame change removes the slot", learning, [change(4, starting)], [], 0],
    [
      "opponent's command",
      starting,
      [change(1900, learning, "home")],
      [newLines(2000, 600, "home")],
      0,
    ],
    ["only repaired onto the ice", scratched, [], [newLines(100, 1100)], 0],
  ]) {
    plan.learning.games = 0;
    setup.teams[1].lines = initial;
    const report = {
      final: { t: 4200, period: 3, clock: 0, players: { [p.id]: { toi: 120 } }, goalies: [] },
      events: [opening, ...events],
      injuries: [],
    };
    x.watchPlans(l, "club", g, report, { ...setup, planCommands: commands });
    assert.equal(plan.learning.games, games, label);
  }
});

// Render the editor with persistent hook state and capture the values submitted to savePlan.
async function planEditor(x) {
  const { runInThisContext } = require("node:vm");
  const { rolldown } = await import("rolldown");
  const bundle = await rolldown({
    input: require.resolve(sim + "ui/Plans.tsx"),
    external: [/^\./, /^react/],
  });
  const {
    output: [{ code }],
  } = await bundle.generate({ format: "cjs" });
  await bundle.close();
  const hooks = [];
  let cursor = 0,
    submitted;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in hooks)) hooks[i] = typeof initial === "function" ? initial() : initial;
      return [
        hooks[i],
        (value) => {
          hooks[i] = value;
        },
      ];
    },
    useEffect() {},
    useRef() {
      return { current: null };
    },
  };
  const { PlayerPlan } = runInThisContext(`(require, exports) => { ${code}; return exports; }`)(
    (id) => {
      if (id === "react") return react;
      if (id === "./store")
        return {
          act(fn) {
            fn(current);
            return false;
          },
        };
      if (id.endsWith("/plans.mts"))
        return {
          ...x,
          savePlan: (...args) => {
            submitted = args[4];
            return true;
          },
        };
      if (id.startsWith("../")) return require(id.replace("../", sim));
      return id.startsWith("./") ? {} : require(id);
    },
    {},
  );
  let current;
  const find = (node, match) => {
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = find(child, match);
        if (found) return found;
      }
    } else if (node?.props) {
      if (match(node)) return node;
      return find(node.props.children, match);
    }
  };
  const render = (l, id) => {
    current = l;
    cursor = 0;
    const page = PlayerPlan({ l, p: l.players[id] });
    const editor = find(
      page,
      ({ type }) => typeof type === "function" && type.name === "PlanEditor",
    );
    if (!editor) {
      find(page, ({ type }) => type === "button").props.onClick();
      return render(l, id);
    }
    const form = editor.type(editor.props);
    return {
      select: (label) =>
        find(
          find(
            form,
            ({ type, props }) => type === "label" && props.children[0].props.children === label,
          ),
          ({ type }) => type === "select",
        )?.props,
      submit: () => {
        form.props.onSubmit({ preventDefault() {} });
        return submitted;
      },
    };
  };
  return render;
}

test("J25.2 an open editor shows newer saved choices and submits only touched selects", async () => {
  const x = await load();
  const base = small(x);
  const p = own(x, base, "club", "LW");
  delete p.alternate;
  const mentor = x.roster(base, base.user).find((q) => q.id !== p.id && q.position === "LW");
  const l = x.savePlan(base, p.id, { where: "club", target: 18 }, undefined, { learning: "C" });
  const render = await planEditor(x);
  render(l, p.id);
  const newer = structuredClone(l);
  Object.assign(newer.players[p.id].plan, {
    learning: { slot: "RW", games: 3 },
    mentor: mentor.id,
  });
  const open = render(newer, p.id);
  assert.deepEqual(
    [open.select("Second position").value, open.select("Mentor").value, open.submit()],
    ["RW", mentor.id, {}],
  );
  const edited = render(newer, p.id);
  edited.select("Second position").onChange({ target: { value: "" } });
  assert.deepEqual(render(newer, p.id).submit(), { learning: null });
  render(newer, p.id)
    .select("Mentor")
    .onChange({ target: { value: "" } });
  assert.deepEqual(render(newer, p.id).submit(), { learning: null, mentor: null });
});

test("J25.3 a choice made before learning finished is left out on save", async () => {
  const x = await load();
  const base = small(x);
  const p = own(x, base, "club", "LW");
  delete p.alternate;
  const l = x.savePlan(base, p.id, { where: "club", target: 18 }, undefined, { learning: "C" });
  const render = await planEditor(x);
  render(l, p.id)
    .select("Second position")
    .onChange({ target: { value: "RW" } });
  const newer = structuredClone(l);
  newer.players[p.id].alternate = "C";
  delete newer.players[p.id].plan.learning;
  const open = render(newer, p.id);
  assert.equal(open.select("Second position"), undefined);
  assert.deepEqual(open.submit(), {});
});

test("a review gives just the worst verdict, with one start and 1.5 minutes of room", async () => {
  const x = await load();
  const skater = { where: "club", target: 18 },
    goalie = { where: "club", target: 0.5 };
  const actual = { there: 10, played: 8, minutes: 16.5, sat: 2 };
  for (const [plan, isGoalie, changes, verdict] of [
    [skater, false, {}, "On plan"],
    [skater, false, { there: 7, played: 7, sat: 0 }, "On plan"],
    [skater, false, { there: 4, played: 4, minutes: 16, sat: 3 }, "In the other league"],
    [skater, false, { played: 5, minutes: 16, sat: 5 }, "Sat out too often"],
    [skater, false, { minutes: 16.4 }, "Short on minutes"],
    [goalie, true, { played: 4, minutes: 0 }, "On plan"],
    [goalie, true, { played: 3, minutes: 0 }, "Short on starts"],
    [{ where: "minors" }, false, { played: 10, minutes: 8, sat: 0 }, "On plan"],
  ])
    assert.equal(x.planVerdict(plan, { ...actual, ...changes }, isGoalie), verdict);
});

test("staff advice changes at the same playing-time cutoffs as develop", async () => {
  const x = await load();
  const base = small(x);
  for (const [position, lower, higher] of [
    ["C", 15, 16.7],
    ["LD", 19.5, 21.2],
    ["G", 0.4, 0.5],
  ]) {
    const all = Object.values(base.players)
      .filter((p) => p.position === position)
      .slice(0, 80);
    const l = structuredClone(base);
    l.players = Object.fromEntries(all.map((p) => [p.id, structuredClone(p)]));
    const players = Object.values(l.players);
    l.stats = {};
    for (const p of players) {
      Object.assign(p, {
        birth: `${l.season - 20}-07-01`,
        clubId: l.user,
        status: "club",
        potential: 94,
        morale: 60,
      });
      p.contract = { years: 2, entry: true, salary: l.config.minimum };
      delete p.firstDeal;
      for (const k of Object.keys(p.ratings)) p.ratings[k] = 65;
    }
    const goalie = position === "G";
    const grown = (where, minutes, gp, games) => {
      const n = structuredClone(l);
      const book = where === "club" ? n.stats : n.affiliate.stats;
      const [hold, ...sample] = Object.values(n.players);
      n.stats[hold.id] = { ...x.blank(n.season, false, l.user), gp: 80, sa: 16, ga: 1 };
      for (const p of sample) {
        p.status = where;
        book[p.id] = {
          ...x.blank(n.season, false, l.user),
          gp,
          toi: gp * minutes * 60,
          sa: 16,
          ga: 1,
        };
      }
      const p = sample[0];
      const plan = {
        where: "club",
        target: goalie ? 0.25 : 8,
        log: Array.from({ length: 10 }, (_, i) => [
          "club",
          goalie ? i < games : i < games ? minutes : 0,
        ]),
      };
      const advice = where === "club" && x.planAdvice(n, p, plan);
      x.develop(n, 12);
      const gain = sample.reduce((sum, p) => sum + x.overall(p) - 65, 0) / sample.length;
      return { gain, advice };
    };
    // An average role in the AHL. More minutes there teach more, see farmTeaches.
    const farm = grown("minors", goalie ? 60 : position === "C" ? 15 : 19.5, 36, 10);
    const below = grown("club", goalie ? 60 : lower, goalie ? 32 : 80, goalie ? 4 : 10);
    const above = grown("club", goalie ? 60 : higher, goalie ? 40 : 80, goalie ? 5 : 10);
    assert.equal(below.advice, "sendDown", position);
    assert.equal(above.advice, "keepClub", position);
    assert.ok(
      below.gain < farm.gain && farm.gain < above.gain,
      `${position}: ${below.gain}, ${farm.gain}, ${above.gain}`,
    );
    if (!goalie) {
      const few = grown("club", 25, 24, 3),
        enough = grown("club", 25, 32, 4);
      assert.equal(few.advice, "sendDown");
      assert.equal(enough.advice, "keepClub");
      assert.ok(few.gain < farm.gain && farm.gain < enough.gain);
    }
  }
});

test("staff check waivers and playing time before suggesting an assignment", async () => {
  const x = await load();
  const l = small(x, { nhlRules: false });
  const main = own(x, l),
    farm = own(x, l, "minors");
  const poorRole = {
    where: "club",
    target: 10,
    log: Array.from({ length: 10 }, () => ["club", 10]),
  };
  main.birth = `${l.season - 23}-07-01`;
  main.contract.entry = false;
  assert.equal(x.planAdvice(l, main, poorRole), "waivers");
  main.contract.entry = true;
  assert.equal(x.planAdvice(l, main, poorRole), "sendDown");
  assert.equal(x.planAdvice(l, main, { ...poorRole, target: 22 }), "minutes");
  l.stats[main.id] = { ...x.blank(l.season, false, l.user), gp: 50, toi: 50 * 22 * 60 };
  const outlook = (p) => x.outlooks(l, () => ({ learns: 0, peak: 80 }))(p);
  assert.ok(outlook(main).some((r) => r.text === "played regularly in the league" && r.by > 0));
  assert.ok(!outlook(farm).some((r) => r.text === "played regularly in the league"));
});

test("affiliate plans agree with the development coach across seeds", async (t) => {
  const x = await load();
  const plan = { where: "minors", log: [] };
  const answers = { skater: { yes: 0, no: 0 }, goalie: { yes: 0, no: 0 } };
  let players = 0;
  for (const [seed, workload] of [
    [5, undefined],
    [17, 40],
    [29, "own"],
  ]) {
    const l = small(x, { seed });
    x.clubOf(l, l.user).workload = workload;
    for (const p of x.roster(l, l.user, "minors")) {
      if (!x.canPlan(l, p)) continue;
      players++;
      const goalie = p.position === "G";
      const role = goalie ? "Goalie coach" : "Assistant coach";
      const check = (scenario) => {
        const coach = x.recallAdvice(l, p.id).find((a) => a.staff.role === role);
        assert.ok(coach, role);
        const advice = x.planAdvice(l, p, plan);
        assert.equal(
          advice === "callUp" || advice === "callUpRoom",
          coach.yes,
          `seed ${seed}, ${p.id}, ${scenario}`,
        );
        answers[goalie ? "goalie" : "skater"][coach.yes ? "yes" : "no"]++;
      };
      check("generated ratings");
      // Include candidates good enough for a regular role, even in a strong club.
      for (const key of Object.keys(p.ratings)) p.ratings[key] = 99;
      check("high ratings");
      p.suspension = { games: 1, reason: "Match penalty" };
      check("suspended");
      p.suspension = null;
    }
  }
  for (const { yes, no } of Object.values(answers)) assert.ok(yes > 0 && no > 0);
  t.diagnostic(`${players} players: ${JSON.stringify(answers)}`);
});

test("plan recall advice checks cap and roster room even with no assistant coach", async () => {
  const x = await load();
  const l = small(x);
  const farm = own(x, l, "minors");
  const plan = { where: "minors", log: Array.from({ length: 10 }, () => ["minors", 20]) };
  const ratings = Object.keys(farm.ratings);
  farm.ratings = Object.fromEntries(ratings.map((k) => [k, 99]));
  l.staff = l.staff.filter((s) => s.clubId !== l.user || s.role !== "Assistant coach");
  farm.contract.salary = 2_000_000;
  const { count, used } = x.payroll(l, l.user);
  l.config.roster = count + 1;
  l.config.cap = used + x.buried;
  assert.equal(x.callUp(l, farm.id).players[farm.id].status, "club");
  assert.equal(x.planAdvice(l, farm, plan), "callUp");

  l.config.roster = count;
  assert.throws(() => x.callUp(l, farm.id), /Your roster is full/);
  assert.equal(x.planAdvice(l, farm, plan), "callUpRoom");

  l.config.roster = count + 1;
  l.config.cap--;
  assert.throws(() => x.callUp(l, farm.id), /There is not enough cap space/);
  assert.equal(x.planAdvice(l, farm, plan), "callUpRoom");
});

test("suggestions and the saved staff review are independent of hidden potential", async () => {
  const x = await load();
  let a = small(x);
  const p = own(x, a);
  const b = structuredClone(a);
  a.players[p.id].potential = 60;
  b.players[p.id].potential = 99;
  assert.deepEqual(x.suggestPlan(a, a.players[p.id]), x.suggestPlan(b, b.players[p.id]));
  a = x.savePlan(a, p.id, { where: "club", target: 18 }, "Skating");
  const other = x.savePlan(b, p.id, { where: "club", target: 18 }, "Skating");
  assert.equal(a.players[p.id].focus, "Skating");
  assert.equal(Object.hasOwn(a.players[p.id].plan, "focus"), false);
  for (const l of [a, other]) {
    l.players[p.id].plan.log = Array.from({ length: 9 }, () => ["club", 18]);
    await game(x, l, l.players[p.id]);
  }
  assert.equal(news(a)[0].body, news(other)[0].body);
});

test("a full season with plans has the same career state through the next camp", async () => {
  const x = await load();
  const base = small(x);
  const run = async (l) => {
    const season = l.season;
    let reviews = 0;
    for (let i = 0; i < 120 && l.season === season; i++) {
      l = (await x.advance(l, x.quickEngine, "week")).league;
      reviews = Math.max(reviews, news(l).length);
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      else if (x.blocker(l)) l = x.assistantRoster(l);
    }
    assert.equal(l.season, season + 1);
    return { l, reviews };
  };
  const p = own(x, base),
    q = own(x, base, "minors");
  const withPlans = x.savePlan(x.savePlan(base, p.id, { where: "club", target: 18 }), q.id, {
    where: "minors",
  });
  const [a, b] = await Promise.all([run(base), run(withPlans)]);
  assert.ok(b.reviews >= 2);
  const reviews = new Set(news(b.l));
  b.l.news = b.l.news.filter((n) => !reviews.has(n));
  for (const p of Object.values(b.l.players)) delete p.plan;
  assert.deepEqual(b.l, a.l);
});

test("goalie and skater plans round-trip with overalls and estimates at the rating limits", async () => {
  const x = await load();
  for (const [start, finish] of [
    [0, 99],
    [1, 1],
    [99, 0],
  ]) {
    let l = small(x);
    const skater = own(x, l);
    const [goalie, backup] = x.roster(l, l.user).filter((p) => p.position === "G");
    goalie.birth = `${l.season - 20}-07-01`;
    for (const p of [skater, goalie]) {
      p.ratings = Object.fromEntries(Object.keys(p.ratings).map((k) => [k, start]));
      p.potential = start;
      delete l.scouting.peaks[p.id];
      // Exercise both the live projection and an estimate kept at camp.
      if (start === 1) l.scouting.peaks[p.id] = [[l.season, 0, 1, "Low", []]];
      l = x.savePlan(l, p.id, { where: "club", target: p.position === "G" ? 0.5 : 18 });
      const planned = l.players[p.id];
      assert.equal(planned.plan.overall, start);
      assert.equal(planned.plan.estimate[0], start === 1 ? 0 : start);
      planned.plan.log = Array.from({ length: 9 }, () => ["club", p.position === "G" ? true : 18]);
      planned.ratings = Object.fromEntries(Object.keys(p.ratings).map((k) => [k, finish]));
    }
    await game(x, l, skater, { goalie: [goalie.id, backup.id] });
    const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
    for (const { id } of [skater, goalie]) {
      const { plan } = restored.players[id];
      assert.deepEqual(plan, l.players[id].plan);
      assert.equal(plan.last.overall, finish - start);
      assert.deepEqual(plan.last.estimate, plan.estimate);
    }
  }
});

test("optional plans round-trip through storage and damaged plans are refused", async (t) => {
  const x = await load();
  const base = small(x);
  assert.equal(x.checkLeague(base), base);
  const p = own(x, base, "club", "LD") ?? own(x, base);
  delete p.alternate;
  const terms = { where: "club", target: 20 };
  const old = x.savePlan(base, p.id, terms);
  assert.deepEqual(x.checkLeague(structuredClone(old)), old);
  const mentor = x.roster(base, base.user).find((q) => q !== p && q.position === p.position);
  mentor.birth = `${base.season - 35}-01-01`;
  for (const skill of Object.keys(mentor.ratings)) mentor.ratings[skill] = 99;
  const slot = x.learningChoices(p)[0];
  const l = x.savePlan(base, p.id, terms, undefined, { learning: slot, mentor: mentor.id });
  l.players[p.id].plan.log = Array.from({ length: 9 }, () => ["club", 20]);
  await game(x, l, l.players[p.id]);
  await game(x, l, l.players[p.id], { minutes: 14.5 });
  const serialized = JSON.stringify(l);
  const restored = x.checkLeague(JSON.parse(serialized));
  assert.equal(JSON.stringify(restored), serialized);
  assert.equal(restored.schema, old.schema);
  assert.deepEqual(restored.players[p.id].plan, l.players[p.id].plan);
  const copy = structuredClone(x.makeBackup(l, "calendar", 1));
  assert.deepEqual(x.checkLeague(copy.league).players[p.id].plan, l.players[p.id].plan);

  // Use the storage transaction entry points without requiring a browser process.
  const careers = new Map();
  const database = {
    transaction(store) {
      if (Array.isArray(store)) assert.deepEqual(store, ["careers", "backups"]);
      else assert.equal(store, "careers");
      const transaction = {
        // The save now checkpoints a secondary summary in the same transaction.
        objectStore: (name) =>
          name === "backups"
            ? {
                get: () => {
                  const request = {};
                  // The appointment read is consumed by the following summary request.
                  queueMicrotask(() => request.onsuccess?.());
                  return request;
                },
                put: () => ({}),
              }
            : {
                put: (value) => {
                  careers.set(value.id, structuredClone(value));
                  queueMicrotask(() => transaction.oncomplete());
                  return { result: value.id };
                },
                get: (id) => {
                  queueMicrotask(() => transaction.oncomplete());
                  return { result: structuredClone(careers.get(id)) };
                },
              },
      };
      return transaction;
    },
  };
  const indexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        const request = { result: database };
        queueMicrotask(() => request.onsuccess());
        return request;
      },
    },
  });
  t.after(() => {
    if (indexedDB) Object.defineProperty(globalThis, "indexedDB", indexedDB);
    else delete globalThis.indexedDB;
  });
  await x.saveLeague(l);
  assert.deepEqual(await x.loadLeague(l.id), l);
  for (const damage of [
    (p) => {
      p.plan = null;
    },
    (p) => {
      p.plan.where = "junior";
    },
    (p) => {
      p.plan.where = "minors";
    },
    (p) => {
      p.plan.target = 27;
    },
    (p) => {
      p.plan.target = 0.4;
    },
    (p) => {
      p.plan.target = 17.5;
    },
    (p) => {
      p.position = "G";
    },
    (p) => {
      p.plan.log = Array.from({ length: 11 }, () => ["club", 15]);
    },
    (p) => {
      p.plan.log[0][0] = "junior";
    },
    (p) => {
      p.plan.log[0][1] = NaN;
    },
    (p) => {
      p.plan.date = "2026-02-30";
    },
    (p) => {
      p.plan.last.date = "2099-01-01";
    },
    (p) => {
      p.plan.last.played = 11;
    },
    (p) => {
      p.plan.learning = null;
    },
    (p) => {
      p.plan.learning.slot = p.position;
    },
    (p) => {
      p.plan.learning.slot = ["LD", "RD"].includes(p.position) ? "C" : "LD";
    },
    ...[-1, 0.5, 40, "12"].map((games) => (p) => {
      p.plan.learning.games = games;
    }),
    (p) => {
      p.alternate = slot;
    },
    ...[null, "missing", "constructor", 1].map((id) => (p) => {
      p.plan.mentor = id;
    }),
  ]) {
    const bad = JSON.parse(serialized);
    damage(bad.players[p.id]);
    assert.throws(() => x.checkLeague(bad), /development plan is damaged/);
  }
});

test("agenda estimates use the current team's schedule and combine reviews on one date", async () => {
  const x = await load();
  let l = small(x);
  const club = x
    .roster(l, l.user)
    .filter((p) => x.canPlan(l, p) && p.position !== "G")
    .slice(0, 2);
  const farm = own(x, l, "minors");
  const mainDate = l.schedule.filter((g) => ours(l, g))[9].date;
  const farmDate = l.affiliate.schedule.filter((g) => ours(l, g))[9].date;
  l = x.savePlan(l, club[0].id, { where: "club", target: 18 });
  l = x.savePlan(l, farm.id, { where: "minors" });
  const entries = () => x.agenda(l).filter((e) => e.short.startsWith("Plan review"));
  assert.equal(entries().find((e) => e.about.id === club[0].id).date, mainDate);
  assert.equal(entries().find((e) => e.about.id === farm.id).date, farmDate);
  l = x.savePlan(l, club[1].id, { where: "club", target: 18 });
  const combined = entries().find((e) => e.date === mainDate);
  assert.equal(combined.short, "Plan reviews");
  assert.ok(club.every((p) => combined.text.includes(p.name)));
  l.date = l.schedule.filter((g) => ours(l, g)).at(-1).date;
  l.players[club[0].id].plan.log = Array.from({ length: 9 }, () => ["minors", 18]);
  assert.equal(entries().length, 1);
  assert.equal(entries()[0].date, l.date);
  l.phase = "Playoffs";
  assert.equal(entries().length, 0);
});
