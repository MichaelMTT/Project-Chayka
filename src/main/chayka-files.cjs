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
function digest(file) {
  const fd = fs.openSync(file, "r"),
    h = createHash("sha256"),
    buf = Buffer.allocUnsafe(256 * 1024);
  try {
    let n;
    while ((n = fs.readSync(fd, buf)) > 0) h.update(buf.subarray(0, n));
    return h.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}
// Stage beside the other installed builds. Never alter the running game or career data.
function reuse(root, stage, files) {
  const missing = [],
    dirs = new Set();
  for (const e of files) {
    const src = path.join(root, safe(e.name)),
      dest = path.join(stage, e.name);
    const dir = path.dirname(dest);
    if (!dirs.has(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      dirs.add(dir);
    }
    const info = fs.lstatSync(src, { throwIfNoEntry: false });
    if (!info?.isFile() || info.size !== e.size || digest(src) !== e.sha) {
      missing.push(e);
      continue;
    }
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  }
  return missing;
}
if (!isMainThread && workerData?.chaykaScan)
  parentPort.postMessage(reuse(workerData.root, workerData.stage, workerData.files));
function scan(root, stage, files) {
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { chaykaScan: true, root, stage, files } });
    w.once("message", resolve);
    w.once("error", reject);
    w.once("exit", () => reject(Error("Scan stopped")));
  });
}
async function stageUpdate({ root, parent, files, version, range, approve, progress }) {
  fs.mkdirSync(parent, { recursive: true });
  const stage = fs.mkdtempSync(path.join(parent, "build-"));
  let complete = false;
  try {
    const changed = await scan(root, stage, files);
    const total = changed.reduce((s, e) => s + e.length, 0);
    if (!(await approve(changed.length, total))) return null;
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
module.exports = { indexZip, manifest, stageUpdate, archive, rangeArgs };
