// Offline identity fields only. Never copy a provider snapshot into the installer.
import fs from "node:fs";
import path from "node:path";
import metadata from "../src/main/chayka-art-pack.cjs";

const folder = path.join(process.argv[2], "NHL Metadata");
const { players, localBindings } = metadata.artworkMetadata(folder);
const { createdAt } = metadata.readPack(folder).manifest;
const payload = {
  schema: 1,
  provider: "nhl-api",
  league: "NHL",
  clubs: [],
  localBindings,
  players: players.map(({ nhlId, name, birthDate }) => ({
    nhlId,
    observations: [{ kind: "roster", name, birthDate }],
  })),
};
const manifest = { schema: 1, createdAt, sha256: metadata.digest(payload) };
fs.mkdirSync("trials/private-tester", { recursive: true });
fs.writeFileSync("trials/private-tester/identity.json", JSON.stringify({ manifest, payload }), {
  flag: "wx",
});
