// Runs the app's real worker file in a real thread, with the browser's names for sending messages.
import { parentPort } from "node:worker_threads";
globalThis.self = { postMessage: (data) => parentPort.postMessage(data) };
await import("../../../src/renderer/sim/engine/worker.mts");
parentPort.on("message", (data) => globalThis.self.onmessage({ data }));
