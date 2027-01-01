/** Offline only. Reuse the actual command/session adapter in an isolated module instance. */
import { registerHooks } from "node:module";
import { LiveMatch as Baseline } from "../src/renderer/engine/live.mts";

export class LiveMatch extends Baseline {
  openPeriod() {
    // The intermission expires a previous pull. Regular-season OT to shootout
    // is a different path. Leave regulation, active penalties and goalie choice alone.
    if (this.period === 3 || (this.period > 3 && this.setup.rules.playoff)) {
      for (const team of this.teams) if (team.pulled) team.manualNet = false;
    }
    // Stock period setup returns the goalie before deploying the legal units.
    super.openPeriod();
  }
}

export async function candidate() {
  const wrapper = new URL("../src/renderer/sim/engine/liveEngine.mts?s10", import.meta.url).href;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === wrapper && specifier === "../../engine/live.mts")
        return { url: import.meta.url, shortCircuit: true };
      return next(specifier, context);
    },
  });
  try {
    const { liveEngine } = await import(wrapper);
    if (liveEngine.info.version === "0.35.0")
      Object.assign(liveEngine.info, { version: "0.36.0-lab.s10", preview: true });
    if (liveEngine.info.version !== "0.36.0-lab.s10")
      throw Error("Re-pin S10 lab to frozen 0.35.0 before advancing the engine");
    return liveEngine;
  } finally {
    hook.deregister();
  }
}
