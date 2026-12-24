const path = require("node:path"),
  fs = require("node:fs/promises");
async function setup({ app, ipcMain, dialog }) {
  const config = path.join(app.getPath("userData"), "locations.json");
  const { valid, discover } = require("./discovery.cjs");
  const saved = await fs
    .readFile(config, "utf8")
    .then(JSON.parse)
    .catch(() => ({}));
  const paths = await discover(saved ?? {}, app.getPath("documents"));
  const scope = async () => {
    paths.mediaKey = await require("./discovery.cjs").mediaKey(paths.game);
  };
  await scope();
  const persist = async () => {
    await fs.writeFile(config + ".tmp", JSON.stringify(paths));
    await fs.rename(config + ".tmp", config);
  };
  if (Object.values(paths).every(Boolean)) await persist();
  ipcMain.handle("locations", async (_, key) => {
    if (key === "defaults")
      Object.assign(paths, await discover({}, app.getPath("documents")));
    else if (["game", "saves", "faceoff"].includes(key)) {
      const [folder] = (
        await dialog.showOpenDialog({
          defaultPath: paths[key] || undefined,
          properties: ["openDirectory"],
        })
      ).filePaths;
      if (!folder) return paths;
      if (!(await valid(key, folder)))
        throw Error(
          {
            game: "Choose the folder with Data and eboot.bin.",
            faceoff:
              "Choose the Faceoff root with builds/rc15 and cfgGlobal.json.",
            saves: "Choose the folder with complete BeAGM or Profile0 slots.",
          }[key],
        );
      paths[key] = folder;
      if (key === "faceoff")
        Object.assign(paths, await discover(paths, app.getPath("documents")));
    } else return paths;
    await scope();
    await persist();
    return paths;
  });
  const media = () =>
    path.join(app.getPath("userData"), "media", paths.mediaKey);
  ipcMain.handle("crest", async (_, id) => {
    if (!Number.isInteger(id) || id < 0 || id >= 10000) return null;
    const data = await fs
      .readFile(path.join(media(), "team-art", id + ".png"))
      .catch(() => null);
    return data ? "data:image/png;base64," + data.toString("base64") : null;
  });

  ipcMain.handle("gallery", async (_, id) => {
    const assets = path.join(media(), "gallery");
    if (id === "logos")
      return (await fs.readdir(path.join(media(), "team-art")).catch(() => []))
        .filter((s) => /^\d+\.png$/.test(s))
        .map((s) => Number.parseInt(s))
        .sort((a, b) => a - b);
    if (!id)
      return JSON.parse(
        await fs
          .readFile(path.join(assets, "index.json"), "utf8")
          .catch(() => "[]"),
      );
    if (!/^[0-9a-f]{64}$/.test(id)) throw Error("Unknown asset");
    return (
      "data:image/png;base64," +
      (await fs.readFile(path.join(assets, id + ".png"))).toString("base64")
    );
  });
  return paths;
}
module.exports = { setup };
