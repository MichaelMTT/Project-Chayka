// A stand-in that only draws scores, scorers, injuries and ice time from ratings. It exists so that
// leaguelab can study contracts, drafts and trades over decades in a minute. It is not registered in
// the app, and nothing about how a game is played may be concluded from it.
import { emptyStats } from "../src/renderer/sim/engine/contract.mts";
import { qualityOf } from "../src/renderer/engine/curve.mts";
import { overallAs } from "../src/renderer/sim/franchise/core.mts";

const lineTime = [19.9, 17.4, 13.9, 10.3],
  pairTime = [23.3, 19.9, 15.9];
export const quickEngine = {
  info: {
    id: "lab-quick",
    name: "Lab stand-in",
    version: "1",
    contract: 2,
    preview: true,
    models: [],
  },
  open() {
    throw Error("This stand-in cannot be watched.");
  },
  async result(setup) {
    let seed = setup.seed >>> 0;
    const roll = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const poisson = (mean) => {
      let n = 0;
      for (let p = roll(), end = Math.exp(-mean); p > end; p *= roll()) n++;
      return n;
    };
    const players = {},
      injuries = [];
    const clubs = setup.teams.map((t) => {
      const by = new Map(t.players.map((p) => [p.id, p]));
      const skaters = [
        ...t.lines.forwards.flatMap((line, i) => line.map((id) => [id, lineTime[i], 1])),
        ...t.lines.defence.flatMap((pair, i) => pair.map((id) => [id, pairTime[i], 0.45])),
      ].map(([id, time, role]) => {
        const p = by.get(id),
          ovr = qualityOf(overallAs(p.ratings, p.position));
        players[id] = { ...emptyStats(), toi: time * 60 };
        if (roll() < 0.0077)
          injuries.push({
            player: id,
            description: "Upper body",
            days: 2 + Math.floor(roll() ** 4 * 110),
          });
        return { id, ovr, time, weight: time * role * Math.exp((ovr - 78) * 0.075) };
      });
      const goalie = by.get(t.lines.goalies[0]);
      players[goalie.id] = { ...emptyStats(), toi: 3600 };
      const strength =
        (skaters.reduce((n, s) => n + s.ovr * s.time, 0) /
          skaters.reduce((n, s) => n + s.time, 0)) *
          0.8 +
        qualityOf(goalie.ratings.goaltending) * 0.2;
      return { skaters, goalie: goalie.id, strength };
    });
    const gap = clubs[0].strength - clubs[1].strength + 0.9;
    const score = [poisson(2.8 * Math.exp(gap * 0.024)), poisson(2.8 * Math.exp(-gap * 0.024))];
    const events = [];
    const goal = (i, period) => {
      const draw = (list) => {
        let n = roll() * list.reduce((m, s) => m + s.weight, 0);
        return list.find((s) => (n -= s.weight) < 0) ?? list[0];
      };
      const used = [draw(clubs[i].skaters)];
      for (let k = 0; k < (roll() < 0.75 ? 2 : 1); k++)
        used.push(draw(clubs[i].skaters.filter((s) => !used.includes(s))));
      players[used[0].id].g++;
      for (const a of used.slice(1)) players[a.id].a++;
      players[clubs[1 - i].goalie].ga++;
      events.push({
        type: "goal",
        side: i ? "away" : "home",
        player: used[0].id,
        assists: used.slice(1).map((s) => s.id),
        period,
        clock: 600,
      });
    };
    [0, 1].forEach((i) => {
      for (let k = 0; k < score[i]; k++) goal(i, 1 + (k % 3));
    });
    let finish = "REG";
    const { playoff, overtime } = setup.rules;
    // Leagues with ties. About half of the overtimes with skaters have a goal, as in the other branch.
    if (score[0] === score[1] && !playoff && overtime && !overtime.shootout)
      if (!overtime.skaters || roll() < 0.5) finish = "TIE";
    if (score[0] === score[1] && finish !== "TIE") {
      const i = Number(roll() > 0.5 + gap * 0.01);
      finish = playoff || (overtime && !overtime.shootout) || roll() < 0.5 ? "OT" : "SO";
      score[i]++;
      if (finish === "OT") goal(i, 4);
    }
    const teams = [28, 28].map((shots, i) => ({ shots: shots + score[i] }));
    clubs.forEach((c, i) => (players[c.goalie].sa += teams[1 - i].shots));
    return {
      matchId: setup.matchId,
      engine: this.info,
      finish,
      score,
      final: { players, teams, byPeriod: [], goalies: clubs.map((c) => c.goalie) },
      events,
      injuries: setup.rules.injuries === false ? [] : injuries,
      suspensions: [],
      stars: [],
    };
  },
};
