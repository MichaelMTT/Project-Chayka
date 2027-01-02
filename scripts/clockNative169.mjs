import { build } from "vite";
import { setupOf } from "./realism-moments-169.mjs";
import { load } from "./clockEngine169.mjs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import electron from "electron";
const outDir = mkdtempSync(join(tmpdir(), "chayka-clock-"));
const setup = setupOf("base", 871000),
  engine = await load(true),
  session = await engine.open(setup, []);
const b = await session.advance(Infinity),
  version = engine.info.version;
const end = b.events.find((x) => x.period === 2 && x.type === "period-end").t;
const draw = b.events.find((x) => x.period === 3 && x.type === "faceoff").t;
const checks = [end - 1, end, end + 0.1, draw, draw + 1, end].map((t) => {
  t = Math.round(t * 10) / 10;
  const f = b.frames.find((x) => x.t === t);
  const s = b.states.filter((x) => x.t <= t).at(-1);
  return {
    time: t,
    expected: {
      period: f.period,
      clock: f.clock,
      activeCount: f.activeCount,
      ids: f.onIce,
      carrier: f.carrier,
      score: b.events.filter((e) => e.t <= t).at(-1).score,
      strength: s.strength,
      penalties: s.penalties,
      motion: Array.from(f.motion),
      event: b.events.filter((e) => e.t <= t).at(-1).type,
    },
  };
});
session.close();
console.log(outDir);
await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "error",
  publicDir: false,
  plugins: [
    {
      name: "lab",
      enforce: "pre",
      transform(src, id) {
        if (id.endsWith("/sim/engine/liveEngine.mts"))
          return src
            .replace("../../engine/live.mts", "../../../../scripts/clockFixture169.mjs")
            .replace('"0.35.0"', JSON.stringify(version))
            .replace("preview: false", "preview: true");
      },
    },
  ],
  build: {
    outDir,
    emptyOutDir: false,
    lib: {
      entry: resolve("scripts/clockNative169.jsx"),
      formats: ["iife"],
      name: "lab",
      fileName: () => "clock.js",
    },
  },
});
writeFileSync(
  join(outDir, "fixture.js"),
  "window.onerror=(msg)=>window.problem=String(msg);window.fixture=" +
    JSON.stringify({ setup, version }),
);
writeFileSync(join(outDir, "checks.json"), JSON.stringify(checks));
writeFileSync(
  join(outDir, "index.html"),
  '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;self&apos;; style-src &apos;unsafe-inline&apos;"><style>body{background:#122034;color:white;font:22px Arial}canvas{width:1150px;height:620px}header{margin:18px;white-space:pre}</style><header></header><main></main><script src="fixture.js"></script><script src="clock.js"></script>',
);
const r = spawnSync(
  electron,
  ["--user-data-dir=" + join(outDir, "profile"), resolve("scripts/clockWindow169.cjs"), outDir],
  { stdio: "inherit", timeout: 90000, windowsHide: true },
);
if (r.status !== 0) throw Error("Clock viewer failed " + r.status);
