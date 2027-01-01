import { campCompetition } from "../franchise/campCompetition.mts";
import { campReadiness, type CampReadiness } from "../franchise/campReadiness.mts";
import { canScheduleCamp, scheduleCamp } from "../franchise/preseason.mts";
import { shortDate, longDate } from "../franchise/core.mts";
import type { League, Player } from "../franchise/types.mts";
import { act, openPlayer } from "./store";
function sample(r: CampReadiness) {
  const a = r.evidence.camp;
  if (!a) return "No recorded exhibition minutes";
  return (
    a.games +
    " GP · " +
    a.averageMinutes +
    " min/game · " +
    (a.shotsFaced === null
      ? a.goals + " G · " + a.assists + " A"
      : a.shotsFaced + " shots faced · " + a.allowed + " GA")
  );
}

export function Readiness({ l, p }: { l: League; p: Player }) {
  const read = campReadiness(l, p.id);
  if (!read?.nextStep) return null;
  const { camp, nhl, affiliate, scouting } = read.evidence;
  const role = read.window === "NHL role observed" ? nhl : affiliate;
  return (
    <>
      <h3>Staff review</h3>
      {camp && (
        <p>
          Preseason · {sample(read)} · through {shortDate(camp.date)}
        </p>
      )}
      {role && read.observedOn === role.date && (
        <p>
          {role === nhl ? "NHL" : "AHL"} · {role.games} GP · {role.averageMinutes} min/game ·
          through {longDate(role.date)}
        </p>
      )}
      {scouting && (
        <p>
          {scouting.looks} scout viewings · through {longDate(scouting.date)}
        </p>
      )}
      <p>
        <strong>{read.window === "Uncertain" ? "NHL timing uncertain" : read.window}</strong>
        {read.confidence && " · " + read.confidence + " confidence"}
        {read.reviewOn && read.reviewOn > l.date && " · Review " + longDate(read.reviewOn)}
      </p>
      <p className="fx-muted">{read.nextStep}</p>
    </>
  );
}
export function CampReview({ l, refused }: { l: League; refused: string[] }) {
  if (l.phase !== "Training camp" || l.level) return null;
  const rows = campCompetition(l, refused);
  return (
    <section aria-label="Camp competition">
      <h3>Camp competition</h3>
      {canScheduleCamp(l) && (
        <button onClick={() => act(scheduleCamp)}>Schedule four exhibitions</button>
      )}
      {rows.length ? (
        <>
          <p className="fx-muted">
            Staff suggestions only. A short preseason cannot settle a roster spot.
          </p>
          <ul>
            {rows.map(({ kind, incumbent, candidate, advice }) => (
              <li key={kind}>
                <strong>{kind === "G" ? "Goalies" : kind === "D" ? "Defense" : "Forwards"}</strong>
                {[incumbent, candidate].map(
                  (r) =>
                    r && (
                      <div key={r.p.id}>
                        <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
                          {r.p.name}
                        </button>{" "}
                        · {r.p.position} ·{" "}
                        {r.inLines ? "In lines" : r.p.status === "minors" ? "AHL" : "Roster"} ·{" "}
                        {sample(r.read)}
                      </div>
                    ),
                )}
                <span className="fx-muted">{advice}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>No additional candidates to compare today.</p>
      )}
    </section>
  );
}
