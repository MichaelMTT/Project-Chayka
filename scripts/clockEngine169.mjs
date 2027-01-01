// Private versioned entry. Pin the exact historical dependencies. A future
// production fork would have to retain that registry key and its source.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { ClockMatch, version } from "./clockBoundary169.mjs";
import { liveEngine as stock } from "../src/renderer/sim/engine/liveEngine.mts";
export { ClockMatch as LiveMatch };
const pin = "d13567d0cd8415129845a9dabec9feb635affd67ae9bdb2e7f2c28e0dc9a5247";
let ready;
export function clockEngine() {
  return (ready ??= load());
}
export async function load(injected = false) {
  const root = new URL("../src/renderer/engine/", import.meta.url);
  const hash = createHash("sha256");
  for (const file of [
    "live",
    "rules",
    "stableMath",
    "systems",
    "shape",
    "curve",
    "draws",
    "minutes",
    "../sim/engine/contract",
    "../sim/engine/liveEngine",
  ])
    hash
      .update(file)
      .update(readFileSync(new URL(file + ".mts", root), "utf8").replaceAll("\r\n", "\n"));
  if (hash.digest("hex") !== pin || stock.info.version !== "0.35.0")
    throw Error("Clock lab requires pinned 0.35.0");
  const wrapper = new URL(
    "../sim/engine/liveEngine.mts?clock169" + (injected ? "-fixture" : ""),
    root,
  ).href;
  const entry = injected ? new URL("./clockFixture169.mjs", import.meta.url).href : import.meta.url;
  const hook = registerHooks({
    resolve(s, c, next) {
      return c.parentURL === wrapper && s === "../../engine/live.mts"
        ? { url: entry, shortCircuit: true }
        : next(s, c);
    },
  });
  try {
    const { liveEngine } = await import(wrapper);
    if (liveEngine.info === stock.info) throw Error("Lab engine not isolated");
    Object.assign(liveEngine.info, {
      version: injected ? version + ".fixture" : version,
      preview: true,
    });
    return liveEngine;
  } finally {
    hook.deregister();
  }
}
