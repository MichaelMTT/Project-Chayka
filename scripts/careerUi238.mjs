import { careerRoute } from "./sprintCareer238.mjs";
import { restore } from "../trials/sprint238/transportCodec238.mjs";
import { route, playback } from "../trials/sprint238/transport238.mts";
import { MatchController } from "../src/renderer/sim/match/controller.mts";
const running = new WeakMap();
const send = (data) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL("../trials/sprint238/transportWorker238.mjs", import.meta.url), {
      type: "module",
    });
    w.onerror = (e) => {
      w.terminate();
      reject(Error(e.message));
    };
    w.onmessage = (e) => {
      w.terminate();
      resolve(e.data);
    };
    w.postMessage(data);
  });
export function session(league) {
  const c = careerRoute(() => league, "linked", send);
  const runner = {
    ...c.runner,
    async open(s, t) {
      running.set(s, c);
      return c.runner.open(s, t);
    },
  };
  return { ...c, runner };
}
export async function watched(l, g, m) {
  const c = running.get(m.setup);
  if (!c) throw Error("Missing career inputs");
  return c.save(l, g, m.setup, m.report);
}
export async function reopenLab(a, options) {
  const v = await playback(await restore(a));
  return MatchController.open(v.engine, v.setup, { ...options, log: v.log });
}
export const isLab = (a) => a.engine?.version === route.info.version;
