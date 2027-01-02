import React from "react";
import { pack, restore } from "./transportCodec238.mjs";
import { createRoot } from "react-dom/client";
import { Rink, defaultView } from "../src/renderer/sim/match/Rink.tsx";
import { MatchController } from "../src/renderer/sim/match/controller.mts";
import {
  saveLeague,
  loadLeague,
  saveGame,
  loadGame,
} from "../src/renderer/sim/franchise/storage.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { recordWatched, advance, userGame } from "../src/renderer/sim/franchise/season.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { archive, bindRecording, matchesRecording } from "../src/renderer/sim/franchise/replay.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { digest } from "../src/renderer/sim/engine/digest.mts";
import { prepare, route, binding, seal, reader, playback } from "./transport238.mts";
function check(v, msg) {
  if (!v) throw Error(msg);
}
async function write(seed) {
  let l = createLeague({ ...defaultConfig(), seed, clubs: 8, playoffClubs: 4, games: 28 });
  if (seed === 2387003) {
    l = window.legacy.career;
    await saveGame(window.legacy.file);
  }
  if (seed === 2387002) l.schema = 17;
  await saveLeague(l);
  l = await loadLeague(l.id);
  check(l.schema === 18, "migration");
  if (seed === 2387003) {
    const prior = await loadGame(l.id, window.legacy.file.gameId);
    check(
      (await binding(prior)) === (await binding(window.legacy.file)) &&
        (await reader(prior)).info.version === "0.35.0",
      "old archive on load",
    );
  }
  l = (await advance(l, liveEngine, "game")).league;
  const g = userGame(l);
  check(g, "missing date " + l.date);
  const raw = setupFor(l, g);
  const log = [
    { at: 0, side: "home", command: { type: "tactics", tactics: { entry: "Dump and chase" } } },
  ];
  const s = prepare(raw, {
    version: 2,
    players: raw.teams.flatMap((t) =>
      t.players.map((p, i) => ({
        player: p.id,
        skills:
          p.position === "G"
            ? { "goalie.positioning": { kind: "unknown" } }
            : {
                "skater.shotVolume": { kind: "fictional-prior", low: 35, value: 45 + i, high: 85 },
              },
      })),
    ),
  });
  const data = { engine: { id: route.info.id, version: route.info.version }, setup: s, log };
  const w = new Worker("worker.js");
  const response = await new Promise((resolve, reject) => {
    w.onerror = (e) => reject(Error(e.message));
    w.onmessage = (e) => resolve(e.data);
    w.postMessage(data);
  });
  w.terminate();
  check(
    !response.error && response.before === (await binding(data)),
    response.error || "worker snapshot",
  );
  const report = response.report;
  const baseline = await liveEngine.result(raw, log);
  if (route.info.version === "0.36.0-lab.span8-533291db50f32d0c") {
    check(digest(report) === digest(await route.result(file.setup, log)), "span worker parity");
    const control = (kind) =>
      prepare(raw, {
        version: file.setup.lab.vector.version,
        players: raw.teams.flatMap((t) =>
          t.players.map((p) => ({
            player: p.id,
            skills: {
              [p.position === "G" ? "goalie.positioning" : "skater.shotVolume"]:
                kind === "unknown" ? { kind } : { kind, low: 35, value: 50, high: 85 },
            },
          })),
        ),
      });
    check(
      digest(await route.result(control("unknown"), log)) ===
        digest(await route.result(control("fictional-prior"), log)),
      "span neutral",
    );
  } else check(digest(report) === digest(baseline), "neutral");
  const old = archive(l, { ...g, id: g.id + "-control" }, raw, log, baseline);
  await saveGame(old);
  const file = await seal(l, g, s, log, report);
  const played = recordWatched(l, g.id, report, raw);
  bindRecording(played, file);
  await saveLeague(played);
  await saveGame(await pack(file));
  localStorage.setItem(
    String(seed),
    JSON.stringify([l.id, g.id, file.binding, await binding(old)]),
  );
  return [seed, g.id, file.digest, file.setup.lab.vector.players.length];
}
const root = createRoot(document.querySelector("main"));
async function read(seed) {
  const [id, g, stamp, control] = JSON.parse(localStorage.getItem(String(seed)));
  const l = await loadLeague(id);
  if (seed === 2387003) {
    const prior = await loadGame(id, window.legacy.file.gameId);
    check(
      (await binding(prior)) === (await binding(window.legacy.file)) &&
        (await reader(prior)).info.version === "0.35.0",
      "old archive on restart",
    );
  }
  const file = await restore(await loadGame(id, g));
  const old = await loadGame(id, g + "-control");
  check(
    (await binding(old)) === control && (await reader(old)).info.version === "0.35.0",
    "historical",
  );
  check(l.schedule.find((x) => x.id === g)?.result && file.binding === stamp, "missing result");
  check(
    matchesRecording(l, file) && !matchesRecording(l, { ...file, digest: file.digest + "stale" }),
    "saved digest",
  );
  const view = await playback(file);
  const m = await MatchController.open(view.engine, view.setup, {
    log: view.log,
    autoReplay: false,
  });
  check(!("lab" in m.setup), "viewer exposure");
  await m.advanceTo("end");
  check(
    m.finished && digest(m.report) === file.digest && m.engine.version === route.info.version,
    "controller",
  );
  root.render(React.createElement(Rink, { match: m, view: defaultView }));
  const frames = m.tape.frames;
  for (const i of [1, Math.floor(frames.length * 0.55), frames.length - 2, 10]) {
    m.seek(frames[i].t);
    for (let j = 0; j < (i === 1 ? 6 : 3); j++) await new Promise(requestAnimationFrame);
    const c = document.querySelector("canvas");
    console.log("seek", m.time, frames[i].t, c.width, c.height, !!m.shot());
    check(
      m.time === frames[i].t &&
        new Set(c.getContext("2d").getImageData(0, 0, c.width, c.height).data).size > 16,
      "rink",
    );
  }
  return [seed, g, frames.length, file.digest];
}
window.run = async (phase) => {
  const results = [];
  for (const seed of [2387001, 2387002, ...(window.legacy ? [2387003] : [])])
    results.push(await (phase === "write" ? write : read)(seed));
  return results;
};
