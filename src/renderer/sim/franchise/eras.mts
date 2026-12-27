import type { MatchSetup } from "../engine/contract.mts";
import type { Config } from "./types.mts";

/** What happens to a regular-season game that is level after 60 minutes */
export type Overtime = "3v3" | "4v4" | "4v4-tie" | "5v5-tie" | "tie";
type Rule = {
  name: string;
  /** Skaters a side in five minutes of overtime, 0 for no overtime */
  skaters: 0 | 3 | 4 | 5;
  shootout: boolean;
  /** The club that loses after 60 minutes still gets a point */
  loserPoint: boolean;
};
export const overtimes: Record<Overtime, Rule> = {
  "3v3": { name: "3 on 3, then a shootout", skaters: 3, shootout: true, loserPoint: true },
  "4v4": { name: "4 on 4, then a shootout", skaters: 4, shootout: true, loserPoint: true },
  "4v4-tie": {
    name: "4 on 4, then a tie. A loss in overtime gives a point",
    skaters: 4,
    shootout: false,
    loserPoint: true,
  },
  "5v5-tie": {
    name: "5 on 5, then a tie. A loss in overtime gives nothing",
    skaters: 5,
    shootout: false,
    loserPoint: false,
  },
  tie: { name: "A tie, without overtime", skaters: 0, shootout: false, loserPoint: false },
};
type Rules = Pick<Config, "overtime">;
/** A career without the field plays by today's rule. */
export const overtimeOf = (c: Rules) => overtimes[c.overtime ?? "3v3"];
export const hasTies = (c: Rules) => !overtimeOf(c).shootout;
/** For the engine. Nothing under today's rule, so those games are set up exactly as before. */
export function overtimeSetup(c: Rules): Pick<MatchSetup["rules"], "overtime"> {
  const { skaters, shootout } = overtimeOf(c);
  return (c.overtime ?? "3v3") === "3v3" ? {} : { overtime: { skaters, shootout } };
}
export type Outcome = "W" | "L" | "OTL" | "T";
/** How a regular-season game counts for the club with the first number */
export function outcome(c: Rules, us: number, them: number, finish: string): Outcome {
  if (us === them) return "T";
  if (us > them) return "W";
  return finish === "REG" || !overtimeOf(c).loserPoint ? "L" : "OTL";
}
export const pointsOf: Record<Outcome, number> = { W: 2, L: 0, OTL: 1, T: 1 };
/** The columns after wins and losses in a table of this league */
export const otherColumns = (c: Rules) => [
  ...(hasTies(c) ? [{ key: "t" as const, label: "T" }] : []),
  ...(overtimeOf(c).loserPoint ? [{ key: "otl" as const, label: "OTL" }] : []),
];
/** How a game ended, when it was not decided in 60 minutes */
export const finishText = (finish: string) =>
  finish === "REG" ? "" : finish === "TIE" ? "tie" : finish;
