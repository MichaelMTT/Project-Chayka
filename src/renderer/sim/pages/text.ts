import { clubName as nameOf, clubOf } from "../franchise/core.mts";
import { recordText, standings } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";

export const clubName = (l: League, id: string) => nameOf(clubOf(l, id));
export const rowOf = (l: League, id: string) => standings(l).find((r) => r.clubId === id)!;
export const recordText2 = (l: League) => recordText(rowOf(l, l.user));
