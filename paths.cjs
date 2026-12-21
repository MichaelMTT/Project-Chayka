const path = require("node:path"),
  fs = require("node:fs/promises");
async function setup({ app, ipcMain, dialog }) {
  const config = path.join(app.getPath("userData"), "locations.json");
  const faceoff = path.join(app.getPath("documents"), "CrossCrease", "Faceoff");
  const defaults = {
    saves: path.join(faceoff, "_SaveData", "PPSA34063"),
    game: (
      await fs
        .readFile(path.join(faceoff, "game_path.txt"), "utf8")
        .catch(() => "")
    ).trim(),
  };
  const paths = {
    ...defaults,
    ...JSON.parse(await fs.readFile(config, "utf8").catch(() => "{}")),
  };
  ipcMain.handle("locations", async (_, key) => {
    if (key === "defaults") Object.assign(paths, defaults);
    else if (["game", "saves"].includes(key)) {
      const [folder] = (
        await dialog.showOpenDialog({
          defaultPath: paths[key],
          properties: ["openDirectory"],
        })
      ).filePaths;
      if (!folder) return paths;
      const files = await fs.readdir(folder);
      if (
        key === "game"
          ? !files.includes("Data") || !files.includes("eboot.bin")
          : !files.some((n) => /^BeAGM\d+$/.test(n))
      )
        throw Error(
          key === "game"
            ? "Choose the folder containing Data and eboot.bin."
            : "Choose the parent folder containing BeAGM slots.",
        );
      paths[key] = folder;
    } else return paths;
    await fs.writeFile(config, JSON.stringify(paths));
    return paths;
  });
  ipcMain.handle("crest", async (_, id) => {
    if (!Number.isInteger(id) || id < 0 || id >= 10000) return null;
    const data = await fs
      .readFile(path.join(app.getPath("userData"), "team-art", id + ".png"))
      .catch(() => null);
    return data ? "data:image/png;base64," + data.toString("base64") : null;
  });
  const assets = path.join(app.getPath("userData"), "gallery");
  ipcMain.handle("gallery", async (_, id) => {
    if (id === "logos")
      return (
        await fs
          .readdir(path.join(app.getPath("userData"), "team-art"))
          .catch(() => [])
      )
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
