import "./transportPin238.mjs";
import { historical } from "./transportLegacy238.mjs";
import { build } from "vite";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import electron from "electron";
const outdir = mkdtempSync(join(tmpdir(), "chayka-transport-"));
writeFileSync(
  join(outdir, "legacy.js"),
  "window.legacy=" + JSON.stringify(process.argv[2] ? await historical(process.argv[2]) : null),
);
for (const [name, file] of Object.entries({
  worker: "scripts/transportWorker238.mjs",
  view: "scripts/transportNative238.jsx",
}))
  await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      outDir: outdir,
      emptyOutDir: false,
      lib: { entry: resolve(file), formats: ["iife"], name, fileName: () => name + ".js" },
    },
  });
writeFileSync(
  join(outdir, "index.html"),
  '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; worker-src &apos;self&apos;; script-src &apos;self&apos;; style-src &apos;unsafe-inline&apos;"><style>canvas{width:720px;height:390px}</style><main></main><script src="legacy.js"></script><script src="view.js"></script>',
);
for (const phase of ["write", "read"]) {
  const r = spawnSync(
    electron,
    [
      "--user-data-dir=" + join(outdir, "profile"),
      resolve("scripts/transportWindow238.cjs"),
      outdir,
      phase,
    ],
    { windowsHide: true, timeout: 135000, stdio: "inherit" },
  );
  if (r.status !== 0) throw Error("Failed " + phase);
}
