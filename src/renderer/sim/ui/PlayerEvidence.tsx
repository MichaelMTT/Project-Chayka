import { Readiness } from "./CampReview";
import { roleObservation } from "../franchise/roleTrust.mts";
import { Interview } from "./Interview";
import type { League, Player } from "../franchise/types.mts";
import { playerPlayStyle, recordedActionStyles } from "../franchise/playerPlayStyle.mts";
import { learningEvidence } from "../franchise/learningEvidence.mts";
import { letterOf } from "../franchise/leaders.mts";
import { longDate } from "../franchise/core.mts";

export function PlayerEvidence({ l, p }: { l: League; p: Player }) {
  const usage = roleObservation(l, p);
  const learning = learningEvidence(l, p.id);
  if (!learning) return null;
  const { pace, mentoring, positionPractice } = learning;
  const style = playerPlayStyle(l, p.id),
    actions = recordedActionStyles(l, p.id),
    mix = style?.observed,
    letter = letterOf(l, p);
  const roles: string[] = [];
  if (mix)
    roles.push(
      mix.tendency === "Higher shot share"
        ? "Shoot-first"
        : mix.tendency === "Higher pass share"
          ? "Pass-first"
          : "Balanced shot and pass mix",
    );
  if (actions?.hits?.tendency) roles.push("Physical");
  if (actions?.blocks?.tendency) roles.push("Shot blocker");
  if (actions?.takeaways?.tendency) roles.push("Puck thief");
  const rates = [
    ["Hits", actions?.hits],
    ["Blocks", actions?.blocks],
    ["Takeaways", actions?.takeaways],
  ] as const;
  const evidence = rates.flatMap(([name, line]) =>
    line?.tendency ? [name + " " + line.per60.toFixed(1) + " per 60"] : [],
  );
  const skill = style?.skills;
  return (
    <div className="fx-evidence">
      <h3>Playing style</h3>
      {roles.length ? (
        <>
          <strong>Observed · {roles.join(" · ")}</strong>
          <p className="fx-muted">
            {mix?.games ?? actions?.games} GP · NHL peers at this position · Attempt mix and rates
            per 60
            {mix && (
              <>
                <br />
                {mix.shots} shot attempts · {mix.passes} pass attempts ·{" "}
                {mix.confidence.toLowerCase()} confidence
              </>
            )}
            {evidence.length > 0 && (
              <>
                <br />
                {evidence.join(" · ")}
              </>
            )}
          </p>
        </>
      ) : (
        <p className="fx-muted">
          {p.position === "G"
            ? "Goalie style unavailable"
            : "Unknown · Too few comparable NHL results"}
        </p>
      )}
      {skill && (
        <p>
          Skill emphasis · {skill.primary}
          {skill.secondary && " and " + skill.secondary.toLowerCase()}
        </p>
      )}
      <h3>Intangibles</h3>
      {usage && (
        <p>
          Role patience · {usage.label}{" "}
          <span className="fx-muted">
            ({longDate(usage.date)} · {usage.before} to {usage.after} min/game over consecutive
            five-game stretches)
          </span>
        </p>
      )}
      {letter && <p>Leadership role · {letter === "C" ? "Captain" : "Alternate captain"}</p>}
      <p>
        Learning pace ·{" "}
        {pace ? (
          <>
            <strong>{pace.label}</strong>{" "}
            <span className="fx-muted">({longDate(pace.observedOn)} scout report)</span>
          </>
        ) : (
          "Unknown"
        )}
      </p>
      {mentoring && (
        <p>
          Mentor ·{" "}
          {mentoring.active && mentoring.mentorId
            ? l.players[mentoring.mentorId].name
            : "Away from the NHL roster"}
        </p>
      )}
      {positionPractice && (
        <p>
          Training at {positionPractice.slot} · {positionPractice.games} qualifying games
        </p>
      )}
      <Readiness l={l} p={p} />
      <Interview key={p.id} l={l} p={p} />
    </div>
  );
}
