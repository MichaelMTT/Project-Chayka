const path = require("node:path"),
  fs = require("node:fs/promises");
async function valid(key, dir) {
  if (!dir || typeof dir !== "string" || !path.isAbsolute(dir)) return false;
  const file = async (n) => {
    const s = await fs.stat(path.join(dir, n));
    return s.isFile() && s.size > 0;
  };
  try {
    if (key === "game")
      return (
        (await file("eboot.bin")) &&
        (await fs.stat(path.join(dir, "Data"))).isDirectory()
      );
    if (key === "faceoff")
      return (
        (await file("builds/rc15/kyty_emulator.exe")) &&
        (await file("builds/rc15/cfgGlobal.json"))
      );
    if (key === "saves") {
      for (const name of await fs.readdir(dir)) {
        if (!/^(Profile0|BeAGM\d+)$/.test(name)) continue;
        try {
          if (
            (await file(name + "/DATA")) &&
            (await file(name + "/INDEX")) &&
            (await file(name + "/NAME")) &&
            (await file(name + "/sce_sys/param.bin"))
          )
            return true;
        } catch {}
      }
    }
  } catch {}
  return false;
}
async function running() {
  const exe = process.env.BLUE_POWERSHELL || "powershell.exe";
  return new Promise((resolve) =>
    require("node:child_process").execFile(
      exe,
      [
        "-NoProfile",
        "-Command",
        "Get-Process -Name Faceoff,kyty_emulator -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }",
      ],
      { windowsHide: true, timeout: 5000 },
      (_, s) =>
        resolve(
          s
            .split(/\r?\n/)
            .filter((p) => p && !/[\\/]trials[\\/]blueline-/i.test(p))
            .map((p) =>
              /kyty_emulator.exe$/i.test(p)
                ? path.resolve(path.dirname(p), "../..")
                : path.dirname(p),
            ),
        ),
    ),
  );
}
async function discover(saved, docs, active = undefined, env = process.env) {
  const roots = [
    saved.faceoff,
    ...(active ?? (await running())),
    env.FACEOFF_HOME,
    env.CROSSCREASE_HOME,
    ...[docs, env.LOCALAPPDATA, env.APPDATA, env.ProgramFiles]
      .filter(Boolean)
      .map((p) => path.join(p, "CrossCrease", "Faceoff")),
  ].filter(Boolean);
  const pick = async (k, candidates) => {
    for (const p of new Set(candidates))
      if (await valid(k, p)) return path.resolve(p);
    return "";
  };
  const faceoff = await pick("faceoff", roots);
  const metadata = await Promise.all(
    roots.map(async (p) => {
      try {
        const raw = (await fs.readFile(path.join(p, "game_path.txt"), "utf8"))
          .trim()
          .replace(/^"|"$/g, "");
        return raw ? path.resolve(p, raw) : "";
      } catch {
        return "";
      }
    }),
  );
  return {
    faceoff,
    game: await pick("game", [saved.game, ...metadata, env.NHL27_GAME]),
    saves: await pick("saves", [
      saved.saves,
      ...roots.map((p) => path.join(p, "_SaveData/PPSA34063")),
      env.NHL27_SAVES,
    ]),
  };
}
module.exports = { valid, discover };
