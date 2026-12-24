import { build } from "vite";
import { writeFile, mkdir } from "node:fs/promises";
import { Script } from "node:vm";
import { createHash } from "node:crypto";
const result = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/renderer/career/entry.tsx",
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
const chunks = result.output.filter((x) => x.type === "chunk");
const css = result.output.find((x) => x.fileName.endsWith(".css"))?.source;
if (chunks.length !== 1 || !css || result.output.length !== 2)
  throw Error("Unexpected offline assets");
const js = chunks[0].code.replace(/<\/script/gi, "<\\/script").replace(/\r\n/g, "\n");
new Script(js);
const hash = createHash("sha256").update(js).digest("base64");
await mkdir("dist", { recursive: true });
await writeFile(
  "dist/Blue Line Match.html",
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; font-src data:; style-src \'unsafe-inline\'; script-src \'sha256-' +
    hash +
    "'\"><title>Blue Line | Match Centre</title><style>" +
    css +
    '</style></head><body style="margin:0"><div id="root"></div><script>' +
    js +
    "</script></body></html>",
);
