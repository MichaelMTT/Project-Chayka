import type { League, Archive } from "../franchise/types.mts";
import type { MatchReport } from "./contract.mts";
import { pooled } from "./pool.mts";
import { careerRoute } from "../../../../candidates/draw204/career.mjs";
import { route, playback } from "../../../../candidates/draw204/transport238.mts";
import { restore } from "../../../../candidates/draw204/transportCodec238.mjs";

// Only the explicit preview uses an additional pool. Bind the worker's
// input digest to its response, never synthesize one from a local copy.
const stamps = new WeakMap<MatchReport, string>();
let pool: ReturnType<typeof pooled> | undefined;
export function previewCareer(league: League) {
  const selected = league.previewEngine;
  if (!selected) throw Error("Missing preview selection");
  return careerRoute(
    () => league,
    selected,
    async (data) => {
      pool ??= pooled(
        route,
        () => new Worker(new URL("./worker.mts", import.meta.url), { type: "module" }),
        undefined,
        (r, before) => {
          if (before) stamps.set(r, before);
        },
      );
      const report = await pool.result(data.setup, data.log);
      const before = stamps.get(report);
      if (!before) throw Error("Preview worker did not verify the setup");
      return { report, before };
    },
  );
}
export async function previewRecording(a: Archive) {
  const packed = "lab" in a.setup && typeof a.setup.lab === "string";
  return playback(packed ? await restore(a) : a);
}
