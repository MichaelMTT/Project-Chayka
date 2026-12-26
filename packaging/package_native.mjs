// Builds the Windows package of the independent game: Electron, one page and its workers.
// Run through "npm run package". Writes to release/, which is never committed.
//   release/Project-Chayka-<version>-win-x64/       the app folder, also usable as it is
//   release/Project-Chayka-<version>-portable.zip
//   release/Project-Chayka-Setup.exe                per-user installer
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  createReadStream,
  lstatSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const out = path.resolve("release"),
  name = `Project-Chayka-${version}-win-x64`,
  root = path.join(out, name),
  app = path.join(root, "resources/app");
if (!existsSync("dist/franchise/franchise.html")) throw Error("Run npm run build:game first.");
if (!existsSync("node_modules/electron/dist/electron.exe"))
  throw Error("Electron is not downloaded. Run npx install-electron.");
rmSync(root, { recursive: true, force: true });
cpSync("node_modules/electron/dist", root, { recursive: true });
renameSync(path.join(root, "electron.exe"), path.join(root, "Project Chayka.exe"));
rmSync(path.join(root, "resources/default_app.asar"), { force: true });
mkdirSync(path.join(app, "src/main"), { recursive: true });
writeFileSync(
  path.join(app, "package.json"),
  JSON.stringify({
    name: "project-chayka",
    productName: "Project Chayka",
    version,
    main: "src/main/chayka.cjs",
  }),
);
for (const f of ["chayka.cjs", "chayka-smoke.cjs", "chayka-art.cjs", "chayka-preload.cjs"])
  cpSync(`src/main/${f}`, path.join(app, "src/main", f));
cpSync("dist/franchise", path.join(app, "dist/franchise"), { recursive: true });
cpSync("public/barlow-condensed-LICENSE.txt", path.join(app, "barlow-condensed-LICENSE.txt"));

// Keep the asset folder beside the executable, where chayka-art.cjs discovers it.
const assets = "Chayka Assets";
if (existsSync(assets)) {
  let count = 0;
  cpSync(assets, path.join(root, assets), {
    recursive: true,
    filter(src) {
      const rel = path.relative(assets, src).replaceAll("\\", "/");
      const entry = lstatSync(src);
      if (entry.isDirectory()) return !rel || /^(data|flags|logos|portraits)(\/|$)/.test(rel);
      if (
        !entry.isFile() ||
        !/^(data\/[^/]+\.csv|(flags|logos|portraits)\/.+\.jpe?g|(flags|logos|portraits)\/.+\.png)$/i.test(
          rel,
        )
      )
        return false;
      count++;
      return true;
    },
  });
  console.log(count + " asset files");
}

// Check the application code separately from the asset directory.
const list = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? list(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
const files = list(app);
const home = process.env.USERPROFILE?.replaceAll("\\", "/").toLowerCase();
for (const f of files) {
  const rel = path.relative(app, f).replaceAll("\\", "/");
  if (
    !/^(package\.json|src\/main\/chayka(-smoke|-art|-preload)?\.cjs|barlow-condensed-LICENSE\.txt|dist\/franchise\/.+\.(html|js|css|woff2?|svg|png))$/.test(
      rel,
    )
  )
    throw Error("Unexpected file in the package: " + rel);
  if (home && /\.(js|cjs|html|css|json)$/.test(f)) {
    const text = readFileSync(f, "utf8")
      .replaceAll("\\\\", "/")
      .replaceAll("\\", "/")
      .toLowerCase();
    if (text.includes(home)) throw Error("A local path is in the package: " + rel);
  }
}
const zip = path.join(out, `Project-Chayka-${version}-portable.zip`),
  setup = path.join(out, "Project-Chayka-Setup.exe");
rmSync(zip, { force: true });
// Use the same ZIP implementation as the installer for large artwork collections.
execFileSync(
  "powershell.exe",
  [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    "$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
      "[IO.Compression.ZipFile]::CreateFromDirectory($env:CHAYKA_ROOT, $env:CHAYKA_ZIP, [IO.Compression.CompressionLevel]::Fastest, $false)",
  ],
  { env: { ...process.env, CHAYKA_ROOT: root, CHAYKA_ZIP: zip }, stdio: "inherit" },
);
execFileSync(
  `${process.env.SystemRoot}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`,
  [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/r:System.IO.Compression.dll",
    "/r:System.IO.Compression.FileSystem.dll",
    "/r:Microsoft.CSharp.dll",
    `/resource:${zip},app.zip`,
    `/out:${setup}`,
    "packaging\\Installer.cs",
  ],
  { stdio: "inherit" },
);
const sums = [];
for (const file of [zip, setup]) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  sums.push(hash.digest("hex") + "  " + path.basename(file));
}
writeFileSync(path.join(out, "SHA256SUMS.txt"), sums.join("\n") + "\n");
console.log(files.length + " app files");
for (const f of [zip, setup])
  console.log(path.basename(f), (statSync(f).size / 1e6).toFixed(1) + " MB");
