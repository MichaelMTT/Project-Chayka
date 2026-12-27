import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import updates from "../src/main/chayka-files.cjs";

export function previousVersion(version, previous) {
  if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(previous) || previous === version)
    throw Error("Missing or invalid previous release for the upgrade check");
  return previous;
}

// Only the test runner needs the old ZIP. The updater reads ranges of the candidate.
export async function verifyUpgrade(zip, version, index, previous) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-upgrade-"));
  const root = path.join(parent, "previous");
  const old = `Project-Chayka-${previous}-portable.zip`;
  try {
    fs.mkdirSync(root);
    execFileSync("gh", ["release", "download", "v" + previous, "-p", old, "-D", parent], {
      stdio: "inherit",
    });
    // Windows tar skips some Unicode logo names under the runner's code page.
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:CHAYKA_ZIP,$env:CHAYKA_STAGE)",
      ],
      {
        env: { ...process.env, CHAYKA_ZIP: path.join(parent, old), CHAYKA_STAGE: root },
        windowsHide: true,
        stdio: "inherit",
      },
    );
    const installed = JSON.parse(
      fs.readFileSync(path.join(root, "resources/app/package.json"), "utf8"),
    );
    if (installed.version !== previous) throw Error("Wrong previous release in portable ZIP");
    fs.unlinkSync(path.join(parent, old));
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
      execFileSync(exe, ["--smoke"], { stdio: "inherit", timeout: 180000 });
    } finally {
      fs.closeSync(fd);
    }
  } finally {
    fs.rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
  }
}
