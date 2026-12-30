// Isolated entry for the Electron transaction tests only.
import { build } from "vite";
await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "error",
  build: {
    outDir: "node_modules/guard",
    lib: {
      entry: "tests/validation/guardEntry.mjs",
      formats: ["iife"],
      name: "GuardDemo",
      fileName: () => "fixture.js",
    },
  },
});
