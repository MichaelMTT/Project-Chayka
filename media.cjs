const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const key = (p) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify([p.playerId, p.name, p.bio.birth]))
    .digest("hex");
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
    if (!/\.(png|jpe?g)$/i.test(name)) continue;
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
  let scanning = false,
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
  ipcMain.handle("photos", async (_, action, offset) => {
    const { snapshot } = current();
    if (!snapshot) return;
    const source = current().locations?.mediaKey ?? "unconfigured";
    const media = path.join(app.getPath("userData"), "media", source);
    if (activeKey !== source) {
      cached.clear();
      activeKey = source;
    }
    if (session !== snapshot) ready = index(snapshot).catch(() => {});
    await ready;
    if (action === "game") {
      if (scanning) throw Error("Portrait scan already running");
      scanning = true;
      try {
        const game = current().locations.game;
        if (!game) throw Error("Choose the game folder in Settings.");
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
        const ids = [
          ...new Set(
            snapshot.players
              .filter((p) => p.portraitEnabled && p.portraitId > 0)
              .map((p) => p.portraitId),
          ),
        ];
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
        cached.clear();
        return (
          count +
          " game portraits matched across " +
          ids.length +
          " enabled IDs. " +
          stdout.trim().split(" ")[0] +
          " team crests loaded."
        );
      } finally {
        scanning = false;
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
    const player = players.get(offset);
    if (!player) return;
    const id = key(player),
      custom = path.join(root, id + ".png");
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
      await fs.writeFile(custom, bytes);
      cached.delete(id);
      return "Photo saved locally.";
    }
    if (action === "reset") {
      await fs.rm(custom, { force: true });
      cached.delete(id);
      return "Individual photo removed.";
    }
    if (action !== "get") return;
    if (cached.has(id)) return cached.get(id);
    let bytes;
    try {
      bytes = await fs.readFile(custom);
    } catch {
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
    if (cached.size > 160) cached.clear();
    cached.set(id, result);
    return result;
  });
}
module.exports = { install, matchFolder, version };
