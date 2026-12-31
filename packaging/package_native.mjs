// Builds the Windows package of the independent game: Electron, one page and its workers.
// Run through "npm run package". Writes to release/, which is never committed.
//   release/Project-Chayka-<version>-win-x64/       the app folder, also usable as it is
//   release/Project-Chayka-<version>-portable.zip
//   release/Project-Chayka-Setup.exe                per-user installer
import cleanup from "../src/main/chayka-cleanup.cjs";
import updates from "../src/main/chayka-files.cjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  createReadStream,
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
const privateTest = process.argv.includes("--private-test");
const out = path.resolve(privateTest ? "trials/private-tester/runtime" : "release"),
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
    name: privateTest ? "project-chayka-private-test" : "project-chayka",
    productName: privateTest ? "Project Chayka Private Test" : "Project Chayka",
    ...(privateTest && { chaykaPrivate: true }),
    version,
    main: "src/main/chayka.cjs",
  }),
);
for (const f of [
  "chayka.cjs",
  "chayka-smoke.cjs",
  "chayka-art.cjs",
  "chayka-art-pack.cjs",
  "chayka-preload.cjs",
  "chayka-update.cjs",
  "chayka-files.cjs",
  "chayka-github.cjs",
  "chayka-cleanup.cjs",
])
  cpSync(`src/main/${f}`, path.join(app, "src/main", f));
cpSync("dist/franchise", path.join(app, "dist/franchise"), { recursive: true });
for (const f of ["barlow-condensed-LICENSE.txt", "archivo-LICENSE.txt"])
  cpSync(`public/${f}`, path.join(app, f));

// Never redistribute local artwork or roster databases.
if (existsSync(path.join(root, "Chayka Assets"))) throw Error("Unexpected local assets");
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
    !/^(package\.json|src\/main\/chayka(-smoke|-art(?:-pack)?|-preload|-update|-files|-github|-cleanup)?\.cjs|(barlow-condensed|archivo)-LICENSE\.txt|dist\/franchise\/.+\.(html|js|css|woff2?|svg|png))$/.test(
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
cleanup.record(root);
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
// PrivateSetup consumes only this offline ZIP. Never build an update index or public setup for it.
if (privateTest) {
  console.log("Private test runtime", zip);
  process.exit(0);
}
const metadata = path.join(out, "SetupVersion.cs");
if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version)) throw Error("Invalid package version");
writeFileSync(
  metadata,
  `using System.Reflection;
[assembly: AssemblyProduct("Project Chayka")]
[assembly: AssemblyFileVersion("${version.split("-")[0]}.0")]
[assembly: AssemblyInformationalVersion("${version}")]
`,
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
    metadata,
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
sums.push(updates.indexZip(zip, version));
writeFileSync(path.join(out, "SHA256SUMS.txt"), sums.join("\n") + "\n");
console.log(files.length + " app files");
for (const f of [zip, setup])
  console.log(path.basename(f), (statSync(f).size / 1e6).toFixed(1) + " MB");

if (process.env.GITHUB_ACTIONS) {
  const { previousVersion, verifyUpgrade } = await import("./verify-upgrade.mjs");
  const previous = previousVersion(version, process.env.CHAYKA_PREVIOUS);
  await verifyUpgrade(zip, version, sums.at(-1), previous);
}
