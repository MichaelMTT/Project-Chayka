import assert from "node:assert/strict";
import { plain } from "../src/renderer/sim/franchise/art.mts";
import { clubNames, verifiedName } from "../src/renderer/sim/franchise/realLeagues.mts";

const decode = (s) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replaceAll("&nbsp;", "");
export function roster(key, page) {
  const rows = [];
  for (const row of page.rows.filter((r) => /^\d+ /.test(r))) {
    const parts = decode(row).match(
      key === "del"
        ? /^(\d+) (.+?) ([A-Z]{3}) ([LR]) (\d+) (\d+) (\d+) (.+)$/
        : /^(\d+) (.+?) (MV|P|H) (\d+)\.(\d+)\.(\d{4}) /,
    );
    if (!parts) continue;
    const [, number, raw, code, a, b, c] = parts;
    const name = raw.replace(/ (\*|\(Ei kokoonpanossa\))/g, "").trim();
    const details =
      key === "del"
        ? {
            nationality: code,
            hand: a,
            age: +b,
            headshot: page.images.find(([alt]) => alt === name)?.[1],
          }
        : {
            position: code,
            birthDate: [c, b.padStart(2, "0"), a.padStart(2, "0")].join("-"),
            annotation: raw.slice(name.length),
          };
    rows.push({ number, name, ...details });
  }
  return rows;
}
export function directory(d) {
  const result = {};
  function add(key, name, logo, more = {}) {
    assert(name && plain(name), key);
    if (logo) assert(logo.startsWith("https://"));
    const list = (result[key] ??= []);
    const id = key + ":club:" + plain(name);
    assert(!list.some((c) => c.id === id), id);
    list.push({ id, name, logo, ...more });
  }
  for (const [key, source, start, count, tail] of [
    ["shl", "swe", 2, 14, 12],
    ["nl", "sihf", 1, 14, 13],
    ["ha", "ha", 1, 14, 10],
    ["ice", "ice", 1, 14, 9],
    ["mestis", "mestis", 1, 9, 8],
  ]) {
    const v = d[source];
    if (!v) continue;
    const rows = v.rows.slice(start).filter(Boolean).slice(0, count);
    for (const [i, row] of rows.entries()) {
      const fields = decode(row).split(" ");
      assert.equal(parseInt(fields[0]), i + 1);
      const name = fields.slice(1, -tail).join(" ");
      const more = { statLine: decode(row), columns: v.rows[start - 1] };
      let logo;
      if (key === "ha") logo = v.images.find((a) => a[0] === name)?.[1];
      if (key === "ice") {
        const links = v.links.filter((a) => a[1].includes("/liga/teams/") && a[2]);
        const slug = links[i]?.[1].split("/").at(-1);
        if (
          slug &&
          (plain(slug ?? "") === plain(name) ||
            {
              "HCB Südtirol Alperia": "hcb-suedtirol-alperia",
              "EC iDM Wärmepumpen VSV": "ec-idm-waermepumpen-vsv",
              "Milano HC": "milano-hockey-club",
            }[name] === slug)
        )
          logo = links[i][2];
      }
      if (key === "mestis") {
        const slug = plain(name);
        const page = Object.entries(d).find(
          ([k]) => k.startsWith("mestis-") && plain(k.slice(7)) === slug,
        )?.[1];
        const stem =
          {
            keupaht: "keupa",
            jokp: "kiekko-pojat",
            kvantaa: "kiekko-vantaa",
            roki: "roki_new",
            tutohockey: "tuto",
          }[slug] ?? slug;
        logo = v.images.find((a) => a[1].includes("/team-logos/" + stem + "."))?.[1];
        if (page) Object.assign(more, { url: page.url, roster: roster(key, page) });
      }
      add(key, name, logo, more);
    }
  }
  for (const [id, v] of Object.entries(d))
    if (id.startsWith("del-")) {
      const [name, logo] =
        v.images.find((a) => a[0] && a[1].includes("team_") && verifiedName("DEL", a[0])) ?? [];
      assert(verifiedName("DEL", name));
      add("del", name, logo, { url: v.url, roster: roster("del", v) });
    }
  for (const [name, url, logo] of d.echl?.links ?? [])
    if (logo.startsWith("https://assets.leaguestat.com/echl/logos/") && verifiedName("ECHL", name))
      add("echl", name, logo, { url });
  if (d.pwhl)
    for (const name of clubNames("PWHL")) {
      if (
        d.pwhl.links.some(
          (a) => new URL(a[1]).pathname.split("/")[3] === name.toLowerCase().replaceAll(" ", "-"),
        )
      )
        add("pwhl", name);
    }
  if (d.ushl) {
    const sites =
      "roughridershockey chicagosteelhockeyteam dubuquefightingsaints gamblershockey madcapshockey muskegonlumberjacks usahockeyntdp youngstownphantoms bucshockey fargoforce lincolnstars lancers musketeershockey sfstampede tricitystormhockey waterlooblackhawks".split(
        " ",
      );
    for (const [, url, logo] of d.ushl.links) {
      const i = sites.indexOf(new URL(url).hostname.replace(/^www\./, "").replace(/\.com$/, ""));
      if (i >= 0) add("ushl", clubNames("USHL")[i], logo, { url });
    }
  }
  for (const v of [d.ncaateams, d.ncaa2].filter(Boolean)) {
    for (const line of v.rows.slice(1)) {
      const name = decode(line).split(" ").slice(1, -3).join(" ");
      const url = v.links.find(
        (a) => decode(a[0]) === name && !a[2] && a[1].includes("/schools/"),
      )?.[1];
      const logo =
        url && v.images.find((a) => a[1].endsWith("/" + url.split("/").at(-1) + ".svg"))?.[1];
      add("ncaa", name, logo, { url, statLine: decode(line), columns: v.rows[0] });
    }
  }
  return result;
}
