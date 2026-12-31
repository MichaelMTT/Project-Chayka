// Says whether this checkout can be published, and what it would break.
// node scripts/release-check.mjs [--quick] [--level=beta|final|minor|major] [--write]
//   --quick  leaves out the tests, the build and the smoke test. Pull requests run them on their own.
//   --write  sets the version in package.json and writes release/notes.md. Only the publish job does.
import nativeUpdates from "../src/main/chayka-github.cjs";
import updater from "../src/main/chayka-files.cjs";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Inside the project, so programs in it find node_modules. Ignored by Git.
const temp = path.join(root, ".release-check");

const parts = (tag) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(tag);
  // A final version comes after its betas.
  return m && [+m[1], +m[2], +m[3], m[4] ? +m[4] : Infinity];
};
export const newestFirst = (tags) =>
  tags.filter(parts).sort((a, b) => {
    const [x, y] = [parts(a), parts(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i < 0 ? 0 : y[i] - x[i];
  });
/** The number is given when something is published, so nobody has to reserve one. */
export function nextVersion(last, level = "beta") {
  const [a, b, c, beta] = parts(last);
  if (level === "final") return beta === Infinity ? `${a}.${b}.${c + 1}` : `${a}.${b}.${c}`;
  if (level === "major") return `${a + 1}.0.0`;
  if (level === "minor") return `${a}.${b + 1}.0-beta.1`;
  if (level !== "beta")
    throw Error("Choose beta, final or minor, or major for a stable milestone.");
  return beta === Infinity ? `${a}.${b}.${c + 1}-beta.1` : `${a}.${b}.${c}-beta.${beta + 1}`;
}
export const digest = (r) => JSON.stringify([r.final.teams, r.events.length, r.events.at(-1)]);

const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
const ours = (tag) => {
  try {
    return JSON.parse(git("show", tag + ":package.json")).name === "project-chayka";
  } catch {
    return false;
  }
};
const run = (file, args, cwd = root) =>
  new Promise((done) =>
    execFile(file, args, { cwd, encoding: "utf8", maxBuffer: 1e8 }, (error, out, err) =>
      done({ ok: !error, text: out + err }),
    ),
  );
const node = (args, cwd) => run(process.execPath, args, cwd);
const load = (dir, file) => import(pathToFileURL(path.join(dir, "src/renderer/sim", file)).href);
function checkout(name, commit) {
  const dir = path.join(temp, name);
  git("worktree", "add", "--quiet", "--detach", "--force", dir, commit);
  return dir;
}
function clean() {
  if (!existsSync(temp)) return;
  for (const f of readdirSync(temp)) {
    try {
      git("worktree", "remove", "--force", path.join(temp, f));
    } catch {
      // Not a worktree any more
    }
  }
  rmSync(temp, { recursive: true, force: true });
  git("worktree", "prune");
}

/** Five weeks, with the assistant looking after the user's roster */
async function weeks(x, l) {
  for (let i = 0; i < 5; i++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, x.engine(), "week")).league;
  }
  return l;
}
/** A career of an earlier release has to open here and go on. */
async function oldCareer(dir, tag) {
  const old = Object.assign(
    {},
    ...(await Promise.all(
      ["franchise/create.mts", "franchise/season.mts", "engine/registry.mts"].map((f) =>
        load(dir, f),
      ),
    )),
  );
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["franchise/storage.mts", "franchise/season.mts", "engine/registry.mts"].map((f) =>
        load(root, f),
      ),
    )),
  );
  const config = { ...old.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 11 };
  let l = old.createLeague(config);
  l = await weeks(old, l);
  const players = Object.keys(l.players).length;
  const played = l.schedule.filter((g) => g.result).length;
  const opened = x.checkLeague(JSON.parse(JSON.stringify(l)));
  if (Object.keys(opened.players).length !== players) throw Error("Players are missing.");
  const next = await weeks(x, opened);
  const now = next.schedule.filter((g) => g.result).length;
  if (now <= played) throw Error("No games were played after opening it.");
  x.checkLeague(JSON.parse(JSON.stringify(next)));
  return `a ${tag} career opens and plays on, ${played} to ${now} games`;
}
/** A changed engine needs a new version, and the released one has to stay to replay its games. */
async function engines(dir, tag) {
  const [was, now, lab] = await Promise.all([
    load(dir, "engine/registry.mts"),
    load(root, "engine/registry.mts"),
    // The games come from the release. It does not know choices that were added since.
    import(pathToFileURL(path.join(dir, "scripts/simlab.mjs")).href),
  ]);
  const before = was.engine(),
    current = now.engine(),
    kept = now.engineFor(before.info);
  const { version } = before.info;
  if (!kept) throw Error(`Engine ${version} of ${tag} is gone. Its recorded games cannot open.`);
  for (const seed of [1, 18, 35]) {
    const setup = lab.labGame("league", seed);
    const [a, b] = await Promise.all([before, kept].map((e) => e.result(structuredClone(setup))));
    if (digest(a) !== digest(b))
      throw Error(
        kept === current
          ? `The engine plays differently but is still ${version}. Freeze ${version} and give the new one its own number.`
          : `The frozen engine ${version} no longer plays as it did in ${tag}.`,
      );
  }
  return kept === current ? `engine ${version} unchanged` : `${version} to ${current.info.version}`;
}
/** Tries this work together with every other open pull request. */
async function others(report) {
  const mine = process.env.GITHUB_HEAD_REF || git("branch", "--show-current");
  const r = await run("gh", [
    "pr",
    "list",
    "--state=open",
    "--limit=20",
    "--json=number,title,headRefName,headRefOid,isDraft",
  ]);
  if (!r.ok) return report("warn", "Open pull requests", "could not be read. Is gh signed in?");
  const list = JSON.parse(r.text).filter((p) => p.headRefName !== mine);
  if (!list.length) return report("ok", "Open pull requests", "no other one");
  for (const p of list) {
    const name = `Together with "${p.title}"`;
    let tree;
    try {
      if (git("merge-base", "HEAD", p.headRefOid) === p.headRefOid) continue;
      tree = git("merge-tree", "--write-tree", "HEAD", p.headRefOid).split("\n")[0];
    } catch (e) {
      const files = [...String(e.stdout).matchAll(/^CONFLICT .* in (.+)$/gm)].map((m) => m[1]);
      report("warn", name, "conflicts in " + (files.join(", ") || "unknown files"));
      continue;
    }
    const who = ["-c", "user.name=release-check", "-c", "user.email=none"];
    const dir = checkout(
      "pr-" + p.number,
      git(...who, "commit-tree", tree, "-p", "HEAD", "-m", "x"),
    );
    const bad = await suite(dir);
    report(bad.length ? "warn" : "ok", name, bad.join("; ") || "types and tests pass");
  }
}
async function suite(dir) {
  const files = readdirSync(path.join(dir, "tests/js")).filter((f) => f.endsWith(".test.cjs"));
  const groups = [0, 1, 2].map((g) =>
    files.filter((_, i) => i % 3 === g).map((f) => "tests/js/" + f),
  );
  const results = await Promise.all([
    node([path.join(root, "node_modules/typescript/bin/tsc")], dir),
    ...groups.map((g) => node(["--test", "--test-reporter=tap", ...g], dir)),
  ]);
  return results.flatMap((r, i) =>
    r.ok
      ? []
      : i
        ? (r.text.match(/^not ok .*$/gm)?.slice(0, 5) ?? [
            "Test process failed: " + r.text.slice(-300),
          ])
        : ["types: " + r.text.trim().split("\n")[0]],
  );
}

