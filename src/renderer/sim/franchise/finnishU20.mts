import type { BackgroundLeague } from "./backgroundIndex.mts";
// Finnish Ice Hockey Association 2026-27 reports, cross-checked against the local directory.
// https://www.leijonat.fi/sarjat/u20-sm-sarja/2026-27/u20-sm-sarjan-kuukausikatsaus-pelicans-sarjan-ykkonen-tpsn-niittymaki-maalivahtie
// https://www.leijonat.fi/sarjat/u20-sm-sarja/2026-27/u20-sm-sarjan-kuukausikatsaus-pelicansilla-eniten-voittoja-hifk-niukasti-sarjakar
export const finnishU20 = "SM-sarja U20 (Finland)";
// Six-club blocks are simulated regional scheduling pools, not official assignments.
const teams = [
  ["HIFK", "IFK Helsinki"],
  ["Jokerit"],
  ["Kiekko-Espoo"],
  ["TPS"],
  ["Lukko"],
  ["Ässät"],
  ["HPK", "Hameenlinna"],
  ["Pelicans", "Pelicans Lahti"],
  ["KooKoo"],
  ["SaiPa"],
  ["Jukurit"],
  ["KalPa"],
  ["Ilves"],
  ["Tappara"],
  ["JYP", "Jyvaskyla"],
  ["Sport", "Vaasan Sport"],
  ["Kärpät"],
  ["RoKi"],
];
export const finnishClubs: readonly string[] = teams.map(([name]) => name + " U20");
const key = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/ u20$/, "");
export function finnishFields(fields: BackgroundLeague[]): BackgroundLeague[] {
  const other = fields.filter((f) => f.name !== finnishU20);
  const found = fields.filter((f) => f.name === finnishU20);
  if (found.length !== 1) return other;
  const [field] = found;
  if (
    !field.id ||
    field.clubs.length !== 18 ||
    field.clubs.some((c) => c.players.length || !c.id) ||
    new Set(field.clubs.map((c) => c.id)).size !== 18
  )
    return other;
  const clubs = field.clubs.flatMap((c) => {
    const index = teams.findIndex((names) => names.some((name) => key(name) === key(c.name)));
    return index < 0 ? [] : [{ ...c, name: finnishClubs[index], localName: c.name }];
  });
  if (new Set(clubs.map((c) => c.name)).size !== 18) return other;
  return [...other, { ...field, clubs, simulatedGames: 44, partial: true }];
}
