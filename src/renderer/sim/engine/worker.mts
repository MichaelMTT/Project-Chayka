import type { MatchSetup, TimedCommand } from "./contract.mts";
import { engine } from "./registry.mts";

self.onmessage = async ({ data }: MessageEvent<{ setup: MatchSetup; log?: TimedCommand[] }>) => {
  try {
    self.postMessage({ report: await engine().result(data.setup, data.log) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
