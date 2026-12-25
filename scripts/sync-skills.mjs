// Writes .agents/skills from .claude/skills, so Codex and other agents find the same skills.
// Edit only .claude/skills. "node scripts/sync-skills.mjs --check" fails when they differ.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const from = ".claude/skills",
  to = ".agents/skills",
  check = process.argv.includes("--check");
const names = readdirSync(from);
const wrong = [];
for (const name of names) {
  const source = readFileSync(`${from}/${name}/SKILL.md`, "utf8").replace(/\r\n/g, "\n");
  const head = source.match(/^---\n[\s\S]*?\n---\n/)?.[0];
  if (!head) throw Error(`${name} has no header.`);
  const text = `${head}\nThis skill is kept in one place. Read \`${from}/${name}/SKILL.md\` from the repository root and follow it.\n`;
  const file = `${to}/${name}/SKILL.md`;
  if (existsSync(file) && readFileSync(file, "utf8").replace(/\r\n/g, "\n") === text) continue;
  wrong.push(name);
  if (check) continue;
  mkdirSync(`${to}/${name}`, { recursive: true });
  writeFileSync(file, text);
}
for (const name of existsSync(to) ? readdirSync(to) : [])
  if (!names.includes(name)) {
    wrong.push(name);
    if (!check) rmSync(`${to}/${name}`, { recursive: true });
  }
if (check && wrong.length) {
  console.error("Run node scripts/sync-skills.mjs. Out of date: " + wrong.join(", "));
  process.exit(1);
}
console.log(`${names.length} skills, ${check ? "in step" : wrong.length + " written"}`);
