// Read-only. Never assigns, closes, merges or pushes work.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const rows = readFileSync("docs/QUEUE.md", "utf8")
  .split(/\r?\n/)
  .filter((line) => line.startsWith("| ["));
const tasks = new Map();
for (const row of rows) {
  const [, link, batch, needs] = row.split("|").map((s) => s.trim());
  const [, id, url] =
    link.match(/^\[#(\d+)\]\(https:\/\/github.com\/MichaelMTT\/Project-Chayka\/issues\/(\d+)\)$/) ??
    [];
  assert(id && id === url && !tasks.has(id) && batch, "Bad queue row: " + row);
  const deps = needs === "-" ? [] : needs.split(", ");
  for (const dep of deps)
    assert(tasks.has(dep), "Missing or out of order prerequisite " + dep + " for " + id);
  tasks.set(id, { batch, deps });
}
assert(tasks.size, "Empty queue");
if (process.argv.includes("--check")) {
  console.log(tasks.size + " queue entries validated");
} else {
  const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" });
  const read = (type, fields) =>
    JSON.parse(
      run(
        "gh",
        type,
        "list",
        "--repo",
        "MichaelMTT/Project-Chayka",
        "--limit",
        "500",
        "--state",
        type === "issue" ? "all" : "open",
        "--json",
        fields,
      ),
    );
  const issues = new Map(
    read("issue", "number,title,state,assignees").map((i) => [String(i.number), i]),
  );
  const prs = read("pr", "number,title,headRefName,closingIssuesReferences");
  const commits = run("git", "log", "origin/main..HEAD", "--format=%s");
  for (const [id, { batch, deps }] of tasks) {
    const issue = issues.get(id);
    assert(issue, "Missing issue #" + id + " in GitHub results");
    if (issue.state === "CLOSED") continue;
    const pending = deps.filter((d) => issues.get(d).state !== "CLOSED");
    const pr = prs.find((p) => p.closingIssuesReferences.some((i) => String(i.number) === id));
    const state = pr
      ? "PR #" + pr.number
      : commits.split("\n").some((s) => s.startsWith("#" + id + " "))
        ? "committed locally"
        : issue.assignees.length
          ? "assigned " + issue.assignees.map((a) => a.login).join(",")
          : batch === "Hold"
            ? "held"
            : pending.length
              ? "wait for " + pending.join(", ")
              : "candidate";
    console.log([batch, "#" + id, state, issue.title].join(" | "));
  }
  for (const p of prs)
    console.log("Review overlap: #" + p.number + " " + p.headRefName + " " + p.title);
}
