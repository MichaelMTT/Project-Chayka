const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const hash = (b) => require("node:crypto").createHash("sha256").update(b).digest("hex");
exports.loadSports = (dir) => {
  const file = path.join(dir, "sports.json");
  if (!fs.existsSync(file)) return;
  const { schema, edition, fields, games } = JSON.parse(fs.readFileSync(file));
  assert(schema === 1 && edition === hash(JSON.stringify({ fields, games })));
  const unique = (rows) => {
    for (const key of ["name", "id"])
      assert.equal(new Set(rows.map((r) => r[key])).size, rows.length);
  };
  unique(fields);
  for (const w of fields) {
    assert(/^apisports-\d+$/.test(w.id) && w.name && w.clubs.length >= 2 && w.clubs.length <= 64);
    unique(w.clubs);
    for (const c of w.clubs)
      assert(
        c.name &&
          /^apisports-team-\d+$/.test(c.id) &&
          Array.isArray(c.players) &&
          !c.players.length,
      );
  }
  const images = {},
    base = path.resolve(dir, "../media");
  try {
    const cache = JSON.parse(fs.readFileSync(path.join(base, "index.json")));
    for (const [key, name] of Object.entries({
      "leagues-62": "USHL",
      "leagues-14": "Mestis",
      "teams-721": "USHL/Chicago Steel",
      "teams-184": "Mestis/Hermes",
      "leagues-256": "NCAA",
      "teams-2260": "NCAA/Boston College",
    })) {
      const info = cache[key];
      if (
        !(info?.expires > Date.now()) ||
        info.mime !== "image/png" ||
        info.url !== "https://media.api-sports.io/hockey/" + key.replace("-", "/") + ".png"
      )
        continue;
      const file = path.join(base, key + ".png");
      if (!fs.existsSync(file) || fs.statSync(file).size > 512000) continue;
      const b = fs.readFileSync(file);
      if (hash(b) === info.sha256 && b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
        images[name] = "data:image/png;base64," + b.toString("base64");
    }
  } catch {
    /* Optional media. Retain local artwork or text. */
  }
  return { edition, fields, games, images };
};
