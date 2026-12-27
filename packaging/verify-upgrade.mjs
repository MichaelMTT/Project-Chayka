import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import updates from "../src/main/chayka-files.cjs";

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
    execFileSync("tar", ["-xf", path.join(parent, old), "-C", root], { stdio: "inherit" });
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
