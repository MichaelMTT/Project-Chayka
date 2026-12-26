// Shows pictures from a folder the user chose. They are read from there each time and never copied.
const { app, dialog, ipcMain, nativeImage, protocol } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");

const scheme = "chayka-art";
const tables = ["clubs", "teams", "players", "nations", "coaches", "ratings"];
// Has to run before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, secure: true } }]);

const setting = () => path.join(app.getPath("userData"), "art.json");
let folder = null;
const pictures = new Map();
function use(dir) {
  folder = dir && fs.realpathSync(dir);
  pictures.clear();
}
/** The path of a file inside the folder, or null. Links that lead out of it do not count. */
function inside(name) {
  try {
    const file = fs.realpathSync(path.join(folder, name));
    const rel = path.relative(folder, file);
    return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? file : null;
  } catch {
    return null;
  }
}
function read() {
  if (!folder) return null;
  const out = {};
  for (const t of tables) {
    const file = inside(`data/${t}.csv`);
    if (file && fs.statSync(file).size < 2e7) out[t] = fs.readFileSync(file, "utf8");
  }
  return { name: path.basename(folder), tables: out };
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
exports.start = (win) => {
  try {
    use(JSON.parse(fs.readFileSync(setting(), "utf8")).folder);
  } catch {
    const base = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
    // A local development build in release/Chayka-Local shares the project's art.
    const projectBuild =
      path.basename(base) === "Chayka-Local" && path.basename(path.dirname(base)) === "release";
    const adjacent = path.join(base, "Chayka Assets");
    const local =
      projectBuild && !fs.existsSync(adjacent)
        ? path.resolve(base, "../../Chayka Assets")
        : adjacent;
    if (fs.existsSync(path.join(local, "data", "clubs.csv"))) use(local);
  }
  protocol.handle(scheme, async (r) => {
    const body = await picture(r.url).catch(() => null);
    return body
      ? new Response(body, { headers: { "content-type": "image/png" } })
      : new Response(null, { status: 404 });
  });
  ipcMain.handle("art:read", read);
  ipcMain.handle("art:choose", async () => {
    const r = await dialog.showOpenDialog(win, {
      title: "Choose your art folder",
      properties: ["openDirectory"],
    });
    if (r.canceled) return null;
    use(r.filePaths[0]);
    fs.writeFileSync(setting(), JSON.stringify({ folder }));
    return read();
  });
  ipcMain.handle("art:forget", () => {
    use(null);
    fs.writeFileSync(setting(), JSON.stringify({ folder: null }));
  });
};
