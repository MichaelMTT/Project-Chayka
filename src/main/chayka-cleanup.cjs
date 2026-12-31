const fs = require("node:fs");
const path = require("node:path");
const { gzipSync, gunzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const { Worker, isMainThread, workerData } = require("node:worker_threads");
const receipt = ".chayka-inventory.gz";
const digest = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const managed = (name) =>
  typeof name === "string" && /^build-(?:[a-zA-Z0-9]{6}|[a-f0-9]{10})$/.test(name);
function inventory(root) {
  const files = [];
  function visit(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) visit(file);
      else if (e.isFile()) {
        const name = path.relative(root, file);
        if (name !== receipt && name !== ".complete") files.push([name, digest(file)]);
      } else throw Error("Unexpected link");
    }
  }
  visit(root);
  return files.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
function record(root) {
  fs.writeFileSync(path.join(root, receipt), gzipSync(JSON.stringify(inventory(root))), {
    flag: "wx",
  });
}
function fingerprint(root) {
  if (
    !fs.lstatSync(root).isDirectory() ||
    !fs.lstatSync(path.join(root, receipt)).isFile() ||
    !fs.lstatSync(path.join(root, ".complete")).isFile() ||
    fs.readFileSync(path.join(root, ".complete"), "utf8") !== "Project Chayka"
  )
    throw Error("Not managed");
  return digest(path.join(root, receipt));
}
function prune(parent, dir, current, shortcut) {
  const name = path.basename(current);
  if (
    !managed(name) ||
    path.dirname(current) !== parent ||
    path.resolve(shortcut) !== path.join(current, "Project Chayka.exe") ||
    !fs.lstatSync(parent).isDirectory()
  )
    return;
  const active = { name, hash: fingerprint(current) };
  const history = path.join(dir, "successful-builds.json");
  let past = [];
  if (fs.existsSync(history)) past = JSON.parse(fs.readFileSync(history, "utf8"));
  const keys = new Set([name.toLowerCase()]);
  const keep = [active];
  for (const item of past) {
    if (!managed(item.name) || keys.has(item.name.toLowerCase())) continue;
    keys.add(item.name.toLowerCase());
    const old = path.join(parent, item.name);
    try {
      if (!fs.existsSync(old) || fingerprint(old) !== item.hash) continue;
      // Never prune a legacy installation containing user artwork, even if it was bundled.
      if (keep.length === 1 || fs.existsSync(path.join(old, "Chayka Assets"))) {
        keep.push(item);
        continue;
      }
      const entries = inventory(old);
      const expected = gunzipSync(fs.readFileSync(path.join(old, receipt)), {
        maxOutputLength: 16 * 1024 * 1024,
      }).toString();
      if (JSON.stringify(entries) !== expected) continue;
      // Delete only known, unchanged files. Never recursively erase an installation.
      const dirs = new Set();
      for (const [rel] of entries) {
        const file = path.join(old, rel);
        fs.unlinkSync(file);
        for (let d = path.dirname(file); d !== old; d = path.dirname(d)) dirs.add(d);
      }
      for (const d of [...dirs].sort((a, b) => b.length - a.length)) fs.rmdirSync(d);
      fs.unlinkSync(path.join(old, receipt));
      fs.unlinkSync(path.join(old, ".complete"));
      fs.rmdirSync(old);
    } catch {
      keep.push(item);
    }
  }
  fs.writeFileSync(history + ".tmp", JSON.stringify(keep));
  fs.renameSync(history + ".tmp", history);
}
function afterLaunch(parent, dir, current, shortcut) {
  const w = new Worker(__filename, { workerData: [parent, dir, current, shortcut] });
  w.on("error", () => {});
  w.unref();
}
if (!isMainThread && Array.isArray(workerData)) prune(...workerData);
module.exports = { record, prune, afterLaunch };
