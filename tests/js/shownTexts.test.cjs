// Texts the game shows use the words of docs/HOCKEY_TERMS.md.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const src = path.resolve(__dirname, "../../src/renderer");

const wrong =
  /\b(match(es|ed)?|fixtures?|defenders?|(goal)?keepers?|squads?|kick-?offs?|half-?time|clean sheets?|the market|transfer window|relegat\w+|titles?|cup final|crowds?|level after|playing time|wages?|kept salary|league table|dressing room|first team)\b/i;
/** Matching an offer sheet is the hockey word. */
const sheet =
  /^Match$|offer sheet|week to match|can match until|Match it by|cap space to match| match for /;
/** Saved in settings, so the value stays. The page may show another name for it. */
const saved = "Full match";
/** Texts in Michael's files that wait for their yes. Take a line out when it is changed, add none. */
const waiting = new Set([
  "sim/engine/liveEngine.mts: Invalid match identity.",
  "sim/engine/liveEngine.mts: The match is closed.",
  "sim/franchise/create.mts: Choose what happens when a game is level after 60 minutes.",
  "sim/franchise/lines.mts: … cannot dress 12 forwards, 6 defenders and 2 goalies.",
  "sim/franchise/market.mts: Chance to win a title",
  "sim/match/MatchCentre.tsx: Match panels",
  "sim/match/MatchCentre.tsx: Match timeline",
]);

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = path.join(dir, e.name);
    // Released engines are frozen, and career is the page of another app.
    if (e.isDirectory()) return /^(frozen|career)$/.test(e.name) ? [] : files(at);
    return /\.(mts|tsx?)$/.test(e.name) ? [at] : [];
  });
}
/** Strings, templates and page texts. Types, imports, class names and single lower-case words are code. */
function texts(node, out = []) {
  if (Array.isArray(node)) for (const n of node) texts(n, out);
  if (!node || typeof node !== "object" || Array.isArray(node)) return out;
  if (/^TS(Type|Literal|Interface|Union)|^Import/.test(node.type)) return out;
  if (node.type === "JSXAttribute" && node.name.name === "className") return out;
  const add = (text, always) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (always || / |^[A-Z]/.test(t)) out.push(t);
  };
  if (node.type === "Literal" && typeof node.value === "string") add(node.value);
  if (node.type === "JSXText") add(node.value, true);
  if (node.type === "TemplateLiteral") add(node.quasis.map((q) => q.value.cooked).join("…"));
  for (const [k, v] of Object.entries(node)) if (k !== "type" && k !== "quasis") texts(v, out);
  return out;
}
test("the game says hockey words, not soccer words", async () => {
  const { parseSync } = await import("vite");
  const found = [];
  let read = 0;
  for (const dir of ["sim", "engine"])
    for (const f of files(path.join(src, dir))) {
      const code = fs.readFileSync(f, "utf8");
      const { program, errors } = parseSync(f.replace(/\.mts$/, ".ts"), code);
      assert.deepEqual(errors, [], f);
      const name = path.relative(src, f).replaceAll("\\", "/");
      for (const t of texts(program)) {
        read++;
        const at = `${name}: ${t}`;
        if (t !== saved && wrong.test(t) && !sheet.test(t) && !waiting.has(at)) found.push(at);
      }
    }
  assert.ok(read > 2000, "the texts were read");
  assert.deepEqual([...new Set(found)], []);
});
