const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const pythonDir = path.resolve(__dirname, "../../python");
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
async function savePhoto(file, bytes, guard = () => {}) {
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.writeFile(tmp, bytes, { flag: "wx" });
    guard();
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
      (Number.isSafeInteger(p.portraitId) &&
        p.portraitId > 0 &&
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
async function runScan(script, args, timeout) {
  const { promisify } = require("node:util");
  const { stdout } = await promisify(require("node:child_process").execFile)(
    "py",
    [path.join(pythonDir, script), ...args],
    { windowsHide: true, timeout },
  );
  return stdout.trim();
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
    const entries = new Map();
    cached = new Map();
    players = new Map(snapshot.players.map((p) => [p.offset, p]));
    catalog = entries;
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
      entries.set(id, path.join(folder, file));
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
      cached = new Map();
      activeKey = source;
    }
    if (session !== snapshot) ready = index(snapshot).catch(() => {});
    function guard() {
      if (
        snapshot !== current().snapshot ||
        source !== (current().locations?.mediaKey ?? "unconfigured")
      )
        throw Error("Franchise changed. Reopen the player.");
    }
    await ready;
    guard();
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
              .filter(
                (p) =>
                  p.portraitEnabled &&
                  Number.isSafeInteger(p.portraitId) &&
                  p.portraitId > 0,
              )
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
        guard();
        const done = new Set(previous?.ids || []);
        const ids = enabled.filter((id) => !done.has(id));
        if (previous && !ids.length) return "Game artwork up to date";
        let crests = previous?.crests;
        if (!previous) {
          phase = "Reading local artwork…";
        } else phase = "Checking " + ids.length + " portrait IDs…";
        // A first run needs three independent read-only scans, so they overlap.
        const scans = previous
          ? []
          : [
              runScan("logos.py", [game, path.join(media, "team-art")], 240000),
              runScan("loose_media.py", [game, path.join(media, "gallery")], 120000),
            ];
        const portraits = new Promise((resolve, reject) => {
          const child = require("node:child_process").execFile(
            "py",
            [
              path.join(pythonDir, "portraits.py"),
              game,
              path.join(media, "game"),
            ],
            { windowsHide: true, timeout: 300000 },
            (err, out) => (err ? reject(err) : resolve(out.trim())),
          );
          child.stdin.on("error", reject);
          child.stdin.end(JSON.stringify(ids));
        });
        // Let every scan stop before reporting a failure, so a retry cannot overlap it.
        const outcomes = await Promise.allSettled([portraits, ...scans]);
        const failed = outcomes.find((o) => o.status === "rejected");
        if (failed) throw failed.reason;
        const [count, logos] = outcomes.map((o) => o.value);
        if (logos !== undefined) crests = logos.split(" ")[0];
        guard();
        await savePhoto(
          manifest,
          JSON.stringify({
            ids: [...done, ...ids],
            crests,
            found: (await fs.readdir(path.join(media, "game")))
              .filter((n) => /^\d+\.png$/.test(n))
              .map((n) => parseInt(n, 10)),
          }),
          guard,
        );
        guard();
        cached = new Map();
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
      guard();
      cached = new Map();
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
      guard();
      const linking = index(snapshot, dir);
      ready = linking.catch(() => {});
      await linking;
      guard();
      await fs.mkdir(root, { recursive: true });
      await savePhoto(settings, JSON.stringify({ folder: dir }), guard);
      return (
        catalog.size + " filename matches. Individual photos take priority."
      );
    }
    if (current().snapshot !== snapshot)
      throw Error("Franchise changed. Reopen the player.");
    const player = players.get(offset);
    if (!player) return;
    if (
      upload &&
      (upload.playerId !== player.playerId ||
        (action !== "get" && upload.version !== snapshot.version))
    )
      throw Error("Franchise changed. Reopen the player.");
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
      await savePhoto(custom, pic.toPNG(), guard);
      guard();
      cached = new Map();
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
      await savePhoto(custom, bytes, guard);
      guard();
      cached = new Map();
      return "Photo saved locally.";
    }
    if (action === "reset") {
      await fs.rm(custom, { force: true });
      await fs.rm(legacy, { force: true });
      guard();
      cached = new Map();
      return "Individual photo removed.";
    }
    if (action !== "get" && action !== "source") return;
    const cache = cached;
    if (!cache.has(offset)) {
      const choices = new Map([
        [custom, "Custom portrait"],
        [legacy, "Custom portrait"],
      ]);
      if (catalog.has(id)) choices.set(catalog.get(id), "Linked folder");
      if (
        player.portraitEnabled &&
        Number.isSafeInteger(player.portraitId) &&
        player.portraitId > 0
      )
        choices.set(
          path.join(media, "game", player.portraitId + ".png"),
          "Game artwork",
        );
      let url = null,
        label = "Initials";
      for (const [file, name] of choices) {
        try {
          let bytes;
          if (name === "Linked folder") bytes = await read(file);
          else {
            if ((await fs.stat(file)).size > 12 * 1024 * 1024) continue;
            bytes = await fs.readFile(file);
            if (nativeImage.createFromBuffer(bytes).isEmpty()) continue;
          }
          url = "data:image/png;base64," + bytes.toString("base64");
          label = name;
          break;
        } catch {
          continue;
        }
      }
      guard();
      if (cache !== cached) return;
      if (cache.size >= 160) cache.delete(cache.keys().next().value);
      cache.set(offset, { url, label });
    }
    const result = cache.get(offset);
    return action === "get" ? result.url : result.label;
  });
}
module.exports = { install, matchFolder, version };
