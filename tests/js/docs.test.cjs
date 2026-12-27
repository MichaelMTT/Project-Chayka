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

test("documents use hockey words, not soccer words", () => {
  // Quotes of the list itself and of a web address are left out. See docs/HOCKEY_TERMS.md.
  const soccer =
    /\b(defenders?|squads?|fixtures?|kick-?offs?|half-?time|goalkeepers?|clean sheets?|matchday|relegat\w+|transfer window|league table|dressing room|midfield\w*|strikers?|first team|youth academy|newgens?)\b/i;
  const found = [];
  for (const f of files.filter((f) => !/HOCKEY_TERMS|CHANGELOG|SKILL/.test(f)))
    fs.readFileSync(path.join(root, f), "utf8")
      .replace(/```[\s\S]*?```/g, (code) => code.replace(/[^\n]/g, ""))
      .split("\n")
      .forEach((line, i) => {
        const word = line.replace(/`[^`]*`|\]\([^)]*\)/g, "").match(soccer);
        // The sessions that remove such a word have to name it.
        if (word && !/J18/.test(line)) found.push(`${f}:${i + 1}: ${word[0]}`);
      });
  assert.deepEqual(found, []);
});
