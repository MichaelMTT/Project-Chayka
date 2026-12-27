const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const client_id = "Iv23lidtnrcV5Bqcafc7";
const api = "https://api.github.com";
const repo = "/repos/MichaelMTT/Project-Chayka/releases";
const grant = "urn:ietf:params:oauth:grant-type:device_code";
async function authorize(post, show, sleep = wait) {
  const info = await post("device/code", { client_id });
  if (!info.device_code || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(info.user_code))
    throw Error("Device authorization unavailable");
  const until = Date.now() + Math.min(info.expires_in, 900) * 1000;
  let interval = Math.max(5, info.interval || 5);
  await show(info.user_code);
  while (Date.now() + interval * 1000 < until) {
    await sleep(interval * 1000);
    const result = await post("oauth/access_token", {
      client_id,
      device_code: info.device_code,
      grant_type: grant,
    });
    if (result.access_token) return result;
    if (result.error === "slow_down") interval = Math.max(interval + 5, result.interval || 0);
    else if (result.error !== "authorization_pending") break;
  }
  throw Error("Sign-in stopped");
}
async function download(
  request,
  token,
  asset,
  start = 0,
  length = asset.size,
  partial = false,
  received,
) {
  if (
    !Number.isSafeInteger(asset.id) ||
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > 512 * 1024 * 1024 ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start + length > asset.size
  )
    throw Error("Invalid asset");
  const end = start + length - 1;
  const headers = { Accept: "application/octet-stream", "Accept-Encoding": "identity" };
  if (partial) headers.Range = "bytes=" + start + "-" + end;
  const signal = AbortSignal.timeout(600000);
  const options = { redirect: "manual", signal };
  let r = await request(api + repo + "/assets/" + asset.id, {
    ...options,
    headers: { ...headers, Authorization: "Bearer " + token },
  });
  if (r.status === 302) {
    const dest = new URL(r.headers.get("location"));
    if (
      dest.protocol !== "https:" ||
      !dest.hostname.endsWith(".githubusercontent.com") ||
      dest.username ||
      dest.password
    )
      throw Error("Unknown asset host");
    r = await request(dest, { ...options, headers });
  }
  if (
    r.status !== (partial ? 206 : 200) ||
    (partial && r.headers.get("content-range") !== "bytes " + start + "-" + end + "/" + asset.size)
  ) {
    await r.body?.cancel();
    throw Error("Invalid download response");
  }
  const result = Buffer.alloc(length);
  let n = 0;
  for await (const chunk of r.body) {
    if (n + chunk.length > length) throw Error("Oversized response");
    result.set(chunk, n);
    n += chunk.length;
    received?.(chunk.length);
  }
  if (n !== length) throw Error("Incomplete response");
  return result;
}
function github({ safeStorage, shell }, dir, request = fetch) {
  const file = path.join(dir, "github-session.bin");
  let session = null;
  try {
    session = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
  } catch {
    /* First launch or changed Windows account. */
  }
  async function post(route, params) {
    const r = await request("https://github.com/login/" + route, {
      method: "POST",
      redirect: "error",
      headers: { Accept: "application/json" },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw Error("GitHub sign-in unavailable");
    return r.json();
  }
  function save() {
    if (!safeStorage.isEncryptionAvailable()) throw Error("Windows encryption unavailable");
    fs.writeFileSync(file + ".tmp", safeStorage.encryptString(JSON.stringify(session)));
    fs.renameSync(file + ".tmp", file);
  }
  function disconnect() {
    session = null;
    for (const f of [file, file + ".tmp"]) fs.rmSync(f, { force: true });
  }
  function tokens(data) {
    if (!data.access_token) throw Error("Reconnect GitHub");
    return {
      access: data.access_token,
      refresh: data.refresh_token,
      until: Date.now() + 1000 * (data.expires_in || 28800),
    };
  }
  async function access() {
    if (!session) throw Error("Not connected");
    if (Date.now() + 120000 >= session.until) {
      const result = await post("oauth/access_token", {
        client_id,
        grant_type: "refresh_token",
        refresh_token: session.refresh,
      });
      if (result.error) {
        disconnect();
        throw Error("Reconnect GitHub");
      }
      session = { ...tokens(result), login: session.login };
      save();
    }
    return session.access;
  }
  async function get(endpoint) {
    const r = await request(api + endpoint, {
      redirect: "error",
      headers: {
        Authorization: "Bearer " + (await access()),
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(25000),
    });
    if (r.status === 401) disconnect();
    if (!r.ok) throw Error("Cannot read GitHub release");
    return r.json();
  }
  const identity = async () => (await get("/user")).login;
  const releases = async () =>
    (await get(repo + "?per_page=100")).map((r) => ({
      tagName: r.tag_name,
      isDraft: r.draft,
      isPrerelease: r.prerelease,
    }));
  return {
    login: () => session?.login || "",
    identity,
    releases,
    disconnect,
    async connect(display) {
      if (!safeStorage.isEncryptionAvailable()) throw Error("Windows encryption unavailable");
      const data = await authorize(post, async (code) => {
        display(code);
        await shell.openExternal("https://github.com/login/device");
      });
      session = tokens(data);
      try {
        session.login = await identity();
        const list = await releases();
        save();
        return list;
      } catch (e) {
        session = null;
        throw e;
      }
    },
    metadata: (tag) => get(repo + "/tags/" + encodeURIComponent(tag)),
    async index(meta) {
      const asset = meta.assets.find((a) => a.name === "SHA256SUMS.txt");
      if (!asset || asset.size > 16 * 1024 * 1024) throw Error("Missing update index");
      return (await download(request, await access(), asset)).toString("utf8");
    },
    async range(asset, start, length, received) {
      return download(request, await access(), asset, start, length, true, received);
    },
  };
}
module.exports = { github, authorize, download };
