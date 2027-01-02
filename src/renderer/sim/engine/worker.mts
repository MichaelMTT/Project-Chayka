import type { EngineInfo, MatchSetup, TimedCommand } from "./contract.mts";
import { engineFor } from "./registry.mts";

import { isDraw } from "./drawPreview.mts";
import { job } from "../../../../candidates/draw204/transport238.mts";
type Job = { engine: Pick<EngineInfo, "id" | "version">; setup: MatchSetup; log?: TimedCommand[] };
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if (isDraw(data.engine)) {
      self.postMessage(await job({ ...data, log: data.log ?? [] }));
      return;
    }
    const engine = engineFor(data.engine);
    if (!engine) throw Error(`${data.engine.id} ${data.engine.version} is not in this build.`);
    self.postMessage({ report: await engine.result(data.setup, data.log) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
