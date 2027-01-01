import type { BackgroundLeague } from "./backgroundIndex.mts";

// 2026–27 federation groups. The short forms are lookup aliases for the
// optional local directory only. Never copy its IDs to an unrelated edition.
// https://stats.swehockey.se/ScheduleAndResults/Standings/20963
// https://stats.swehockey.se/ScheduleAndResults/Standings/20964
// Standard 2007–09 births. The 2006 exceptions require registration,
// so no overagers are inferred. Later seasons repeat the model.
// https://swehockey.se/media/bxbpbvqe/sb-2026-2027-260922.pdf#page=21
// https://swehockey.se/svensk-ishockey/nyheter-foer-svensk-ishockey/seriestart-foer-u20-nationell-herr
export const swedenU20 = "U20 Nationell (Sweden)";
const north = [
  "AIK",
  "Brynäs=Brynäs IF",
  "Djurgården=Djurgårdens IF",
  "Huddinge=Huddinge IK",
  "Björklöven=IF Björklöven",
  "Leksand=Leksands IF",
  "Luleå=Luleå HF",
  "MoDo=MoDo Hockey",
  "Mora=Mora IK",
  "Skellefteå=Skellefteå AIK",
  "Sollentuna=Sollentuna HC",
  "Timrå=Timrå IK",
];
const south = [
  "Karlskoga=BIK Karlskoga",
  "Frölunda=Frölunda HC",
  "Färjestad BK",
  "HV 71",
  "Malmö=IF Malmö Redhawks",
  "Linköping=Linköping HC",
  "Rögle=Rögle BK",
  "Södertälje=Södertälje SK",
  "Tingsryd=Tingsryds AIF",
  "Västerås=Västerås IK",
  "Växjö=Växjö Lakers HC",
  "Örebro=Örebro HK",
];
const junior = (s: string) =>
  s
    .split("=")
    .map((name) => name + " U20")
    .join("=");
export const swedenTeams = [...north, ...south].map(junior).join("|");
const key = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const clubs = new Map(
  [...north, ...south].flatMap((s, i) => {
    const names = junior(s).split("=");
    const club = {
      name: names.at(-1)!,
      group: i < north.length ? ("Norra" as const) : ("Södra" as const),
    };
    return names.map((name) => [key(name), club] as const);
  }),
);
export const swedenGroup = (name: string) => clubs.get(key(name))?.group;

// Retain the career's own edition and club IDs only on a complete one-to-one
// directory match. Never mix qualifiers or a player feed into this field.
export function swedenField(field: BackgroundLeague): BackgroundLeague {
  if (field.name !== "SuperElit U20 (Sweden)" || field.clubs.length !== 24) return field;
  const mapped = field.clubs.flatMap((c) => {
    const club = clubs.get(key(c.name));
    return club && !c.players.length ? [{ ...c, name: club.name, localName: c.name }] : [];
  });
  if (
    new Set(mapped.map((c) => c.name)).size !== 24 ||
    new Set(mapped.map((c) => c.id)).size !== 24
  )
    return field;
  return { ...field, name: swedenU20, clubs: mapped, partial: true, simulatedGames: 44 };
}
