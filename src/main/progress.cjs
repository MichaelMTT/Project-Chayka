const fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("./media.cjs");
const valid = /^[\da-f]{64}\.[\da-f]{64}$/;
function archive(root) {
  async function get(id) {
    if (!valid.test(id)) throw Error("Invalid checkpoint");
    const base = path.join(root, id);
    const info = JSON.parse(
      await fs.readFile(path.join(base, "checkpoint.json"), "utf8"),
    );
    if (
      info.id !== id ||
      !valid.test(info.line) ||
      !/^BeAGM\d+$/.test(info.slot)
    )
      throw Error("Invalid checkpoint metadata");
    return { ...info, folder: path.join(base, info.slot) };
  }
  async function verify(id) {
    const entry = await get(id);
    if ((await version(entry.folder)) !== id) throw Error("Checkpoint changed");
    return entry;
  }
  async function save(folder, d, parent = null) {
    const id = d.version;
    if (
      !valid.test(id) ||
      path.basename(folder) !== d.slot ||
      (await version(folder)) !== id
    )
      throw Error("Save changed, reload first");
    try {
      return await verify(id);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    const line = parent ? (await verify(parent)).line : id;
    await fs.mkdir(root, { recursive: true });
    const stage = await fs.mkdtemp(path.join(root, "pending-"));
    const dest = path.join(stage, d.slot);
    await fs.mkdir(dest);
    for (const f of ["DATA", "INDEX", "NAME", "sce_sys"]) {
      const src = path.join(folder, f);
      if ((await fs.lstat(src)).isSymbolicLink())
        throw Error("Linked files unsupported");
      await fs.cp(src, path.join(dest, f), {
        recursive: true,
        filter: async (p) => !(await fs.lstat(p)).isSymbolicLink(),
      });
    }
    if ((await version(dest)) !== id || (await version(folder)) !== id)
      throw Error("Unstable save");
    const day = parent ? (await get(parent)).date : null;
    const game = d.overview.season.games.find(
      (g) => g.day === day && g.result && g.teams.includes(d.controlledTeam),
    );
    const score = game
      ? [
          d.teams[game.teams[1]],
          game.result.away,
          "at",
          d.teams[game.teams[0]],
          game.result.home,
        ].join(" ")
      : "";
    const info = {
      id,
      parent,
      line,
      score,
      slot: d.slot,
      date: d.overview.simulationDate,
      club: d.teams[d.controlledTeam],
      created: new Date().toISOString(),
    };
    await fs.writeFile(
      path.join(stage, "checkpoint.json"),
      JSON.stringify(info),
    );
    await fs.rename(stage, path.join(root, id));
    return verify(id);
  }
  async function list() {
    const rows = [];
    for (const id of await fs.readdir(root).catch(() => [])) {
      if (valid.test(id)) {
        const { folder, ...row } = await get(id);
        rows.push(row);
      }
    }
    return rows.sort((a, b) => b.created.localeCompare(a.created));
  }
  return { save, list, verify };
}
module.exports = { archive };
