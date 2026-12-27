// What happens after a won draw, by the winner's zone. Both clubs play the same faceoff tactics.
// node scripts/faceoffLab.mjs [games] [workers<=8] [--version=0.12.0] [--set=drawAttack:Point shot,...] [--edge=10] [--ace] [--from=0] [--out=file]
// --edge adds to the home centres' faceoffs, --ace gives them the Faceoff ace ability at the top tier.
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { labGame } from "./simlab.mjs";
import { engine as current, engineFor } from "../src/renderer/sim/engine/registry.mts";

const flag = (n) =>
  process.argv
    .find((a) => a.startsWith(`--${n}=`))
    ?.split("=")
    .slice(1)
    .join("=");
const WINDOW = 20;
const zones = ["attack", "neutral", "own"];
const zoneOf = (x) => (x > 25 ? "attack" : x < -25 ? "own" : "neutral");

/** One game: totals after draws, and the final score. */
async function play(engine, n) {
  const s = labGame("league", 1 + n * 17);
  const set = (flag("set") ?? "").split(",").filter(Boolean);
  for (const t of s.teams)
    for (const v of set) {
      const [k, ...rest] = v.split(":");
      t.tactics[k] = rest.join(":");
    }
  for (const p of s.teams[0].players)
    if (p.position === "C") {
      p.ratings.faceoffs = Math.min(99, p.ratings.faceoffs + Number(flag("edge") ?? 0));
      if (process.argv.includes("--ace"))
        p.abilities = [
          ...(p.abilities ?? []).filter((a) => a.key !== "draws").slice(0, 2),
          { key: "draws", tier: 3 },
        ];
    }
  const r = await engine.result(s);
  const out = { goals: r.score[0] + r.score[1], diff: r.score[0] - r.score[1] };
  const add = (k, v = 1) => (out[k] = (out[k] ?? 0) + v);
  const [h, a] = r.final.teams;
  add("fow", h.fow);
  add("draws", h.fow + a.fow);
  add("xg", h.xg + a.xg);
  add("shots", h.shots + a.shots);
  add("xgDiff", h.xg - a.xg);
  for (const e of r.events) if (e.play) add(e.side + "Plays");
  r.events.forEach((e, i) => {
    if (e.type !== "faceoff") return;
    const dir = (e.side === "home" ? 1 : -1) * (e.period % 2 ? 1 : -1);
    const z = zoneOf(e.x * dir);
    add(z);
    let entered = false;
    for (let k = i + 1; k < r.events.length; k++) {
      const f = r.events[k];
      if (f.type === "faceoff" || f.period !== e.period || f.t - e.t > WINDOW) break;
      const own = f.side === e.side;
      if ((f.type === "shot" || f.type === "goal") && f.xg !== undefined) {
        add(z + (own ? " shots for" : " shots against"));
        add(z + (own ? " xg for" : " xg against"), f.xg);
        if (f.type === "goal") add(z + (own ? " goals for" : " goals against"));
      }
      if (f.type === "entry" && own && !entered) {
        entered = true;
        add(z + " entries");
        if (f.outcome !== "dumped") add(z + " carried");
      }
      if (f.type === "entry" && !own) add(z + " entries against");
      if ((f.type === "giveaway" && own) || (f.type === "takeaway" && !own)) add(z + " lost");
      if (f.type === "stoppage" && f.text.startsWith("Icing")) add(z + " icing");
    }
  });
  return out;
}
if (!isMainThread) {
  const v = flag("version");
  const engine = v ? engineFor({ id: "blue-line-live", version: v }) : current();
  parentPort.on("message", async (n) =>
    n === null ? parentPort.close() : parentPort.postMessage(await play(engine, n)),
  );
} else {
  const [games = 400, workers = 8] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const from = Number(flag("from") ?? 0);
  const total = {},
    diffs = [],
    chances = [];
  let sent = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(8, workers) },
      () =>
        new Promise((ok, no) => {
          const w = new Worker(new URL(import.meta.url), {
            argv: process.argv.slice(2),
            workerData,
          });
          const next = () => w.postMessage(sent < games ? from + sent++ : null);
          w.on("message", (r) => {
            diffs.push(r.diff);
            chances.push(r.xgDiff);
            for (const [k, x] of Object.entries(r)) total[k] = (total[k] ?? 0) + x;
            next();
          });
          w.on("error", no);
          w.on("exit", ok);
          next();
        }),
    ),
  );
  const spread = (list) => {
    const m = list.reduce((s, d) => s + d, 0) / games;
    return [m, Math.sqrt(list.reduce((s, d) => s + (d - m) ** 2, 0)) / games];
  };
  const [mean, se] = spread(diffs),
    [xgMean, xgSe] = spread(chances);
  const doc = {
    engine: flag("version") ?? current().info.version,
    set: flag("set") ?? "",
    games,
    from,
    goals: +(total.goals / games).toFixed(3),
    xg: +(total.xg / games).toFixed(3),
    shots: +(total.shots / games).toFixed(2),
    homeDrawsPct: +((100 * total.fow) / total.draws).toFixed(1),
    homeGoalDifference: +mean.toFixed(3),
    standardError: +se.toFixed(3),
    homeXgDifference: +xgMean.toFixed(3),
    xgStandardError: +xgSe.toFixed(3),
    homePlays: +((total.homePlays ?? 0) / games).toFixed(2),
    awayPlays: +((total.awayPlays ?? 0) / games).toFixed(2),
    note: `Per 100 draws won, within ${WINDOW} seconds and before the next draw. xg is times 100 draws.`,
  };
  for (const z of zones) {
    const row = { perGame: +(total[z] / games).toFixed(1) };
    for (const k of Object.keys(total)
      .filter((k) => k.startsWith(z + " "))
      .sort())
      row[k.slice(z.length + 1)] = +((100 * total[k]) / total[z]).toFixed(2);
    doc[z] = row;
  }
  if (flag("out")) writeFileSync(flag("out"), JSON.stringify(doc, null, 1) + "\n");
  console.log(JSON.stringify(doc).replace(/"/g, ""));
}
