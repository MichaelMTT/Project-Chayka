// Disposable recording-storage adapter. Compress only the additional snapshot.
// Keep the exact uncompressed binding and reject oversized/corrupt data.
import { binding, route } from "./transport238.mts";
const prefix = "lab-gzip1:";
const limit = 256 * 1024;
async function transform(bytes, codec) {
  if (bytes.length > limit) throw Error("Oversized input");
  const output = new Blob([bytes]).stream().pipeThrough(codec).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await output.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await output.cancel();
      throw Error("Oversized output");
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
async function check(file) {
  const { binding: stamp, ...raw } = file;
  if (
    raw.engine.version !== route.info.version ||
    raw.engine.id !== route.info.id ||
    !raw.setup.lab ||
    stamp !== (await binding(raw))
  )
    throw Error("Invalid candidate snapshot");
}
export async function pack(file) {
  const copy = structuredClone(file);
  await check(copy);
  const bytes = await transform(
    new TextEncoder().encode(JSON.stringify(copy.setup.lab)),
    new CompressionStream("gzip"),
  );
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  copy.setup.lab = prefix + btoa(binary);
  return copy;
}
export async function restore(file) {
  const copy = structuredClone(file);
  const data = copy.setup.lab;
  if (typeof data !== "string" || !data.startsWith(prefix) || data.length > 2 * limit)
    throw Error("Unsupported codec");
  const bytes = Uint8Array.from(atob(data.slice(prefix.length)), (c) => c.charCodeAt(0));
  copy.setup.lab = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      await transform(bytes, new DecompressionStream("gzip")),
    ),
  );
  await check(copy);
  return copy;
}
