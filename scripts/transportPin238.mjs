import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const base = new URL("../src/renderer/engine/live.mts", import.meta.url);
const pin = "d13567d0cd8415129845a9dabec9feb635affd67ae9bdb2e7f2c28e0dc9a5247";
{
  const hash = createHash("sha256");
  for (const path of [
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
  ]) {
    hash
      .update(path)
      .update(readFileSync(new URL(path + ".mts", base), "utf8").replaceAll("\r\n", "\n"));
  }
  if (hash.digest("hex") !== pin) throw Error("Re-pin 0.35 dependencies");
}
