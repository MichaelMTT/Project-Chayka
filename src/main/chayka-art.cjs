// Shows pictures from a folder the user chose. They are read from there each time and never copied.
const { app, dialog, ipcMain, nativeImage, protocol } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");

const { artworkMetadata } = require("./chayka-art-pack.cjs");
const scheme = "chayka-art";
const tables = [
  "clubs",
  "teams",
  "players",
  "nations",
  "coaches",
  "ratings",
  "leagues",
  "portraits",
];
// Has to run before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, secure: true } }]);

const setting = () => path.join(app.getPath("userData"), "art.json");
let folder = null;
let metadataFolder = null;
const preferences = () => {
  try {
    return JSON.parse(fs.readFileSync(setting(), "utf8")) ?? {};
  } catch {
    return {};
  }
};
function setPreference(change) {
  const temp = setting() + ".tmp";
  fs.writeFileSync(temp, JSON.stringify({ ...preferences(), ...change }), { flush: true });
  fs.renameSync(temp, setting());
}
function metadataState() {
  if (!metadataFolder) return {};
  try {
    const nhl = artworkMetadata(metadataFolder);
    if (nhl) return { nhl };
  } catch {}
  return { nhlUnavailable: true };
}
let warning = "";
const pictures = new Map();
function use(dir) {
  folder = dir && fs.realpathSync(dir);
  pictures.clear();
}
/** The path of a file inside the folder, or null. Links that lead out of it do not count. */
function inside(name, root = folder) {
  try {
    const file = fs.realpathSync(path.join(root, name));
    const rel = path.relative(root, file);
    return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? file : null;
  } catch {
    return null;
  }
}
function read() {
  const metadata = metadataState();
  if (!folder)
    return warning || metadataFolder ? { name: "", tables: {}, warning, ...metadata } : null;
  const out = {};
  for (const t of tables) {
    const file = inside(`data/${t}.csv`);
    try {
      if (file && fs.statSync(file).isFile() && fs.statSync(file).size < 2e7)
        out[t] = fs.readFileSync(file, "utf8");
    } catch {
      warning = "Some local tables could not be read. Check the folder and permissions.";
    }
  }
  return {
    name: path.basename(folder),
    tables: out,
    sports: app.isPackaged ? undefined : app.chaykaSports,
    ...metadata,
    warning: [
      warning,
      managedArt(folder)
        ? "This folder is inside a versioned installation. Keep a separate copy and choose it for future updates."
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}
async function picture(url) {
  const { pathname, searchParams } = new URL(url);
  const name = decodeURIComponent(pathname).slice(1),
    width = Math.min(1024, Math.max(16, Number(searchParams.get("w")) || 256));
  const key = width + "/" + name;
  if (!pictures.has(key)) {
    const file = folder && /\.(png|jpe?g)$/i.test(name) && inside(name);
    if (!file) return null;
    const image = nativeImage.createFromBuffer(await fs.promises.readFile(file));
    if (image.isEmpty()) return null;
    const small = image.getSize().width > width ? image.resize({ width, quality: "best" }) : image;
    // The oldest goes first, so a long session does not keep every portrait.
    if (pictures.size >= 1500) pictures.delete(pictures.keys().next().value);
    pictures.set(key, small.toPNG());
  }
  return pictures.get(key);
}

exports.scheme = scheme;
const managed = (base) =>
  /^build-(?:[a-zA-Z0-9]{6}|[a-f0-9]{10})$/.test(path.basename(base)) &&
  path.basename(path.dirname(base)) === "Project Chayka";
const managedArt = (file) => managed(path.dirname(file));
// Probe only the known index files. Ignore empty exports, directories and paths escaping the pack.
const columns = {
  clubs: "nickname",
  teams: "name",
  players: "birth_date",
  coaches: "last_name",
  ratings: "game_id",
  nations: "nation",
  leagues: "key",
  portraits: "source_id",
};
function hasIndex(dir) {
  if (!dir || typeof dir !== "string" || !path.isAbsolute(dir)) return false;
  try {
    const root = fs.realpathSync(dir);
    return tables.some((t) => {
      const file = inside("data/" + t + ".csv", root);
      if (!file) return false;
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size >= 2e7) return false;
      const fd = fs.openSync(file, "r");
      try {
        const buffer = Buffer.alloc(8192);
        const [header, ...rows] = buffer
          .subarray(0, fs.readSync(fd, buffer))
          .toString("utf8")
          .replace(/^\uFEFF/, "")
          .split(/\r?\n/);
        return (
          header.split(",").some((c) => c.replaceAll('"', "").trim() === columns[t]) &&
          rows.some((r) => r.trim())
        );
      } finally {
        fs.closeSync(fd);
      }
    });
  } catch {
    return false;
  }
}
function discover(base, profile) {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(path.join(profile, "art.json"), "utf8")).folder;
  } catch (e) {
    if (e.code !== "ENOENT") warning = "Your saved folder setting could not be read.";
  }
  if (saved === null) return null;
  if (hasIndex(saved)) return saved;
  if (saved !== undefined)
    warning =
      "The saved folder is missing or incomplete. Check the roster source before starting a career.";
  const parent = path.dirname(base);
  const candidates = [path.join(profile, "Chayka Assets")];
  if (managed(base)) candidates.push(path.join(parent, "Chayka Assets"));
  candidates.push(path.join(base, "Chayka Assets"));
  if (path.basename(base) === "Chayka-Local" && path.basename(parent) === "release")
    candidates.push(path.resolve(base, "../../Chayka Assets"));
  const found = candidates.find(hasIndex);
  if (found) return found;
  // beta.39 could find art beside its executable without saving a preference.
  if (managed(base)) {
    try {
      const packs = fs
        .readdirSync(parent, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => path.join(parent, e.name))
        .filter(
          (b) => b !== base && managed(b) && fs.existsSync(path.join(b, "Project Chayka.exe")),
        )
        .map((b) => path.join(b, "Chayka Assets"))
        .filter(hasIndex);
      if (packs.length === 1) return packs[0];
      if (packs.length > 1)
        warning = "Multiple earlier artwork folders were found. Choose the one you want.";
    } catch {
      warning = "Earlier artwork folders could not be checked.";
    }
  }
  return null;
}
exports.start = (win) => {
  const base = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
  try {
    use(discover(base, app.getPath("userData")));
  } catch {
    warning = "The artwork folder is no longer available.";
  }
  protocol.handle(scheme, async (r) => {
    const body = await picture(r.url).catch(() => null);
    return body
      ? new Response(body, { headers: { "content-type": "image/png" } })
      : new Response(null, { status: 404 });
  });
  const savedMetadata = preferences().nhlFolder;
  metadataFolder =
    typeof savedMetadata === "string" && path.isAbsolute(savedMetadata) ? savedMetadata : null;
  ipcMain.handle("art:read", read);
  ipcMain.handle("art:nhl", async (_, action) => {
    if (action === "refresh") {
      pictures.clear();
      return read();
    }
    if (action === "forget") {
      setPreference({ nhlFolder: null });
      metadataFolder = null;
      return read();
    }
    if (action !== "choose") throw Error("Unknown NHL metadata action");
    const r = await dialog.showOpenDialog(win, {
      title: "Choose NHL metadata folder",
      properties: ["openDirectory"],
    });
    if (r.canceled) return null;
    const chosen = fs.realpathSync(r.filePaths[0]);
    if (!artworkMetadata(chosen))
      throw Error("Choose a folder with a verified NHL metadata snapshot.");
    setPreference({ nhlFolder: chosen });
    metadataFolder = chosen;
    return read();
  });
  ipcMain.handle("art:choose", async () => {
    const r = await dialog.showOpenDialog(win, {
      title: "Choose your art folder",
      properties: ["openDirectory"],
    });
    if (r.canceled) return null;
    const root = r.filePaths[0];
    const selected = hasIndex(root) ? root : path.join(root, "Chayka Assets");
    if (!hasIndex(selected))
      throw Error(
        "Choose Chayka Assets or its parent. The data directory needs at least one readable CSV table with records.",
      );
    const canonical = fs.realpathSync(selected);
    setPreference({ folder: canonical });
    use(canonical);
    warning = "";
    return read();
  });
  ipcMain.handle("art:forget", () => {
    setPreference({ folder: null });
    use(null);
    warning = "";
    return read();
  });
};
