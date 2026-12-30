const path = require("node:path");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { inflateRawSync, gunzipSync, gzipSync } = require("node:zlib");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const exe = "Project Chayka.exe";
const prefix = "# chayka-files-v1 ";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const maxFile = 512 * 1024 * 1024;
function safe(name) {
  if (
    typeof name !== "string" ||
    name.length > 220 ||
    name
      .split("/")
      .some(
        (part) =>
          !part || /[. ]$|[\x00-\x1f\\:*?"<>|]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),
      )
  )
    throw Error("Invalid update path");
  return name;
}
function unpack(b, entry) {
  if (b.length !== entry.length) throw Error("Unexpected range length");
  const bytes = entry.method === 8 ? inflateRawSync(b, { maxOutputLength: entry.size + 1 }) : b;
  if (bytes.length !== entry.size || hash(bytes) !== entry.sha) throw Error("Damaged update");
  return bytes;
}
// Our .NET packager writes seekable ZIPs, with sizes in each local header.
// Reject changes in ZIP format instead of shipping incorrect byte offsets.
function indexZip(zip, version) {
  const fd = fs.openSync(zip, "r"),
    header = Buffer.alloc(30),
    files = [];
  let pos = 0;
  function read(b) {
    if (fs.readSync(fd, b, 0, b.length, pos) !== b.length) throw Error("Short ZIP");
    pos += b.length;
    return b;
  }
  try {
    for (;;) {
      read(header);
      if (header.readUInt32LE(0) === 0x02014b50) break;
      const method = header.readUInt16LE(8),
        length = header.readUInt32LE(18),
        size = header.readUInt32LE(22);
      if (
        header.readUInt32LE(0) !== 0x04034b50 ||
        header.readUInt16LE(6) & ~2048 ||
        ![0, 8].includes(method) ||
        Math.max(size, length) > maxFile
      )
        throw Error("Unsupported ZIP layout");
      const name = read(Buffer.alloc(header.readUInt16LE(26)))
        .toString("utf8")
        .replaceAll("\\", "/");
      pos += header.readUInt16LE(28);
      const offset = pos,
        compressed = read(Buffer.alloc(length));
      if (name.endsWith("/") && !size) continue;
      const bytes =
        method === 8 ? inflateRawSync(compressed, { maxOutputLength: size + 1 }) : compressed;
      if (bytes.length !== size) throw Error("Invalid ZIP size");
      files.push({ name: safe(name), method, offset, size, length, sha: hash(bytes) });
    }
  } finally {
    fs.closeSync(fd);
  }
  const line = prefix + gzipSync(JSON.stringify({ version, files })).toString("base64");
  manifest(line, version);
  return line;
}
function manifest(text, version) {
  const line = text.split(/\r?\n/).find((l) => l.startsWith(prefix));
  if (!line) throw Error("No file index");
  const data = JSON.parse(
    gunzipSync(Buffer.from(line.slice(prefix.length), "base64"), {
      maxOutputLength: 16 * 1024 * 1024,
    }),
  );
  if (data.version !== version || !Array.isArray(data.files)) throw Error("Wrong release");
  let end = 0,
    total = 0;
  const seen = new Set();
  for (const e of data.files) {
    const key = safe(e.name).toLowerCase();
    if (
      seen.has(key) ||
      ![0, 8].includes(e.method) ||
      !Number.isSafeInteger(e.offset) ||
      e.offset < end ||
      ![e.size, e.length].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= maxFile) ||
      !/^[a-f0-9]{64}$/.test(e.sha)
    )
      throw Error("Invalid file index");
    seen.add(key);
    end = e.offset + e.length;
    total += e.size;
  }
  if (
    end > 2 ** 31 ||
    total > 8 * 2 ** 30 ||
    !seen.has(exe.toLowerCase()) ||
    !seen.has("resources/app/package.json")
  )
    throw Error("Incomplete file index");
  return data.files;
}
// This receipt is only a download estimate. Never use it to authorize reuse.
function estimate(root, files) {
  const receipt = ".chayka-inventory.gz";
  try {
    const file = path.join(root, receipt);
    const info = fs.lstatSync(file);
    if (!info.isFile() || info.size > 16 * 1024 * 1024) return null;
    const bytes = fs.readFileSync(file);
    const entries = JSON.parse(gunzipSync(bytes, { maxOutputLength: 16 * 1024 * 1024 }));
    const installed = new Map();
    for (const [name, sha] of entries) {
      const key = safe(name.replaceAll("\\", "/"));
      if (installed.has(key) || !/^[a-f0-9]{64}$/.test(sha)) return null;
      installed.set(key, sha);
    }
    installed.set(receipt, hash(bytes));
    return files.filter((e) => installed.get(e.name) !== e.sha);
  } catch {
    return null;
  }
}
function matches(file, entry, buf) {
  const fd = fs.openSync(file, "r"),
    h = createHash("sha256");
  try {
    if (entry.size <= buf.length) {
      const bytes = buf.subarray(0, entry.size);
      let offset = 0;
      while (offset < bytes.length) {
        const read = fs.readSync(fd, bytes, offset, bytes.length - offset);
        if (!read) return false;
        offset += read;
      }
      return h.update(bytes).digest("hex") === entry.sha;
    }
    let n;
    while ((n = fs.readSync(fd, buf)) > 0) h.update(buf.subarray(0, n));
    return h.digest("hex") === entry.sha;
  } finally {
    fs.closeSync(fd);
  }
}
// Check the release paths only. Never follow a linked asset directory outside the build.
function differences(root, files) {
  const buf = Buffer.allocUnsafe(256 * 1024);
  const dirs = new Map([[root, true]]);
  function directory(dir) {
    if (!dirs.has(dir)) {
      dirs.set(
        dir,
        directory(path.dirname(dir)) &&
          !!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory(),
      );
    }
    return dirs.get(dir);
  }
  let count = 0;
  for (const e of files) {
    const file = path.join(root, safe(e.name));
    const info = directory(path.dirname(file)) && fs.lstatSync(file, { throwIfNoEntry: false });
    if (!info || !info.isFile() || info.size !== e.size || !matches(file, e, buf)) count++;
  }
  return count;
}
// A crash bypasses finally. Only reclaim our own incomplete copies of this exact
// release. Never use a marker as a list of paths to delete.
const pending = ".chayka-stage.json";
function owner(dir, pid, target) {
  const stat = fs.lstatSync(dir, { bigint: true });
  if (!stat.isDirectory() || !stat.ino) return null;
  return JSON.stringify({
    name: path.basename(dir),
    pid,
    target,
    id: [stat.dev, stat.ino, stat.birthtimeNs].join(":"),
  });
}
function abandoned(dir, target) {
  const marker = path.join(dir, pending);
  if (
    !fs.lstatSync(dir).isDirectory() ||
    fs.lstatSync(path.join(dir, ".complete"), { throwIfNoEntry: false })
  )
    return false;
  const stat = fs.lstatSync(marker);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 512) return false;
  const text = fs.readFileSync(marker, "utf8");
  const { pid } = JSON.parse(text);
  if (!Number.isSafeInteger(pid) || pid < 1 || text !== owner(dir, pid, target)) return false;
  try {
    process.kill(pid, 0); // Existence probe only. A reused PID also keeps the stage.
    return false;
  } catch (error) {
    return error.code === "ESRCH";
  }
}
function recover(parent, stage, files, target, protectedPaths, buf) {
  if (!fs.lstatSync(parent).isDirectory()) return;
  const candidates = fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter(
      (name) =>
        /^build-[a-zA-Z0-9]{6}$/.test(name) &&
        path.join(parent, name) !== stage &&
        fs.existsSync(path.join(parent, name, pending)),
    );
  if (!candidates.length) return;
  const entries = new Map(files.map((e) => [path.normalize(safe(e.name)), e]));
  const dirs = new Set();
  for (const key of entries.keys()) {
    for (let d = path.dirname(key); d !== "." && !dirs.has(d); d = path.dirname(d)) dirs.add(d);
  }
  for (const name of candidates) {
    const dir = path.join(parent, name);
    try {
      if (!abandoned(dir, target)) continue;
      const real = fs.realpathSync(dir);
      if (
        protectedPaths.some((file) => {
          const rel = path.relative(real, fs.realpathSync(file));
          return (
            !rel || (!path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep))
          );
        })
      )
        continue;
      const remove = [];
      function inspect(folder) {
        for (const part of fs.readdirSync(folder)) {
          const file = path.join(folder, part);
          const key = path.relative(dir, file);
          if (key === pending) continue;
          const stat = fs.lstatSync(file);
          if (stat.isDirectory() && dirs.has(key)) {
            if (!inspect(file)) return false;
            remove.push([file, true]);
          } else {
            const e = entries.get(key);
            if (
              !e ||
              !stat.isFile() ||
              stat.nlink !== 1 ||
              stat.size !== e.size ||
              !matches(file, e, buf)
            )
              return false;
            remove.push([file, false]);
          }
        }
        return true;
      }
      if (!inspect(dir) || !abandoned(dir, target)) continue;
      for (const [file, directory] of remove) {
        if (directory) fs.rmdirSync(file);
        else fs.unlinkSync(file);
      }
      fs.unlinkSync(path.join(dir, pending));
      fs.rmdirSync(dir);
    } catch {
      // Unknown, locked or concurrently removed: recovery must never block retry.
    }
  }
}
// Stage beside the other installed builds. Never alter the running game or career data.
function reuse(root, stage, files, protectedPaths) {
  const buf = Buffer.allocUnsafe(256 * 1024),
    missing = [],
    dirs = new Set();
  const target = hash(JSON.stringify(files));
  const stamp = owner(stage, process.pid, target);
  if (stamp) fs.writeFileSync(path.join(stage, pending), stamp, { flag: "wx" });
  if (protectedPaths) {
    try {
      recover(path.dirname(stage), stage, files, target, [root, ...protectedPaths], buf);
    } catch {
      /* Recovery is best effort. */
    }
  }
  for (const e of files) {
    const src = path.join(root, safe(e.name)),
      dest = path.join(stage, e.name);
    const dir = path.dirname(dest);
    if (!dirs.has(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      dirs.add(dir);
    }
    const info = fs.lstatSync(src, { throwIfNoEntry: false });
    if (!info?.isFile() || info.size !== e.size || !matches(src, e, buf)) {
      missing.push(e);
      continue;
    }
    // Write the exact bytes just verified without reopening small assets.
    if (e.size <= buf.length)
      fs.writeFileSync(dest, buf.subarray(0, e.size), { flag: "wx", mode: info.mode & 0o777 });
    else fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  }
  return missing;
}
if (!isMainThread && workerData?.chaykaScan)
  parentPort.postMessage(
    workerData.verifyOnly
      ? differences(workerData.root, workerData.files)
      : workerData.stage === null
        ? estimate(workerData.root, workerData.files)
        : reuse(workerData.root, workerData.stage, workerData.files, workerData.protectedPaths),
  );
function verifyFiles(root, files) {
  return scan(path.resolve(root), null, files, true);
}
function scan(root, stage, files, verifyOnly = false, protectedPaths = []) {
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, {
      workerData: { chaykaScan: true, root, stage, files, verifyOnly, protectedPaths },
    });
    w.once("message", resolve);
    w.once("error", reject);
    w.once("exit", () => reject(Error("Scan stopped")));
  });
}
async function stageUpdate({
  root,
  parent,
  files,
  version,
  range,
  approve,
  preview,
  progress,
  protectedPaths = [],
}) {
  const totalBytes = (entries) => entries.reduce((s, e) => s + e.length, 0);
  const plan = preview ? await scan(root, null, files) : null;
  if (plan && !(await preview(plan.length, totalBytes(plan)))) return null;
  fs.mkdirSync(parent, { recursive: true });
  const stage = fs.mkdtempSync(path.join(parent, "build-"));
  let complete = false;
  try {
    const changed = await scan(root, stage, files, false, protectedPaths);
    const total = totalBytes(changed);
    const confirmed =
      plan && plan.length === changed.length && plan.every((e, i) => e.name === changed[i].name);
    if (!(await approve(changed.length, total, confirmed))) return null;
    let done = 0;
    for (const e of changed) {
      const bytes = e.length ? await range(e.offset, e.length) : Buffer.alloc(0);
      fs.writeFileSync(path.join(stage, e.name), unpack(bytes, e), { flag: "wx" });
      progress(++done, changed.length);
    }
    if (
      JSON.parse(fs.readFileSync(path.join(stage, "resources/app/package.json"), "utf8"))
        .version !== version
    )
      throw Error("Wrong build");
    fs.writeFileSync(path.join(stage, ".complete"), "Project Chayka", { flag: "wx" });
    fs.rmSync(path.join(stage, pending), { force: true });
    complete = true;
    return path.join(stage, exe);
  } finally {
    if (!complete) await fs.promises.rm(stage, { recursive: true, force: true });
  }
}
function archive(meta, version) {
  const asset = meta.assets.find((a) => a.name === "Project-Chayka-" + version + "-portable.zip");
  if (!Number.isSafeInteger(asset?.id) || !Number.isSafeInteger(asset.size))
    throw Error("Missing archive");
  return asset;
}
function rangeArgs(asset, start, length) {
  if (start + length > asset.size) throw Error("Bad offset");
  return [
    "api",
    "repos/MichaelMTT/Project-Chayka/releases/assets/" + asset.id,
    "-H",
    "Accept: application/octet-stream",
    "-H",
    "Range: bytes=" + start + "-" + (start + length - 1),
  ];
}
module.exports = { indexZip, manifest, stageUpdate, verifyFiles, archive, rangeArgs };
