const test = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

test("#200 event cards announce team names and throw hats only for a live third goal", async (t) => {
  const { createServer } = await import("vite");
  const { labGame } = await import("../../scripts/simlab.mjs");
  const vite = await createServer({
    root: resolve(__dirname, "../.."),
    configFile: false,
    envDir: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { EventCard } = await vite.ssrLoadModule("/src/renderer/sim/match/EventCard.tsx");
  const setup = labGame("league", 1);
  const [home, away] = setup.teams;
  assert.notEqual(home.name, away.name);
  const goal = (id) => ({
    id,
    type: "goal",
    t: id,
    side: "away",
    player: away.players[0].id,
    period: 1,
    clock: 1200 - id,
  });
  const goals = [1, 2, 3, 4].map(goal);
  const third = goals[2];
  const fourth = goals[3];
  const html = (events, match) =>
    renderToStaticMarkup(
      createElement(EventCard, { events, setup, match: { speed: 1, seen: match.time, ...match } }),
    );
  const live = html(goals.slice(0, 3), { time: 3, goal: { event: third } });
  assert.match(live, /role="status"/);
  assert.match(live, /class="ev-caps"/);
  assert.ok(live.includes(`<span class="sr-only">${away.name}. </span>`), live);

  for (const match of [
    { time: 3, replay: { event: third, speed: 1 } },
    { time: 3, recorded: true, goal: { event: third } },
  ]) {
    const card = html(goals.slice(0, 3), match);
    assert.match(card, />Hat trick</);
    assert.doesNotMatch(card, /class="ev-caps"|role="status"|data-live/);
  }
  assert.equal(html(goals.slice(0, 3), { time: 3 }), "");
  const fourthCard = html(goals, { time: 4, goal: { event: fourth } });
  assert.match(fourthCard, />4 goals tonight</);
  assert.doesNotMatch(fourthCard, /class="ev-caps"/);

  const penalty = (id, side, team) => ({
    ...goal(id),
    type: "penalty",
    t: 50,
    side,
    player: team.players[0].id,
    infraction: "Roughing",
    minutes: 2,
  });
  const scoring = (assists) => {
    const event = { ...goal(1), assists };
    return html([event], { time: 1, goal: { event } });
  };
  const [scorer, second, first] = away.players;
  const both = scoring([first.id, second.id]);
  assert.ok(both.indexOf(first.name) < both.indexOf("Primary assist"));
  assert.ok(both.indexOf("Primary assist") < both.indexOf(second.name));
  assert.ok(both.indexOf(second.name) < both.indexOf("Secondary assist"));
  assert.match(scoring([first.id]), /Primary assist/);
  assert.doesNotMatch(scoring([first.id]), /Secondary assist/);
  assert.match(scoring([]), /Unassisted/);
  assert.match(scoring(undefined), /Assists unavailable/);
  for (const bad of ["missing", home.players[0].id, scorer.id]) {
    const card = scoring([bad, second.id]);
    assert.match(card, /Primary assist unavailable/);
    assert.match(card, /Secondary assist/);
    assert.ok(card.includes(second.name));
  }
  assert.match(scoring([first.id, first.id]), /Secondary assist unavailable/);
  const call = (other, infraction = "Roughing") => ({
    ...penalty(5, "away", away),
    other,
    infraction,
  });
  const drawn = html([call(home.players[0].id)], { time: 50 });
  assert.match(drawn, /Drawn by:/);
  assert.ok(drawn.includes(home.players[0].name));
  for (const event of [
    call("missing"),
    call(undefined),
    call(second.id),
    call(home.players[0].id, "Fighting"),
  ])
    assert.doesNotMatch(html([event], { time: 50 }), /Drawn by:/);
  assert.doesNotMatch(
    html([call(home.players[0].id), penalty(6, "home", home)], { time: 50 }),
    /Drawn by:/,
  );
  const pair = html([penalty(5, "away", away), penalty(6, "home", home)], { time: 50 });
  assert.match(pair, />Penalties</);
  for (const team of [home, away]) {
    const label = `<span class="sr-only">${team.name}. </span>`;
    assert.equal(pair.split(label).length - 1, 1, pair);
  }

  for (const [side, team, opponent] of [
    ["home", home, away],
    ["away", away, home],
  ]) {
    const play = { ...goal(10), side, player: team.players[0].id };
    for (const [kind, details] of [
      ["penalty", { type: "penalty", minutes: 2, infraction: "Hooking" }],
      ["save", { type: "shot", outcome: "saved", xg: 0.2, other: opponent.players[0].id }],
      ["injury", { type: "injury", text: "Player leaves. Upper body injury." }],
      ["goalie", { type: "goalie-change", text: "Goalie comes in to play goal." }],
      ["pulled", { type: "goalie-change", text: "Goalie leaves for an extra attacker." }],
      ["shootout", { type: "shootout", outcome: "goal" }],
      ["shootout", { type: "shootout", outcome: "saved" }],
      ["goal", {}],
      ["hat-trick", {}],
    ]) {
      const event = { ...play, ...details };
      const events =
        kind === "hat-trick"
          ? [{ ...play, id: 1, t: 1 }, { ...play, id: 2, t: 2 }, event]
          : [event];
      const at = { time: event.t, goal: event.type === "goal" ? { event } : null };
      const subject = kind === "save" ? opponent : team;
      const check = (card) => {
        assert.ok(card.includes('data-kind="' + kind + '"'), kind);
        assert.ok(card.includes(subject.name + ". "), kind);
        assert.ok(card.includes('class="ev-shot"'), kind);
        if (kind === "shootout")
          assert.ok(card.includes(details.outcome === "goal" ? ">Scores<" : ">No goal<"));
      };
      const fresh = html(events, at);
      check(fresh);
      assert.match(fresh, /role="status"/);
      for (const state of [
        { ...at, recorded: true },
        { ...at, seen: 20 },
        { time: 10, replay: { event, speed: 1 } },
      ]) {
        const reviewed = html(events, state);
        check(reviewed);
        assert.doesNotMatch(reviewed, /role="status"|data-live|ev-caps/);
      }
      assert.equal(html(events.slice(0, -1), { time: 9, replay: { event, speed: 1 } }), "");
    }
  }
});
