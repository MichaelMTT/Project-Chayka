// Writes the keeper candidate from the frozen draw204 files. Nothing in the game can pick it.
// node scripts/keeper238/build.mjs   trials/keeper238-<k> for each allowed k, and trials/sprint238
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8").replaceAll("\r\n", "\n");
export const parent = "0.36.0-lab.draw204-9c1b65ecd851b8d9";
/** Chosen by choose.mjs, before any gate was played */
export const chosen = 0.4;
/** Grade units for 25 points of quality. The protocol allows these. */
export const allowed = [0.2, 0.25, 0.3, 0.35, 0.4, 0.5];
const names = [
  "career.d.mts",
  "career.mjs",
  "transport238.mts",
  "transportCodec238.d.mts",
  "transportCodec238.mjs",
  "transportWorker238.mjs",
  "tsconfig.json",
  "wrapper.mts",
];
const swap = (s, from, to) => {
  if (s.split(from).length !== 2) throw Error("Anchor " + from);
  return s.replace(from, () => to);
};
export function build(k) {
  let s = read("candidates/draw204/live.mts");
  s = swap(
    s,
    "const NET = 89;",
    `const NET = 89;
/** The quality of a keeper rated 88, the median starter of a generated league. He plays as draw204. */
const USUAL = played({ goaltending: 88 } as PlayerSheet["ratings"], "G").goaltending;`,
  );
  s = swap(
    s,
    "  private plane(a: Attempt,g: Skater,known=true){",
    `  /** The broad goaltending rating in grade units, as net he covers. Stopping a shot reads it only here. */
  private broad238(g: Skater) {
    return ${k} * (g.r("goaltending") - USUAL) / 25;
  }
  private plane(a: Attempt,g: Skater,known=true){`,
  );
  s = swap(
    s,
    "const grade=known ? this.labDelta(g,key)*.30 : 0;",
    "const grade=known ? (this.labDelta(g,key)+this.broad238(g))*.30 : 0;",
  );
  // What he does with a puck he has stopped, with the numbers of 0.35.0
  const after = '75 + (keeper!.r("goaltending") - USUAL) + keeper!.a("smother") * 1.3 - 75';
  s = swap(s, '(75 + keeper!.a("smother") * 1.3 - 75) * 0.003', `(${after}) * 0.003`);
  s = swap(s, '(75 + keeper!.a("smother") * 1.3 - 75) * 0.006', `(${after}) * 0.006`);
  const hash = createHash("sha256")
    .update(s)
    .update(read("scripts/sprintSkills238.mts"))
    .digest("hex")
    .slice(0, 16);
  const version = "0.36.0-lab.keeper1-" + hash;
  const files = { "live.mts": s };
  for (const n of names) files[n] = read("candidates/draw204/" + n).replaceAll(parent, version);
  return { version, files };
}
/** The same files with their own resolver instead of the game's registry */
export function unregistered({ version, files }) {
  const out = { ...files };
  let t = out["transport238.mts"];
  t = swap(
    t,
    'import { installPreview } from "../../src/renderer/sim/engine/registry.mts";\n',
    'export const engineFor = (e: Archive["engine"]): SimulationEngine | undefined =>\n  e.id === info.id && e.version === info.version ? route : released(e);\n',
  );
  t = swap(t, "import { engineFor } from", "import { engineFor as released } from");
  t = swap(t, '"0.35.0" || engineFor(info)', '"0.35.0" || released(info)');
  t = swap(t, "export const route = installPreview(candidate);", "export const route = candidate;");
  out["transport238.mts"] = t;
  out["career.mjs"] = swap(
    out["career.mjs"],
    '"../../src/renderer/sim/engine/registry.mts"',
    '"./transport238.mts"',
  );
  return { version, files: out };
}
export function write(folder, { version, files }) {
  const dir = new URL(folder, root);
  mkdirSync(dir, { recursive: true });
  for (const [n, body] of Object.entries(files)) writeFileSync(new URL(n, dir), body);
  return version;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const k of allowed) console.log(k, write(`trials/keeper238-${k}/`, unregistered(build(k))));
  // Where the existing #238 panel and focused checks look for the engine under test
  console.log("trials/sprint238", write("trials/sprint238/", unregistered(build(chosen))));
}
