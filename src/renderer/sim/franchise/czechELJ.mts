import type { BackgroundLeague } from "./backgroundIndex.mts";
// Czech Hockey, 2026–27 first phase. The association names are scoped by league.
// https://www.czehockey.cz/competition/teams/1
export const czechELJ = "ELJ (Czech-Republic)";
export const czechClubs: readonly string[] = [
  "BANES Motor České Budějovice",
  "Bílí Tygři Liberec",
  "BK Mladá Boleslav",
  "BYD Energie Karlovy Vary",
  "HC Dukla Jihlava",
  "HC Dynamo Pardubice",
  "HC Kometa Brno",
  "HC Litvínov",
  "HC Oceláři Třinec",
  "HC RT TORAX Poruba 2011",
  "HC Škoda Plzeň",
  "HC Slavia Praha",
  "HC Sparta Praha",
  "HC Vítkovice Ridera",
  "Mountfield HK",
  "Rytíři Kladno",
];

// Only resolve one complete, empty team directory. Keep IDs attached to
// their own edition. Unrecognised fields fall back to the local simulation.
const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ u20$/, "");
const labels = [
  "Ceske Budejovice",
  "Liberec",
  "Mlada Boleslav",
  "Karlovy Vary",
  "Jihlava",
  "Pardubice",
  "Kometa Brno",
  "Litvinov",
  "Trinec",
  "Poruba",
  "Plzen",
  "Slavia Prague",
  "Sparta Prague",
  "Vitkovice",
  "Mountfield HK",
  "Kladno",
];
export function czechFields(fields: BackgroundLeague[]) {
  const others = fields.filter((f) => f.name !== czechELJ);
  const found = fields.filter((f) => f.name === czechELJ);
  if (found.length !== 1) return others;
  const [field] = found;
  if (
    field.clubs.length !== 16 ||
    field.clubs.some((c) => c.players.length || !c.id) ||
    new Set(field.clubs.map((c) => c.id)).size !== 16
  )
    return others;
  const clubs = field.clubs.flatMap((c) => {
    const name = czechClubs.find(
      (name, i) =>
        normalize(name) === normalize(c.name) || normalize(labels[i]) === normalize(c.name),
    );
    return name ? [{ ...c, name, localName: c.name }] : [];
  });
  if (new Set(clubs.map((c) => c.name)).size !== 16) return others;
  return [...others, { ...field, clubs, simulatedGames: 45, partial: true as const }];
}