async function main() {
  const flag = (n) => process.argv.some((a) => a === "--" + n);
  const level = process.argv.find((a) => a.startsWith("--level="))?.slice(8) ?? "beta";
  const quick = flag("quick");
  let failed = 0;
  const report = (state, name, text) => {
    failed += Number(state === "FAIL");
    console.log(`${state.padEnd(4)}  ${name}: ${text}`);
  };
  const attempt = async (name, work) => {
    try {
      report("ok", name, await work());
    } catch (e) {
      report("FAIL", name, e.message.split("\n")[0]);
    }
  };
  clean();
  try {
    await run("git", ["fetch", "-q", "--tags", "origin"], root);
    // The history also holds tags of Blue Line, the program this one grew out of.
    const tags = newestFirst(git("tag", "--merged", "HEAD").split("\n")).filter(ours);
    if (!tags.length) throw Error("No earlier release found. Fetch the tags first.");
    const [last] = tags;
    const version = nextVersion(last, level);
    if (
      level === "major" &&
      JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version !== version
    )
      throw Error("Commit the milestone version before publication");
    console.log(`Last release ${last}. This would be v${version}.\n`);

    if (process.env.GITHUB_ACTIONS && process.env.GH_TOKEN) {
      const options = { timeout: 30000, windowsHide: true };
      const release = JSON.parse(
        execFileSync(
          "gh",
          ["api", "repos/MichaelMTT/Project-Chayka/releases/tags/" + last],
          options,
        ),
      );
      if (release.draft || release.tag_name !== last)
        throw Error("Expected a published release for " + last);
      const asset = updater.archive(release, last.slice(1));
      const bytes = await nativeUpdates.download(fetch, process.env.GH_TOKEN, asset, 0, 4, true);
      if (bytes.length !== 4 || bytes.readUInt32LE() !== 0x04034b50)
        throw Error("Expected four ZIP header bytes");
      report("ok", "File updates", "GitHub served only the requested four bytes");
    }
    const behind = +git("rev-list", "--count", "HEAD..origin/main");
    if (behind) report("FAIL", "Up to date", `main has ${behind} newer commits. Merge main first.`);
    else report("ok", "Up to date", "has everything on main");
    if (git("tag", "--list", "v" + version))
      report("FAIL", "Version", `v${version} exists already`);
    if (git("status", "--porcelain", "--untracked-files=no"))
      report("warn", "Files", "there are changes that are not committed");

    const notes = git("diff", "--name-only", "--diff-filter=A", last, "HEAD", "--", "changes")
      .split("\n")
      .filter((f) => f.endsWith(".md") && !f.endsWith("README.md"));
    if (notes.length) report("ok", "Change notes", notes.join(", "));
    else report(quick ? "warn" : "FAIL", "Change notes", `nothing new in changes/ since ${last}`);

    const recent = tags.slice(0, 3);
    const dirs = recent.map((t) => checkout(t, t));
    await attempt("Match engine", () => engines(dirs[0], last));
    for (const [i, t] of recent.entries())
      await attempt("Old careers", () => oldCareer(dirs[i], t));
    if (!quick) {
      const bad = await suite(root);
      report(bad.length ? "FAIL" : "ok", "Types and tests", bad.join("; ") || "pass");
      const built = await node(["node_modules/vite/bin/vite.js", "build"]);
      if (!built.ok) report("FAIL", "Build", built.text.trim().split("\n").at(-1));
      else {
        const smoke = await node(["node_modules/electron/cli.js", ".", "--smoke"]);
        report(
          smoke.ok ? "ok" : "FAIL",
          "Smoke test",
          smoke.ok ? "passes" : "the game did not play",
        );
      }
    }
    await others(report);
    if (failed) {
      console.log(`\nNot ready: ${failed} to fix.`);
      process.exitCode = 1;
      return;
    }
    console.log("\nReady. A warning does not stop a release, but tell the person it is about.");
    if (!flag("write")) return;
    for (const f of ["package.json", "package-lock.json"]) {
      const j = JSON.parse(readFileSync(path.join(root, f), "utf8"));
      j.version = version;
      if (j.packages) j.packages[""].version = version;
      writeFileSync(path.join(root, f), JSON.stringify(j, null, 2) + "\n");
    }
    mkdirSync(path.join(root, "release"), { recursive: true });
    const releaseNote = "changes/" + version + ".md";
    const text = (notes.includes(releaseNote) ? [releaseNote] : notes)
      .map((f) => readFileSync(path.join(root, f), "utf8").trim())
      .join("\n\n");
    writeFileSync(
      path.join(root, "release/notes.md"),
      text +
        "\n\n---\nUnsigned Windows x64 build. Windows may warn you. Optional artwork and roster files stay local.\n",
    );
    if (process.env.GITHUB_ENV)
      writeFileSync(process.env.GITHUB_ENV, `CHAYKA_PREVIOUS=${last.slice(1)}\n`, { flag: "a" });
    if (process.env.GITHUB_OUTPUT)
      writeFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`, { flag: "a" });
  } finally {
    clean();
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
