import type { CSSProperties } from "react";
import type { League } from "../types";
import type { Game } from "./gameContext.mjs";
import { accentFor, clubNamed, matchColors } from "./nhlClubs.mjs";

export const longDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })
    .format(new Date(day + "T12:00:00Z"));

export const shortDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    .format(new Date(day + "T12:00:00Z"));

/** Sets the club colors that every split panel and comparison reads. */
export function matchStyle(d: League, game: Game) {
  const [homeName, awayName] = game.teams.map((team) => d.teams[team]);
  const { away, home } = matchColors(awayName, homeName);
  const bar = (name: string) => { const club = clubNamed(name); return club ? accentFor(club, "#000000") : "#c9c9ce"; };
  return {
    "--away-field": away.field, "--away-trim": away.trim, "--away-bar": bar(awayName),
    "--home-field": home.field, "--home-trim": home.trim, "--home-bar": bar(homeName),
  } as CSSProperties;
}

/** Lets long nicknames shrink to the room beside the crest. */
export const fitName = (nickname: string) => ({ "--length": Math.max(8, nickname.length) }) as CSSProperties;

export const abbreviation = (d: League, team: number) => clubNamed(d.teams[team])?.abbreviation ?? d.teams[team];
