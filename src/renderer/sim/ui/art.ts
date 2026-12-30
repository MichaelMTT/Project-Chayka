import { create } from "zustand";
import { artFrom, plain, type Art, type Tables } from "../franchise/art.mts";
import { coachFaces } from "./coaches.mts";

type Folder = { name: string; tables: Tables };
type Bridge = {
  read: () => Promise<Folder | null>;
  choose: () => Promise<Folder | null>;
  forget: () => Promise<void>;
};
/** Missing in a plain browser, where the game always draws its own crests. */
const bridge = (globalThis as { chaykaArt?: Bridge }).chaykaArt;
export const canUseArt = !!bridge;
/** `turn` changes with the folder, so the page does not show pictures of the one before. */
export const useArt = create<{
  art: Art | null;
  /** Photos of head coaches */
  coaches: Map<string, string>;
  name: string;
  turn: number;
}>(() => ({
  art: null,
  coaches: new Map(),
  name: "",
  turn: 0,
}));
const show = (f: Folder | null) =>
  useArt.setState((s) => ({
    art: f && artFrom(f.tables),
    coaches: coachFaces(f?.tables.coaches),
    name: f?.name ?? "",
    turn: s.turn + 1,
  }));
export const readArt = async () => {
  if (bridge) show(await bridge.read());
};
export const chooseArt = async () => {
  const f = await bridge?.choose();
  if (f) show(f);
};
export const forgetArt = async () => {
  await bridge?.forget();
  show(null);
};
/** Larger than on screen, so cropped photos and dense displays stay sharp. */
export const pictureUrl = (file: string, size: number, turn: number) =>
  `chayka-art://folder/${file.split("/").map(encodeURIComponent).join("/")}?w=${Math.min(1024, size * 3)}&t=${turn}`;

export const useClubLogo = (name: string) =>
  useArt((s) => (name ? s.art?.logos.get(plain(name)) : undefined));
