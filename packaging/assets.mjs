import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// This release is the immutable source for both developer checkouts and CI.
const tag = "v0.5.4-beta.1";
const archive = "Project-Chayka-0.5.4-beta.1-portable.zip";
const zipHash = "06ad929f462be894cf64123e8d04c66c997e7dc0417d6fbdda7f643f600e941c";
const bundle = {
  count: 17861,
  sha256: "4fe70a6f483f3b2f53808577fd015d1371bd1d065753e2089995a9df5acc6c6e",
};
export const assets = "Chayka Assets";
const sha = () => createHash("sha256");

export function inventory(folder) {
  if (!lstatSync(folder).isDirectory()) throw Error("Expected a regular asset directory");
  const files = [];
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile()) files.push(path.relative(folder, file).split(path.sep).join("/"));
      else throw Error("Unexpected asset link or special file: " + entry.name);
    }
  }
  visit(folder);
  const hash = sha();
  for (const file of files.sort()) {
    const sum = sha()
      .update(readFileSync(path.join(folder, file)))
      .digest("hex");
    hash.update(JSON.stringify([file, sum]) + "\n");
  }
  return { count: files.length, sha256: hash.digest("hex") };
}

export function verifyAssets(folder, expected = bundle) {
  const actual = inventory(folder);
  if (actual.count !== expected.count || actual.sha256 !== expected.sha256)
    throw Error(
      "Asset mismatch in " +
        folder +
        " (" +
        actual.count +
        " files). Preserve local edits and restore the complete asset set before packaging.",
    );
  console.log(actual.count + " asset files verified in " + folder);
}

export async function ensureAssets() {
  if (existsSync(assets)) return verifyAssets(assets);
  mkdirSync("release", { recursive: true });
  const stage = mkdtempSync(path.resolve("release/assets-"));
  try {
    let zip = path.resolve("release", archive);
    if (!existsSync(zip)) {
      zip = path.join(stage, archive);
      const installed = path.join(
        process.env.ProgramFiles || "C:/Program Files",
        "GitHub CLI",
        "gh.exe",
      );
      execFileSync(
        existsSync(installed) ? installed : "gh",
        [
          "release",
          "download",
          tag,
          "--repo",
          "MichaelMTT/Project-Chayka",
          "--pattern",
          archive,
          "--output",
          zip,
        ],
        { stdio: "inherit" },
      );
    }
    const hash = sha();
    for await (const part of createReadStream(zip)) hash.update(part);
    if (hash.digest("hex") !== zipHash) throw Error("Incorrect SHA-256 for " + archive);
    // Claim a new directory exclusively. Never merge into a developer’s existing folder.
    mkdirSync(assets);
    // Extract only the pinned data and artwork, never the old application.
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `
   $ErrorActionPreference='Stop'
   Add-Type -AssemblyName System.IO.Compression.FileSystem
   $zip=[IO.Compression.ZipFile]::OpenRead($env:CHAYKA_ZIP)
   $root=[IO.Path]::Combine($env:CHAYKA_STAGE,'Chayka Assets') + [IO.Path]::DirectorySeparatorChar
   try {
    foreach($entry in $zip.Entries) {
     $name=$entry.FullName.Replace([char]92,[char]47)
     if (!$name.StartsWith('Chayka Assets/') -or $name.EndsWith('/')) {continue}
     $file=[IO.Path]::GetFullPath([IO.Path]::Combine($env:CHAYKA_STAGE,$name))
     if (!$file.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)) {throw 'Invalid asset path'}
     [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
     [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file)
    }
   } finally {$zip.Dispose()}
  `,
      ],
      { env: { ...process.env, CHAYKA_STAGE: process.cwd(), CHAYKA_ZIP: zip }, stdio: "inherit" },
    );
    verifyAssets(assets);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await ensureAssets();
