const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const legacyKey = (p) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify([p.playerId, p.name, p.bio.birth]))
    .digest("hex");
// Keep existing portraits readable while allowing player name edits.
const key = (p) =>
  Number.isSafeInteger(p.playerId) && p.playerId > 0 && p.bio.birth
    ? crypto
        .createHash("sha256")
        .update(JSON.stringify([p.playerId, p.bio.birth]))
        .digest("hex")
    : legacyKey(p);
async function savePhoto(file, bytes) {
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.writeFile(tmp, bytes, { flag: "wx" });
    await fs.rename(tmp, file);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}
const normal = (v) =>
  v
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function matchFolder(players, files) {
  const available = new Map();
  for (const name of files) {
    if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
    const stem = normal(path.parse(name).name);
    available.set(stem, available.has(stem) ? null : name);
  }
  const names = new Map();
  for (const p of players) {
    const n = normal(p.name);
    names.set(n, (names.get(n) || 0) + 1);
  }
  const matched = new Map();
  for (const p of players) {
    const n = normal(p.name);
    const file =
      (n && names.get(n) === 1 && available.get(n)) ||
      (p.portraitId > 0 &&
        p.portraitEnabled &&
        available.get(String(p.portraitId)));
    if (file) matched.set(key(p), file);
  }
  return matched;
}
async function version(folder) {
  const hashes = [];
  for (const file of ["DATA", "INDEX"]) {
    hashes.push(
      crypto
        .createHash("sha256")
        .update(await fs.readFile(path.join(folder, file)))
        .digest("hex"),
    );
  }
  return hashes.join(".");
}
function install({ app, dialog, ipcMain, nativeImage }, current) {
  const root = path.join(app.getPath("userData"), "local-photos");
  const settings = path.join(root, "source.json");
  let scanDone, finishScan;
  let phase = "",
    scanning = false,
    activeKey;
  let catalog = new Map(),
    cached = new Map(),
    players = new Map(),
    session,
    ready;
  async function index(snapshot, folder) {
    session = snapshot;
    cached.clear();
    players = new Map(snapshot.players.map((p) => [p.offset, p]));
    catalog = new Map();
    if (folder === undefined) {
      try {
        folder = JSON.parse(await fs.readFile(settings, "utf8")).folder;
      } catch {
        return;
      }
    }
    const files = (await fs.readdir(folder, { withFileTypes: true }))
      .filter((f) => f.isFile())
      .map((f) => f.name);
    for (const [id, file] of matchFolder(snapshot.players, files))
      catalog.set(id, path.join(folder, file));
  }
  async function read(file) {
    if ((await fs.stat(file)).size > 12 * 1024 * 1024)
      throw Error("Choose an image under 12 MB.");
    const image = nativeImage.createFromBuffer(await fs.readFile(file));
    if (image.isEmpty()) throw Error("Unsupported image.");
    const size = image.getSize();
    return image.resize({ width: Math.min(360, size.width) }).toPNG();
  }
  ipcMain.handle("status", async () => {
    const { folder, snapshot } = current();
    if (!snapshot) return "idle";
    try {
      return (await version(folder)) === snapshot.version
        ? "synced"
        : "changed";
    } catch {
      return "unavailable";
    }
  });
  ipcMain.handle("photos", async (_, action, offset, upload) => {
    const { snapshot } = current();
    if (!snapshot) return;
    if (action === "phase") return phase;
    const source = current().locations?.mediaKey ?? "unconfigured";
    const media = path.join(app.getPath("userData"), "media", source);
    if (activeKey !== source) {
      cached.clear();
      activeKey = source;
    }
    if (session !== snapshot) ready = index(snapshot).catch(() => {});
    await ready;
    if (action === "game" || action === "auto") {
      if (scanning && action === "auto") {
        await scanDone;
        if (current().snapshot !== snapshot) return;
      }
      if (scanning) throw Error("Portrait scan already running");
      scanDone = new Promise((resolve) => {
        finishScan = resolve;
      });
      scanning = true;
      try {
        const game = current().locations?.game;
        if (source !== current().locations?.mediaKey)
          throw Error("Game folder changed. Retry in Photos.");
        if (!game) throw Error("Choose the game folder in Settings.");
        const manifest = path.join(media, "coverage.json");
        const enabled = [
          ...new Set(
            snapshot.players
              .filter((p) => p.portraitEnabled && p.portraitId > 0)
              .map((p) => p.portraitId),
          ),
        ];
        let previous =
          action === "auto"
            ? await fs
                .readFile(manifest, "utf8")
                .then(JSON.parse)
                .catch(() => null)
            : null;
        if (previous) {
          const files = await fs
            .readdir(path.join(media, "game"))
            .catch(() => []);
          const logos = await fs
            .readdir(path.join(media, "team-art"))
            .catch(() => []);
          if (
            !Array.isArray(previous.ids) ||
            !Array.isArray(previous.found) ||
            logos.filter((n) => n.endsWith(".png")).length <
              Number(previous.crests)
          ) {
            previous = null;
          } else {
            const actual = new Set(files);
            const missing = new Set(
              previous.found.filter((n) => !actual.has(n + ".png")),
            );
            previous.ids = previous.ids.filter((n) => !missing.has(n));
          }
        }
        const done = new Set(previous?.ids || []);
        const ids = enabled.filter((id) => !done.has(id));
        if (previous && !ids.length) return "Game artwork up to date";
        let crests = previous?.crests;
        if (!previous) {
          phase = "Reading local artwork…";
          await require("node:util").promisify(
            require("node:child_process").execFile,
          )(
            "py",
            [
              path.join(__dirname, "loose_media.py"),
              game,
              path.join(media, "gallery"),
            ],
            { windowsHide: true, timeout: 120000 },
          );
          phase = "Matching team crests…";
          const { stdout } = await require("node:util").promisify(
            require("node:child_process").execFile,
          )(
            "py",
            [
              path.join(__dirname, "logos.py"),
              game,
              path.join(media, "team-art"),
            ],
            { windowsHide: true, timeout: 240000 },
          );
          crests = stdout.trim().split(" ")[0];
        }
        phase = "Checking " + ids.length + " portrait IDs…";
        const count = await new Promise((resolve, reject) => {
          const child = require("node:child_process").execFile(
            "py",
            [
              path.join(__dirname, "portraits.py"),
              game,
              path.join(media, "game"),
            ],
            { windowsHide: true, timeout: 300000 },
            (err, out) => (err ? reject(err) : resolve(out.trim())),
          );
          child.stdin.on("error", reject);
          child.stdin.end(JSON.stringify(ids));
        });
        await savePhoto(
          manifest,
          JSON.stringify({
            ids: [...done, ...ids],
            crests,
            found: (await fs.readdir(path.join(media, "game")))
              .filter((n) => /^\d+\.png$/.test(n))
              .map((n) => parseInt(n, 10)),
          }),
        );
        cached.clear();
        return (
          count +
          " game portraits matched across " +
          ids.length +
          " enabled IDs. " +
          crests +
          " team crests loaded."
        );
      } finally {
        phase = "";
        scanning = false;
        finishScan();
      }
    }
    if (action === "unlink") {
      await fs.rm(settings, { force: true });
      cached.clear();
      catalog.clear();
      return "Folder unlinked. Individual photos retained.";
    }
    if (action === "folder") {
      const dir = (
        await dialog.showOpenDialog({
          title: "Link a folder of player photos",
          properties: ["openDirectory"],
        })
      ).filePaths[0];
      if (!dir) return;
      await index(snapshot, dir);
      await fs.mkdir(root, { recursive: true });
      await fs.writeFile(settings, JSON.stringify({ folder: dir }));
      return (
        catalog.size + " filename matches. Individual photos take priority."
      );
    }
    if (current().snapshot !== snapshot)
      throw Error("Franchise changed. Reopen the player.");
    const player = players.get(offset);
    if (!player) return;
    const id = key(player),
      custom = path.join(root, id + ".png");
    const legacy = path.join(root, legacyKey(player) + ".png");
    if (action === "upload") {
      if (
        upload?.version !== snapshot.version ||
        upload.playerId !== player.playerId
      )
        throw Error("Franchise changed. Reopen the player.");
      if (
        typeof upload.png !== "string" ||
        upload.png.length > 1500000 ||
        !upload.png.startsWith("data:image/png;base64,")
      )
        throw Error("Invalid portrait.");
      const pic = nativeImage.createFromBuffer(
        Buffer.from(upload.png.slice(22), "base64"),
      );
      if (
        pic.isEmpty() ||
        pic.getSize().width !== 512 ||
        pic.getSize().height !== 340
      )
        throw Error("Invalid portrait dimensions.");
      await savePhoto(custom, pic.toPNG());
      cached.delete(id);
      return "Portrait saved in Blue Line only.";
    }
    if (action === "choose") {
      const file = (
        await dialog.showOpenDialog({
          properties: ["openFile"],
          filters: [
            { name: "Player photo", extensions: ["jpg", "jpeg", "png"] },
          ],
        })
      ).filePaths[0];
      if (!file) return;
      const bytes = await read(file);
      await fs.mkdir(root, { recursive: true });
      await savePhoto(custom, bytes);
      cached.delete(id);
      return "Photo saved locally.";
    }
    if (action === "reset") {
      await fs.rm(custom, { force: true });
      await fs.rm(legacy, { force: true });
      cached.delete(id);
      return "Individual photo removed.";
    }
    if (action !== "get") return;
    if (cached.has(id)) return cached.get(id);
    let bytes;
    try {
      bytes = await fs.readFile(custom).catch((err) => {
        if (err.code !== "ENOENT") throw err;
        return fs.readFile(legacy);
      });
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
      if (catalog.has(id))
        bytes = await read(catalog.get(id)).catch(() => null);
    }
    if (
      !bytes &&
      player.portraitEnabled &&
      Number.isSafeInteger(player.portraitId) &&
      player.portraitId > 0
    )
      bytes = await fs
        .readFile(path.join(media, "game", player.portraitId + ".png"))
        .catch(() => null);
    const result = bytes
      ? "data:image/png;base64," + bytes.toString("base64")
      : null;
    if (
      current().snapshot !== snapshot ||
      source !== (current().locations?.mediaKey ?? "unconfigured")
    )
      return;
    if (cached.size > 160) cached.clear();
    cached.set(id, result);
    return result;
  });
}
module.exports = { install, matchFolder, version };
