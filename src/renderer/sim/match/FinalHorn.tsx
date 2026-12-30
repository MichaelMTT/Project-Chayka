import type { CSSProperties } from "react";
import type { MatchReport, Side } from "../engine/contract.mts";
import { periodName } from "../analytics/charts";
import { hornOf, storyOf, winnerOf, type Horn } from "../franchise/horn.mts";
import { clock } from "../franchise/records.mts";
import { theClub } from "../franchise/stakes.mts";
import type { Game, League } from "../franchise/types.mts";
import { Crest } from "../ui/parts";
import { Stars, TrophyArt } from "../ui/Trophy";
import type { MatchController } from "./controller.mts";
import { useFace } from "./EventCard";
import { FinalDetails, GoalList } from "./MatchCentre";

/** The end of a game: the result and what it means first, then who decided it */
export function FinalHorn({
  match,
  report,
  side,
  about,
  onFinish,
  onBack,
}: {
  match: MatchController;
  report: MatchReport;
  side: Side | null;
  /** The game in its career. Absent for replays and demos. */
  about?: { l: League; game: Game };
  onFinish?: () => void;
  onBack: () => void;
}) {
  const { setup } = match,
    face = useFace(setup);
  const [home, away] = report.score,
    top = home === away ? null : setup.teams[home > away ? 0 : 1];
  const horn: Horn = about
    ? hornOf(about.l, about.game, report)
    : { tone: "even", title: top ? `${top.name} win` : "It ends in a tie", text: "" };
  const names = setup.teams.map((t) => (about ? theClub(about.l, t.clubId) : t.name)) as [
    string,
    string,
  ];
  const story = storyOf(report, names, side),
    decided = winnerOf(report);
  const people = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  const scorer = decided && people.get(decided.event.player!);
  // Your own colors, whatever the result. Otherwise the club that won.
  const shown = side ? setup.teams[side === "home" ? 0 : 1] : top;
  return (
    <div className="mx-break mx-final" role="region" aria-label="Final">
      <header
        data-tone={horn.tone}
        style={shown ? ({ "--club": shown.colors.field } as CSSProperties) : undefined}
      >
        {shown && (
          <Crest club={{ short: shown.short, name: shown.name, ...shown.colors }} size={120} />
        )}
        {horn.trophy && about && (
          <TrophyArt
            l={about.l}
            trophy={horn.trophy}
            pending={top ? { club: top.clubId, names: top.players.map((p) => p.name) } : undefined}
          />
        )}
        <div>
          <h2>{horn.title}</h2>
          {(horn.text || story) && <p>{[story, horn.text].filter(Boolean).join(" ")}</p>}
        </div>
        <button className="primary" autoFocus onClick={onFinish ?? onBack}>
          {onFinish ? "Record result" : "Done"}
        </button>
      </header>
      <section aria-label="Three stars">
        <h3>Three stars</h3>
        <ol className="mx-stars">
          {report.stars.map((id, i) => {
            const s = report.final.players[id],
              p = people.get(id)!;
            return (
              <li key={id}>
                {face(p, 240)}
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.position === "G" ? `${s.sa - s.ga} saves on ${s.sa}` : `${s.g} G, ${s.a} A`}
                  </small>
                </span>
                <Stars n={i + 1} />
              </li>
            );
          })}
        </ol>
      </section>
      <div className="mx-break-grid">
        <section>
          <h3>Goals</h3>
          <GoalList match={match} winner={decided?.event.id} />
        </section>
        <section>
          {decided && scorer && (
            <>
              <h3>{decided.score ? "The winning goal" : "The shootout winner"}</h3>
              <button className="mx-decided" onClick={() => match.watch(decided.event)}>
                {face(scorer, 200)}
                <span>
                  <b>{scorer.name}</b>
                  {decided.score && (
                    <small>
                      Made it {Math.max(...decided.score)}–{Math.min(...decided.score)},{" "}
                      {periodName(decided.event.period, setup.rules.playoff)}{" "}
                      {clock(decided.event.clock)}
                    </small>
                  )}
                  <em>Watch it again</em>
                </span>
              </button>
            </>
          )}
          <h3>Goalies and injuries</h3>
          <FinalDetails match={match} />
        </section>
      </div>
    </div>
  );
}
