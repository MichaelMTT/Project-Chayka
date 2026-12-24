// Private release transport. Never persist credentials or forward them to a CDN.
const path = require("node:path");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const { pipeline } = require("node:stream/promises");
const api = "https://api.github.com/repos/MichaelMTT/blue-line/releases";
async function credentials() {
  const pf = process.env.ProgramFiles || "C:/Program Files";
  for (const [exe, args, input] of [
    [
      path.join(pf, "GitHub CLI", "gh.exe"),
      ["auth", "token", "--hostname", "github.com"],
      "",
    ],
    [
      path.join(pf, "Git", "cmd", "git.exe"),
      ["credential", "fill"],
      "protocol=https\nhost=github.com\npath=MichaelMTT/blue-line.git\n\n",
    ],
  ]) {
    if (!fs.existsSync(exe)) continue;
    const value = await new Promise((resolve) => {
      const child = execFile(
        exe,
        args,
        {
          windowsHide: true,
          timeout: 15000,
          cwd: pf,
          env: {
            ...process.env,
            GIT_TERMINAL_PROMPT: "0",
            GCM_INTERACTIVE: "never",
            GH_PROMPT_DISABLED: "1",
          },
        },
        (error, stdout) => resolve(error ? "" : stdout),
      );
      child.stdin.on("error", () => {});
      child.stdin.end(input);
    });
    const token = input
      ? value.match(/^password=([^\r\n]+)/m)?.[1]
      : value.trim();
    if (token) return token;
  }
  throw Error(
    "Private updates need GitHub access. Sign in with GitHub CLI (gh auth login) or Git for Windows and retry.",
  );
}
async function request(asset, auth = credentials, send = fetch) {
  if (asset && !Number.isSafeInteger(asset.id))
    throw Error("Invalid GitHub asset.");
  const token = await auth();
  const signal = AbortSignal.timeout(asset ? 600000 : 30000);
  const headers = {
    "User-Agent": "Blue-Line-Desktop",
    Accept: asset ? "application/octet-stream" : "application/vnd.github+json",
    Authorization: "Bearer " + token,
  };
  let response = await send(api + (asset ? "/assets/" + asset.id : "/latest"), {
    headers,
    redirect: "manual",
    signal,
  });
  if (asset && response.status === 302) {
    const next = new URL(response.headers.get("location"));
    if (
      next.protocol !== "https:" ||
      ![
        "release-assets.githubusercontent.com",
        "objects.githubusercontent.com",
      ].includes(next.hostname)
    )
      throw Error("Unexpected installer download host.");
    response = await send(next, { redirect: "error", signal });
  }
  if (!response.ok)
    throw Error(
      "GitHub returned " +
        response.status +
        ". Check your connection and private repository access.",
    );
  return response;
}
async function download(asset, file, onProgress) {
  const response = await request(asset);
  let size = 0;
  try {
    await pipeline(
      response.body,
      async function* (chunks) {
        for await (const chunk of chunks) {
          size += chunk.length;
          if (size > asset.size) throw Error("Installer exceeds release size.");
          onProgress(Math.floor((100 * size) / asset.size));
          yield chunk;
        }
      },
      fs.createWriteStream(file, { flags: "wx" }),
    );
  } catch (e) {
    if (e.code !== "EEXIST") await fs.promises.unlink(file).catch(() => {});
    throw Error("Download interrupted. Retry.");
  }
}
module.exports = { request, download };
