import fs from "node:fs";
import path from "node:path";
export const sources = Object.fromEntries(
  fs
    .readFileSync(new URL("league-sources.txt", import.meta.url), "utf8")
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split(" ")),
);
export const status = {
  ahl: "403 prior report",
  ohl: 403,
  whl: 403,
  qmjhl: 403,
  chl: 403,
  elh: 403,
  liiga: 403,
  wjc: 429,
  wm: 429,
  ww: 429,
  four: "not found",
};
function clean(s) {
  return s
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
}
function ref(s, base) {
  try {
    const u = new URL(clean(s), base);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}
export function extract(s, url) {
  const images = [],
    links = [],
    rows = [];
  for (const [tag] of s.matchAll(/<img\b[^>]*>/gi)) {
    const src = tag.match(/\bsrc="([^"]+)"/)?.[1];
    if (src && ref(src, url))
      images.push([clean(tag.match(/\balt="([^"]*)"/)?.[1] ?? ""), ref(src, url)]);
  }
  for (const [, href, body] of s.matchAll(/<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const src = body.match(/<img[^>]*\bsrc="([^"]+)"/)?.[1];
    const link = ref(href, url);
    if (link && (src || /teams?\/|joukkueet|\/lag\/|\/schools\//.test(link)))
      links.push([clean(body).slice(0, 80), link, src ? ref(src, url) : ""]);
  }
  for (const [tr] of s.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) rows.push(clean(tr).slice(0, 140));
  return { images, links, rows };
}
export async function pages(dir) {
  const data = {};
  const queue = Object.entries(sources);
  for (const [id, url] of queue) {
    if (id === "nhl" || status[id]) continue;
    const file = path.join(dir, id + "-20261230.json");
    if (fs.existsSync(file)) {
      const v = (data[id] = JSON.parse(fs.readFileSync(file, "utf8")));
      if (
        new URL(v.url).protocol !== "https:" ||
        !(Date.parse(v.retrieved) < Date.parse("2026-12-31T05:00:00Z"))
      )
        throw Error("Invalid source date or URL: " + id);
      if (id === "del" || id === "mestis") {
        for (const link of new Set(v.links.map((a) => a[1]))) {
          const m = link.match(
            id === "del"
              ? /^https:\/\/www\.penny-del\.org\/teams\/([a-z0-9-]+)\/kader$/
              : /^https:\/\/mestis\.fi\/fi\/joukkueet\/([a-z0-9-]+)\/$/,
          );
          if (m && !Object.values(sources).includes(link)) queue.push([id + "-" + m[1], link]);
        }
      }
    }
  }
  return data;
}
