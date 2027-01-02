import type { League, Archive, Game } from "../../src/renderer/sim/franchise/types.mts";
import type { MatchSetup, MatchReport } from "../../src/renderer/sim/engine/contract.mts";
import type { CalendarEngine } from "../../src/renderer/sim/franchise/season.mts";
import type { job } from "./transport238.mts";
export function careerRoute(
  league: () => League,
  selected: Archive["engine"],
  send: typeof job,
): {
  runner: CalendarEngine;
  save: (
    l: League,
    g: Pick<Game, "id" | "date">,
    setup: MatchSetup,
    report: MatchReport,
  ) => Promise<Archive>;
};
