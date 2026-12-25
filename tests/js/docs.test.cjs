// Documents and skills may only name files, scripts and links that exist.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const files = [
  ...fs.readdirSync(root).filter((f) => f.endsWith(".md")),
  ...fs
    .readdirSync(path.join(root, "docs"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => "docs/" + f),
  ...fs.readdirSync(path.join(root, ".claude/skills")).map((f) => `.claude/skills/${f}/SKILL.md`),
];
test("links and paths in the documents exist", () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const missing = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    for (const [, to] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g))
      if (!/^[a-z]+:/.test(to) && !fs.existsSync(path.join(root, path.dirname(f), to)))
        missing.push(`${f}: ${to}`);
    for (const [, to] of text.matchAll(
      /`((?:src|docs|scripts|tests|packaging|\.claude)\/[\w./-]+\.\w+)/g,
    ))
      if (!fs.existsSync(path.join(root, to))) missing.push(`${f}: ${to}`);
    for (const [, name] of text.matchAll(/`npm run ([\w:]+)/g))
      if (!scripts[name]) missing.push(`${f}: npm run ${name}`);
  }
  assert.deepEqual(missing, []);
});
test("the skills for other agents match", () =>
  void execFileSync(process.execPath, ["scripts/sync-skills.mjs", "--check"], { cwd: root }));
test("no document holds a personal path", () => {
  for (const f of files)
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /[A-Z]:\\+Users\\+\w/, f);
});
