import { matchNhlPhotos, type NhlMetadata } from "../franchise/nhlPhotos.mts";
import { fillLocalPhotos } from "../franchise/localPhotos.mts";
import { parseCsv } from "../franchise/importer.mts";
import { create } from "zustand";
import { artFrom, type Art, type Tables } from "../franchise/art.mts";
import { coachFaces } from "./coaches.mts";

type Sports = {
  edition: string;
  fields: import("../franchise/backgroundIndex.mts").BackgroundLeague[];
  games: Record<string, number>;
  images: Record<string, string>;
};
type Folder = {
  sports?: Sports;
  name: string;
  tables: Tables & { leagues?: string; portraits?: string };
  warning?: string;
  nhl?: NhlMetadata;
  nhlUnavailable?: boolean;
};
function leagueMarks(csv?: string) {
  const [head = [], ...rows] = csv ? parseCsv(csv) : [];
  const id = head.indexOf("key"),
    file = head.indexOf("logo_file");
  const result = new Map<string, string>();
  for (const r of rows) {
    const key = r[id]?.trim().toUpperCase(),
      name = r[file];
    if (
      key &&
      !result.has(key) &&
      name &&
      /^logos\/leagues\/[^\\:]+\.(png|jpe?g)$/i.test(name) &&
      !name.split("/").includes("..")
    )
      result.set(key, name);
  }
  return result;
}
type Bridge = {
  read: () => Promise<Folder | null>;
  choose: () => Promise<Folder | null>;
  forget: () => Promise<Folder | null>;
  nhl?: (action: "choose" | "refresh" | "forget") => Promise<Folder | null>;
};
/** Missing in a plain browser, where the game always draws its own crests. */
const bridge = (globalThis as { chaykaArt?: Bridge }).chaykaArt;
export const canUseArt = !!bridge;
/** `turn` changes with the folder, so the page does not show pictures of the one before. */
export const useArt = create<{
  art: Art | null;
  /** Only parse this pair for local leagues on explicit request. Cleared with the folder. */
  sports?: Sports;
  players?: string;
  background?: Pick<Tables, "players" | "teams" | "ratings" | "nations">;
  /** Photos of head coaches */
  coaches: Map<string, string>;
  warning: string;
  leagues: Map<string, string>;
  name: string;
  turn: number;
  nhl?: ReturnType<typeof matchNhlPhotos>;
  nhlUnavailable?: boolean;
}>(() => ({
  art: null,
  coaches: new Map(),
  warning: "",
  leagues: new Map(),
  name: "",
  turn: 0,
}));
const show = (f: Folder | null) =>
  useArt.setState((s) => {
    const art = f?.name ? fillLocalPhotos(artFrom(f.tables), f.tables) : null;
    const nhl =
      f?.nhl &&
      (art
        ? matchNhlPhotos(art, f.tables.players, f.nhl, f.tables.portraits)
        : { matched: 0, photos: 0, total: f.nhl.players.length, asOf: f.nhl.asOf });
    return {
      art,
      nhl,
      nhlUnavailable: f?.nhlUnavailable,
      warning: f?.warning ?? "",
      leagues: leagueMarks(f?.tables.leagues),
      sports: f?.sports,
      players: f?.tables.players,
      background:
        f?.tables.players && f.tables.teams
          ? {
              players: f.tables.players,
              teams: f.tables.teams,
              ratings: f.tables.ratings,
              nations: f.tables.nations,
            }
          : undefined,
      coaches: coachFaces(f?.tables.coaches),
      name: f?.name ?? "",
      turn: s.turn + 1,
    };
  });
export const readArt = async () => {
  if (bridge) show(await bridge.read());
};
export const chooseArt = async () => {
  const f = await bridge?.choose();
  if (f) show(f);
};
export const forgetArt = async () => {
  show((await bridge?.forget()) ?? null);
};
export const changeNhlMetadata = async (action: "choose" | "refresh" | "forget") => {
  const f = await bridge?.nhl?.(action);
  if (f || action === "forget") show(f ?? null);
};
/** Larger than on screen, so cropped photos and dense displays stay sharp. */
export const pictureUrl = (file: string, size: number, turn: number) =>
  `chayka-art://folder/${file.split("/").map(encodeURIComponent).join("/")}?w=${Math.min(1024, size * 3)}&t=${turn}`;
