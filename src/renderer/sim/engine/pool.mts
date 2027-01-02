import type { MatchReport, MatchSetup, SimulationEngine, TimedCommand } from "./contract.mts";

type Job = {
  setup: MatchSetup;
  log?: TimedCommand[];
  done: (r: MatchReport) => void;
  fail: (e: Error) => void;
};
/**
 * Runs result-only games in background workers, so long simulations are quick and the page stays
 * usable. Watched games still run on the page. Without workers it uses the engine directly.
 */
export function pooled(
  engine: SimulationEngine,
  make: () => Worker,
  size = Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)),
  receipt?: (report: MatchReport, before?: string) => void,
): SimulationEngine {
  const free: Worker[] = [],
    queue: Job[] = [];
  let made = 0,
    broken = false;
  const direct = ({ setup, log, done, fail }: Job) =>
    void engine.result(setup, log).then(done, fail);
  function run() {
    while (queue.length) {
      if (broken) {
        direct(queue.shift()!);
        continue;
      }
      let w = free.pop();
      if (!w) {
        if (made >= size) return;
        try {
          w = make();
          made++;
        } catch {
          broken = true;
          continue;
        }
      }
      const worker = w,
        job = queue.shift()!;
      worker.onmessage = ({
        data,
      }: MessageEvent<{ report?: MatchReport; error?: string; before?: string }>) => {
        free.push(worker);
        if (data.report) {
          receipt?.(data.report, data.before);
          job.done(data.report);
        } else job.fail(Error(data.error));
        run();
      };
      // The worker file itself could not run. The game is not lost.
      worker.onerror = () => {
        broken = true;
        worker.terminate();
        direct(job);
        run();
      };
      const { id, version } = engine.info;
      worker.postMessage({ engine: { id, version }, setup: job.setup, log: job.log });
    }
  }
  return {
    info: engine.info,
    open: (setup, log) => engine.open(setup, log),
    result: (setup, log) =>
      new Promise((done, fail) => {
        queue.push({ setup, log, done, fail });
        run();
      }),
  };
}
