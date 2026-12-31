// Development launcher. Keep the separate profile even after a restart.
const { app } = require("electron"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const file = fs.realpathSync(process.argv[2]);
const pack = JSON.parse(fs.readFileSync(file, "utf8"));
assert.equal(pack.schema, 1);
const base = path.join(path.dirname(file), "private-profile");
const dir = path.join(base, "Project Chayka");
fs.mkdirSync(dir, { recursive: true });
assert.notEqual(
  fs.realpathSync(base).toLowerCase(),
  fs.realpathSync(app.getPath("appData")).toLowerCase(),
);
app.setPath("appData", base);
app.setPath("userData", dir);
app.setPath("sessionData", dir);
const setting = path.join(dir, "art.json");
if (!fs.existsSync(setting)) {
  // Accept only a companion coverage index for exactly these team and player tables.
  const link = path.join(path.dirname(file), "artwork.json");
  const initial = { folder: pack.folder };
  if (fs.existsSync(link)) {
    const { directory } = JSON.parse(fs.readFileSync(link, "utf8"));
    const report = JSON.parse(fs.readFileSync(path.join(directory, "coverage.json"), "utf8"));
    assert.equal(report.schema, 1);
    assert.equal(report.rights, "user-supplied-local-only");
    assert.equal(
      fs.realpathSync(path.join(directory, "Chayka Assets")),
      fs.realpathSync(pack.folder),
    );
    for (const key of ["teams", "players"]) {
      const name = key + ".csv";
      const hash = require("node:crypto")
        .createHash("sha256")
        .update(fs.readFileSync(path.join(pack.folder, "data", name)))
        .digest("hex");
      assert.equal(hash, pack.inputs[key]);
      assert.equal(report.indexSha256[name], hash);
    }
    initial.nhlFolder = path.join(directory, "NHL Metadata");
    assert(require("../src/main/chayka-art-pack.cjs").artworkMetadata(initial.nhlFolder));
  }
  fs.writeFileSync(setting, JSON.stringify(initial), { flag: "wx" });
}
app.chaykaSports = require("./hockey-preview.cjs").loadSports(path.dirname(file));
require("../src/main/chayka.cjs");
