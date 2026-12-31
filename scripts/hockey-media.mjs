import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const root = path.resolve(process.argv[2]),
  dir = path.join(root, "media");
for (let p = root; ; p = path.dirname(p)) {
  assert(!fs.existsSync(path.join(p, ".git")));
  if (path.dirname(p) === p) break;
}
fs.mkdirSync(dir, { recursive: true });
const read = (n) => JSON.parse(fs.readFileSync(path.join(root, "source", n + ".json"))).response;
const file = path.join(dir, "index.json"),
  cache = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
const leagues = read("leagues");
for (const [league, team] of [
  [256, 2260],
  [62, 721],
  [14, 184],
]) {
  for (const [kind, row] of [
    ["leagues", leagues.find((l) => l.id === league)],
    ["teams", read("teams-" + league).find((t) => t.id === team)],
  ]) {
    const url = row?.logo;
    if (!url || url !== "https://media.api-sports.io/hockey/" + kind + "/" + row.id + ".png")
      continue;
    const key = kind + "-" + row.id;
    if (cache[key]?.expires > Date.now() && fs.existsSync(path.join(dir, key + ".png"))) continue;
    await wait(1400);
    const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
    const mime = r.headers.get("content-type")?.split(";")[0];
    console.log(url, r.status, mime);
    if (r.status === 429) process.exit(1);
    if (!r.ok || mime !== "image/png") continue;
    const image = Buffer.from(await r.arrayBuffer());
    if (
      image.length < 32 ||
      image.length > 512000 ||
      image.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      image.readUInt32BE(16) > 2048 ||
      image.readUInt32BE(20) > 2048
    )
      continue;
    fs.writeFileSync(path.join(dir, key + ".png"), image);
    cache[key] = {
      url,
      mime,
      credit: "API-Sports • local identification only",
      fetched: Date.now(),
      expires: Date.now() + 3 * 86400000,
      sha256: createHash("sha256").update(image).digest("hex"),
    };
    fs.writeFileSync(file, JSON.stringify(cache, null, 2));
  }
}
