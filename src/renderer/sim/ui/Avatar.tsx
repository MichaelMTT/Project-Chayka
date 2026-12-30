import {
  Cookie,
  Flame,
  Glasses,
  Landmark,
  MicVocal,
  Pickaxe,
  Quote,
  Table2,
  Trash2,
  UserRound,
  Video,
  Wheat,
  Laugh,
} from "lucide-react";
import type { CSSProperties } from "react";
import { clubOf } from "../franchise/core.mts";
import type { Voice } from "../franchise/social.mts";
import type { League } from "../franchise/types.mts";
import { Crest } from "./parts";

/** Drawn signs. A parody never gets the photo of the person. */
const signs = {
  "@33Hunches": [Cookie, "#7a4fd0"],
  "@PierreVLeBurn": [Flame, "#c22f3e"],
  "@KevinWeekdays": [Video, "#c0591c"],
  "@FrankCerealvalli": [Wheat, "#9c7a12"],
  "@DarrenDredger": [Pickaxe, "#3d6a86"],
  "@DumpMyPucks": [Trash2, "#4d7a1c"],
  "@NHL_Botcher": [Quote, "#5b6270"],
  "@SpittinTicTacs": [MicVocal, "#b13a7d"],
  "@JStaleHockey": [Table2, "#1d7f57"],
  "@NoHelmets1974": [Glasses, "#8a6426"],
  "@BarUp": [Laugh, "#1c74b8"],
  "@LeagueOffice": [Landmark, "#46586c"],
} as const;

export function Avatar({ l, v, size = 40 }: { l: League; v: Voice; size?: number }) {
  const club = v.clubId ? clubOf(l, v.clubId) : undefined;
  const [Sign, colour] = signs[v.handle as keyof typeof signs] ?? [UserRound, "#4b5d70"];
  return (
    <span
      className="fx-avatar"
      data-kind={v.kind}
      aria-hidden="true"
      style={{ "--size": size / 16 + "rem", "--sign": club?.field ?? colour } as CSSProperties}
    >
      {club ? <Crest club={club} size={Math.round(size * 0.7)} /> : <Sign size="55%" />}
    </span>
  );
}
