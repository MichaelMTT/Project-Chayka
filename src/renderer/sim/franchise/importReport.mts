/** What happened to every player of a save when a career is brought over. It only reports, and changes nothing. */

/** Why a player was left out, in the order the reasons are checked. A player has one reason. */
export const leftOutReasons = {
  position: "No position the game knows",
  overall: "No overall rating",
  contract: "Signed by an NHL club, but no salary or no term",
  clubStatus: "Held by an NHL club, but neither signed nor unsigned rights",
  freeStatus: "Not held by an NHL club, and not marked as a free agent",
  limit: "Free agent past the best 30 centres, 40 wingers, 40 defenders and 16 goalies",
} as const;
export type LeftOutReason = keyof typeof leftOutReasons;
export type BroughtAs = "signed" | "rights" | "unsigned";
export type Outcome = BroughtAs | LeftOutReason;

export type ReportPlayer = {
  name: string;
  position: string;
  /** Missing when no club holds the player */
  club?: string;
  birth?: string;
  /** The save's own contract status number */
  status: number;
  outcome: Outcome;
};
export type ImportReport = {
  read: number;
  brought: Record<BroughtAs, number>;
  reasons: Record<LeftOutReason, number>;
  leftOut: ReportPlayer[];
  /** Players who share a name and birth date. All of them are also counted above. */
  duplicates: ReportPlayer[][];
  /** Players without a birth date, who could not be compared */
  noBirth: number;
};

export const isLeftOut = (o: Outcome): o is LeftOutReason => o in leftOutReasons;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
export const broughtOver = (r: ImportReport) => sum(r.brought);
export const leftOut = (r: ImportReport) => sum(r.reasons);

export function importReport(players: ReportPlayer[]): ImportReport {
  const brought = { signed: 0, rights: 0, unsigned: 0 };
  const reasons = Object.fromEntries(Object.keys(leftOutReasons).map((k) => [k, 0])) as Record<
    LeftOutReason,
    number
  >;
  const same = new Map<string, ReportPlayer[]>();
  for (const p of players) {
    if (isLeftOut(p.outcome)) reasons[p.outcome]++;
    else brought[p.outcome]++;
    const name = p.name.trim().replace(/\s+/g, " ").toLowerCase();
    if (!name || !p.birth) continue;
    const key = `${name}|${p.birth}`;
    same.set(key, [...(same.get(key) ?? []), p]);
  }
  return {
    read: players.length,
    brought,
    reasons,
    leftOut: players.filter((p) => isLeftOut(p.outcome)),
    duplicates: [...same.values()].filter((g) => g.length > 1),
    noBirth: players.filter((p) => !p.birth).length,
  };
}
