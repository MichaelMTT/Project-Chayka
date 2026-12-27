// Does the bench give the ice time a club asks for? Ten games of one club for each setting.
// node scripts/icelab.mjs [clubs] [games]
import { iceShares, minutesOf } from "../src/renderer/engine/minutes.mts";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { labGame } from "./simlab.mjs";

const [clubs, games] = [Number(process.argv[2]) || 8, Number(process.argv[3]) || 10];
const more = { evenStrength: "More", powerPlay: "More", penaltyKill: "More" };
const less = { evenStrength: "Less", powerPlay: "Less", penaltyKill: "Less" };
const heavy = { forwards: [34, 28, 22, 16], defence: [40, 34, 26], powerPlay: 70 };
const cases = {
  "nothing asked": () => ({}),
  "shares only": () => ({ iceTime: heavy }),
  "even shares": () => ({
    iceTime: { forwards: [25, 25, 25, 25], defence: [34, 33, 33], powerPlay: 50 },
  }),
  "a star plays more": (n) => ({ orders: { [n.forwards[0][1]]: more, [n.defence[0][0]]: more } }),
  "two play less": (n) => ({ orders: { [n.forwards[1][0]]: less, [n.defence[1][1]]: less } }),
  "all of it": (n) => ({
    iceTime: heavy,
    orders: {
      [n.forwards[0][1]]: more,
      [n.defence[0][0]]: more,
      [n.forwards[3][0]]: less,
      [n.forwards[2][2]]: more,
    },
  }),
};
for (const [name, ask] of Object.entries(cases)) {
  const gaps = [];
  const steer = [],
    off = [0, 0, 0];
  let worst = [0, ""],
    star = 0;
  for (let c = 0; c < clubs; c++) {
    const base = labGame("league", c * 37 + 5);
    const { iceTime, orders = {} } = ask(base.teams[0].lines);
    if (iceTime) base.teams[0].iceTime = iceTime;
    base.teams[0].instructions = orders;
    base.rules.injuries = false;
    const goal = iceShares(base.teams[0].lines, iceTime, orders);
    const sum = new Map([...goal.keys()].map((id) => [id, 0]));
    const real = { even: 0, powerPlay: 0, penaltyKill: 0 };
    const by = new Map([...goal.keys()].map((id) => [id, [0, 0, 0]]));
    for (let g = 0; g < games; g++) {
      const r = await engine().result({ ...base, seed: 100 * c + g });
      for (const id of sum.keys()) {
        const q = r.final.players[id];
        sum.set(id, sum.get(id) + q.toi);
        const parts = [q.toi - q.ppToi - q.pkToi, q.ppToi, q.pkToi].map((v) => v / 60 / games);
        parts.forEach((v, k) => (by.get(id)[k] += v));
      }
    }
    // Time the club really had: a unit has five skaters on a power play and four when short.
    Object.keys(real).forEach((k, i) => {
      real[k] = [...by.values()].reduce((n, v) => n + v[i], 0) / [5, 5, 4][i];
    });
    for (const [id, s] of goal) {
      const gap = sum.get(id) / games / 60 - minutesOf(s);
      gaps.push(gap);
      const parts = Object.keys(real).map((k, i) => by.get(id)[i] - s[k] * real[k]);
      parts.forEach((v, i) => (off[i] += Math.abs(v)));
      steer.push(parts.reduce((a, v) => a + v, 0));
      if (Math.abs(gap) > Math.abs(worst[0])) worst = [gap, `${minutesOf(s).toFixed(1)} asked`];
    }
    star += sum.get(base.teams[0].lines.forwards[0][1]) / games / 60 / clubs;
  }
  const within = gaps.filter((g) => Math.abs(g) <= 1).length / gaps.length;
  console.log(
    `${name.padEnd(18)} within 1:00 ${(100 * within).toFixed(0)}%, average gap ${(gaps.reduce((a, g) => a + Math.abs(g), 0) / gaps.length).toFixed(2)}, worst ${worst[0].toFixed(2)} (${worst[1]}), first centre ${star.toFixed(1)}. Beside the time there really was: within 1:00 ${((100 * steer.filter((v) => Math.abs(v) <= 1).length) / steer.length).toFixed(0)}%, by situation ${off.map((v) => (v / gaps.length).toFixed(2)).join(" ")}`,
  );
}
