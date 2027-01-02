// Writes the parked shootout trial from the frozen draw204 files and shootout.mts, into trials/,
// which is not committed. It is not registered: the game, its worker and its registry cannot pick it.
// node scripts/shootout238/build.mjs   trials/shootout238-<degrees>, one for each allowed spread
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8").replaceAll("\r\n", "\n");
const base = "0.36.0-lab.draw204-9c1b65ecd851b8d9";
/** Spreads of an average shot the protocol allows, in degrees. None passed. */
export const spreads = [2, 2.5, 3, 3.5, 4];
const files = [
  "transport238.mts",
  "transportCodec238.d.mts",
  "transportCodec238.mjs",
  "transportWorker238.mjs",
  "tsconfig.json",
  "wrapper.mts",
];
const swap = (s, from, to, count = 1) => {
  if (s.split(from).length !== count + 1) throw Error("Anchor " + from);
  return s.replaceAll(from, () => to);
};
export function build(degrees) {
  let s = read("candidates/draw204/live.mts");
  const a = s.indexOf("  // Shootout\n"),
    b = s.indexOf("  // Output\n");
  if (a < 0 || b < a) throw Error("Shootout section");
  s = s.slice(0, a) + read("scripts/shootout238/shootout.mts") + "\n" + s.slice(b);
  s = swap(
    s,
    "const NET = 89;",
    `const NET = 89;\n/** Spread of an average shootout shot, feet a foot of distance: tan ${degrees} degrees */\nconst SPREAD = ${Math.tan((degrees * Math.PI) / 180).toFixed(6)};`,
  );
  s = swap(
    s,
    "  private so = {\n    round: 0,",
    '  private so = {\n    /** Club that shoots first */\n    first: 0,\n    taken: [0, 0],\n    draws: [] as number[],\n    deke: false,\n    cut: 1,\n    shot: null as Attempt | null,\n    miss: "",\n    round: 0,',
  );
  s = swap(
    s,
    "    at: { x: 0, y: 0 },\n    to: { x: 0, y: 0 },\n    type:",
    "    at: { x: 0, y: 0 },\n    type:",
  );
  // Shared with ordinary play, where each of these three is unchanged.
  s = swap(s, 'this.labDelta(g,"tracking")', "this.track238(g)", 3);
  s = swap(
    s,
    "  private delay(a: Attempt,g: Skater){",
    `  /** In a shootout the broad rating is read here, once. Play leaves it out. */
  private track238(g: Skater) {
    const k=this.labDelta(g,"tracking");
    return this.phase==="shootout" ? clamp(k+(g.r("goaltending")-75)/25,-1,1) : k;
  }
  private delay(a: Attempt,g: Skater){`,
  );
  s = swap(
    s,
    'const lead=f?.kind==="pass" ? .21 : 0;',
    'const lead=f?.kind==="pass" ? .21 : this.phase==="shootout" ? -.08*(1-.4*this.track238(g)) : 0;',
  );
  s = swap(
    s,
    'if (this.phase === "play" && this.clock >= 0 && !p.goalie && !this.leaving.has(p)\n        && p.down <= this.tick && Math.abs(x) <= 60 && Math.abs(y) <= 30',
    'const solo = this.phase === "shootout" && this.so.step === 1;\n    if ((this.phase === "play" || solo) && this.clock >= 0 && !p.goalie && !this.leaving.has(p)\n        && p.down <= this.tick && (solo || Math.abs(x) <= 60) && Math.abs(y) <= 30',
  );
  const hash = createHash("sha256")
    .update(s)
    .update(read("scripts/sprintSkills238.mts"))
    .digest("hex")
    .slice(0, 16);
  const version = "0.36.0-lab.shootout1-" + hash;
  const out = { "live.mts": s };
  for (const name of files)
    out[name] = read("candidates/draw204/" + name).replaceAll(base, version);
  out["wrapper.mts"] = swap(
    out["wrapper.mts"],
    "  const { overtime } = setup.rules;\n",
    '  const { overtime } = setup.rules,\n    { shootoutFirst } = setup.rules as { shootoutFirst?: string };\n  if (shootoutFirst !== undefined && shootoutFirst !== "home" && shootoutFirst !== "away")\n    throw Error("Invalid shootout order.");\n',
  );
  // A private resolver instead of the game's registry.
  let t = out["transport238.mts"];
  t = swap(
    t,
    'import { installPreview } from "../../src/renderer/sim/engine/registry.mts";\n',
    'const engineFor = (e: Archive["engine"]): SimulationEngine | undefined =>\n  e.id === info.id && e.version === info.version ? route : released(e);\n',
  );
  t = swap(t, "import { engineFor } from", "import { engineFor as released } from");
  t = swap(t, '"0.35.0" || engineFor(info)', '"0.35.0" || released(info)');
  t = swap(t, "export const route = installPreview(candidate);", "export const route = candidate;");
  out["transport238.mts"] = t;
  return { version, files: out };
}
export function write(degrees) {
  const { version, files: out } = build(degrees);
  const dir = new URL(`trials/shootout238-${degrees}/`, root);
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(out)) writeFileSync(new URL(name, dir), body);
  return version;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const d of spreads) console.log(d, write(d));
