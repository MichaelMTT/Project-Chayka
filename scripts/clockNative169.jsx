// Disposable Vite entry for the Electron clock check. Only the harness resolves
// the wrapper to the synthetic fixture.
import React from "react";
import { createRoot } from "react-dom/client";
import { MatchController } from "../src/renderer/sim/match/controller.mts";
import { Rink, defaultView } from "../src/renderer/sim/match/Rink.tsx";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
async function main() {
  const { setup, version } = window.fixture;
  if (liveEngine.info.version !== version) throw Error("wrong fixture version");
  const m = await MatchController.open(liveEngine, setup, { log: [], autoReplay: false });
  await m.advanceTo("end");
  if (!m.finished || m.error) throw Error(m.error || "unfinished");
  const root = createRoot(document.querySelector("main"));
  root.render(React.createElement(Rink, { match: m, view: defaultView }));
  window.seek = async (time) => {
    m.seek(time);
    for (let paint = 0; paint < 3; paint++) await new Promise(requestAnimationFrame);
    if (window.problem) throw Error(window.problem);
    const f = m.tape.frames.find((f) => f.t === m.time),
      s = m.state(),
      canvas = document.querySelector("canvas");
    if (!f || !s || !canvas || !canvas.width) throw Error("unrendered frame");
    const last = m.tape.events.filter((e) => e.t <= m.time).at(-1);
    document.querySelector("header").textContent = [
      "P" + f.period,
      Math.floor(f.clock / 60) + ":" + String(Math.floor(f.clock) % 60).padStart(2, "0"),
      last.score.join("–"),
      s.strength,
      last.text,
    ].join("   ");
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    if (new Set(pixels).size < 16) throw Error("blank rink");
    return {
      period: f.period,
      clock: f.clock,
      activeCount: f.activeCount,
      ids: f.onIce,
      carrier: f.carrier,
      score: last.score,
      strength: s.strength,
      penalties: s.penalties,
      motion: Array.from(f.motion),
      event: last.type,
    };
  };
  window.ready = true;
}
main().catch((e) => (window.problem = e.stack));
