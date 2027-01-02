// Test only: loads the app's own worker, registry and career code with the keeper candidate standing
// where draw204 is installed. No file of the app changes. First node scripts/keeper238/build.mjs, then
// node --import ./scripts/keeper238/asInstalled.mjs --test tests/js/installedDraw238.test.cjs
import { createRequire, registerHooks, syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
import { build, chosen, parent } from "./build.mjs";

const { version, files } = build(chosen);
const text = (source, url) => ({
  source,
  format: url.endsWith(".mts") ? "module-typescript" : url.endsWith(".cjs") ? "commonjs" : "module",
  shortCircuit: true,
});
let swapped = 0;
registerHooks({
  load(url, context, next) {
    const name = url.match(/\/candidates\/draw204\/([^/?]+)$/)?.[1];
    if (name && files[name]) return (swapped++, text(files[name], url));
    const r = next(url, context);
    // The exact version the app and its tests ask for
    const source = r.source?.toString();
    return source?.includes(parent) && !url.includes("/keeper238/")
      ? { ...r, source: source.replaceAll(parent, version), shortCircuit: true }
      : r;
  },
});
// Hooks belong to one thread. The tests start the app's worker from a line of text, so it loads them first.
const threads = createRequire(import.meta.url)("node:worker_threads");
const { Worker } = threads;
threads.Worker = class extends Worker {
  constructor(code, options) {
    const first = `require(${JSON.stringify(fileURLToPath(import.meta.url))});`;
    super(options?.eval ? first + code : code, options);
  }
};
syncBuiltinESMExports();
process.on("exit", () => {
  if (process.env.KEEPER238)
    console.log("keeper candidate stood in for", swapped, "files", version);
});
