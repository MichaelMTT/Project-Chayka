import { build } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { newCareer, simulate } from "../src/renderer/career/standalone.mts";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const c = newCareer("nor", 123),
  fixture = c.fixtures[0];
const html = await readFile("dist/Blue Line Match.html", "utf8");
const js = html.match(/<script>([\s\S]+)<\/script>/)[1];
assert(html.includes(createHash("sha256").update(js).digest("base64")));
assert(!html.includes("<script src="));
for (const [file, component, props] of [
  ["Career", "Standalone", {}],
  ["Spectator", "Spectator", { career: c, fixture, match: simulate(c, fixture) }],
]) {
  const out = "dist/check/" + file;
  await build({
    configFile: false,
    logLevel: "error",
    build: {
      ssr: "src/renderer/career/" + file + ".tsx",
      outDir: out,
      rollupOptions: { output: { entryFileNames: "render.mjs" } },
    },
  });
  const mod = await import("../" + out + "/render.mjs");
  const render = () => renderToStaticMarkup(createElement(mod[component], props));
  globalThis.localStorage = { getItem: () => null };
  if (file === "Career") {
    assert.match(render(), /Start career/);
    globalThis.localStorage = { getItem: () => JSON.stringify(c) };
    assert.match(render(), /Watch match/);
  } else {
    const screen = render();
    for (const text of [
      "<canvas",
      "Play match",
      "20:00",
      "Shots on goal",
      "Box score",
      "Full game",
      "Chances",
      "Goals",
      "Player names",
      "Skip to result",
    ])
      assert(screen.includes(text), text);
  }
  console.log(file, "rendered");
}
