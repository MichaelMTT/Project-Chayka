import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

export function previousVersion(version, previous) {
  if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(previous) || previous === version)
    throw Error("Missing or invalid previous release for the upgrade check");
  return previous;
}

// Exercise the published client against the candidate without fetching legacy art.
export async function verifyUpgrade(zip, version, index, previous) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-upgrade-"));
  const root = path.join(parent, "previous");
  const oldTag = "v" + previousVersion(version, previous);
  const fromTag = (file) => execFileSync("git", ["show", oldTag + ":" + file]);
  try {
    // Reuse only the same pinned Windows runtime. Missing renderer files must be downloaded.
    const lock = JSON.parse(fromTag("package-lock.json"));
    if (
      lock.packages["node_modules/electron"].version !==
      JSON.parse(fs.readFileSync("node_modules/electron/package.json")).version
    )
      throw Error("Supply the previous Electron runtime to test this upgrade");
    fs.cpSync("node_modules/electron/dist", root, { recursive: true });
    fs.renameSync(path.join(root, "electron.exe"), path.join(root, "Project Chayka.exe"));
    const app = path.join(root, "resources/app"),
      main = path.join(app, "src/main");
    fs.mkdirSync(main, { recursive: true });
    const oldPackage = path.join(app, "package.json");
    fs.writeFileSync(oldPackage, JSON.stringify({ version: previous }));
    for (const part of ["update", "files", "github", "cleanup"]) {
      const file = "chayka-" + part + ".cjs";
      fs.writeFileSync(path.join(main, file), fromTag("src/main/" + file));
    }
    const load = createRequire(path.join(main, "client.cjs"));
    const updates = load("./chayka-files.cjs");
    const target = load("./chayka-update.cjs").latest(
      [
        { tagName: oldTag },
        { tagName: "v" + version, isDraft: false, isPrerelease: version.includes("-beta.") },
      ],
      previous,
    );
    if (
      target !== "v" + version &&
      !(target === null && !previous.includes("-beta.") && version.includes("-beta."))
    )
      throw Error("Previous client cannot discover " + version);
    const files = updates.manifest(index, version);
    let received = 0,
      expected = 0;
    const fd = fs.openSync(zip, "r");
    try {
      const exe = await updates.stageUpdate({
        root,
        parent,
        files,
        version,
        approve(count, total) {
          if (!count || count === files.length || total >= fs.statSync(zip).size)
            throw Error("No incremental reuse");
          expected = total;
          console.log(
            "Upgrade from " + previous,
            count,
            "changed or new files of",
            files.length,
            total,
            "compressed bytes plus",
            Buffer.byteLength(index),
            "index bytes",
          );
          return true;
        },
        range(offset, length) {
          const data = Buffer.alloc(length);
          if (fs.readSync(fd, data, 0, length, offset) !== length)
            throw Error("Short archive read");
          received += length;
          return data;
        },
        progress() {},
      });
      if (received !== expected) throw Error("Incorrect transfer size");
      if (JSON.parse(fs.readFileSync(oldPackage)).version !== previous)
        throw Error("Changed previous installation");
      if ((await updates.verifyFiles(path.dirname(exe), files)) !== 0)
        throw Error("Incomplete staged files");
      execFileSync(exe, ["--smoke"], { stdio: "inherit", timeout: 180000 });
    } finally {
      fs.closeSync(fd);
    }
  } finally {
    fs.rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
  }
}
