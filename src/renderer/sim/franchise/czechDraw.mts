import { addDays, daysBetween } from "./core.mts";
import { czechClubs } from "./czechELJ.mts";
import type { League } from "./types.mts";

type Club = Readonly<{ id: string; name: string }>;
type Pair = [home: number, away: number];
const key = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// The 2026–27 first phase assigns one extra home game to the previous season's
// top eight. This starts the simulation when a saved first-phase allocation is unavailable.
// https://www.czehockey.cz/competition/description/1
// https://stredocesky.ceskyhokej.cz/data/document/20260615/171458_e8c3_KB-extraliga-junioru.pdf
// https://www.hokej.cz/mladez-clanek/mladeznicke-resume-medaile-pro-10-klubu-po-dvou-maji-trinec-a-pardubice/5095995?t=-1
const extraHome = new Set(
  [
    "HC Oceláři Třinec",
    "HC Dynamo Pardubice",
    "BYD Energie Karlovy Vary",
    "BK Mladá Boleslav",
    "HC Kometa Brno",
    "BANES Motor České Budějovice",
    "HC Škoda Plzeň",
    "HC Vítkovice Ridera",
  ].map(key),
);

export function validCzechHomeClubs(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length !== 8) return false;
  const clubs = new Set(value);
  return clubs.size === 8 && [...clubs].every((club) => czechClubs.includes(club));
}

export function czechDraw(season: number, clubs: readonly Club[], eljHome?: League["eljHome"]) {
  if (!Number.isSafeInteger(season) || season < 2026 || season >= 9999 || clubs.length !== 16)
    return;
  if (
    !clubs.every((club) => club.id && czechClubs.includes(club.name)) ||
    new Set(clubs.map((c) => c.id)).size !== 16 ||
    new Set(clubs.map((c) => c.name)).size !== 16
  )
    return;
  const sorted = [...clubs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ring = sorted.map((_, i) => i);
  const recorded = eljHome && Object.hasOwn(eljHome, season) ? eljHome[String(season)] : undefined;
  const preferred = validCzechHomeClubs(recorded) ? new Set(recorded.map(key)) : extraHome;
  const ranked = ring.filter((i) => preferred.has(key(sorted[i].name)));
  if (ranked.length !== 8) return;
  const byAdvantage = [...ranked, ...ring.filter((i) => !preferred.has(key(sorted[i].name)))];
  const rotation = Array.from({ length: 15 }, (_, round) => {
    const pairs = Array.from({ length: 8 }, (_, i): Pair => {
      const a = ring[i],
        b = ring[15 - i];
      return round % 2 ? [b, a] : [a, b];
    });
    ring.splice(1, 0, ring.pop()!);
    return pairs;
  });

  // Two mirrored circuits give each club 15 home games. In the final
  // circuit each index hosts the next seven indices in the ranked ring.
  // Pair the opposite indices with the club in the upper half hosting.
  function third([a, b]: Pair): Pair {
    const i = byAdvantage.indexOf(a),
      j = byAdvantage.indexOf(b),
      distance = (j - i + 16) % 16;
    return distance < 8 || (distance === 8 && i < 8) ? [a, b] : [b, a];
  }

  const start = season + "-09-04",
    span = daysBetween(start, season + 1 + "-02-20");
  const rounds = rotation.length * 3;
  return {
    dates: Array.from({ length: rounds }, (_, round) =>
      addDays(start, Math.floor((span * round) / (rounds - 1))),
    ),
    pairs(round: number): Pair[] {
      if (!Number.isInteger(round) || round < 0 || round >= rounds) return [];
      const pairs = rotation[round % rotation.length];
      if (round < rotation.length) return pairs;
      if (round < 2 * rotation.length) return pairs.map(([a, b]) => [b, a]);
      return pairs.map(third);
    },
  };
}
