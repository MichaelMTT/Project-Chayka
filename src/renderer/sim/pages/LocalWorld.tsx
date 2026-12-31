import { kindOf } from "../franchise/unofficial.mts";
import type { Entry, SeasonView } from "../franchise/hockeyWorld.mts";
import { missingLeagues } from "../franchise/realLeagues.mts";
import type { League } from "../franchise/types.mts";
import { useSports } from "../ui/world";

/** Said once above the directory, when the career misses something it was started with */
export function DirectoryNotice({ l, list }: { l: League; list: Entry[] }) {
  const sports = useSports(l);
  const fields = list.flatMap((e) => (e.field ? [e.field] : []));
  const lost = l.sportsEdition && !sports;
  if (!l.realCompetitions) return null;
  return (
    <>
      {lost && (
        <p className="fx-muted" role="status" data-edition-missing>
          Original API-Sports pack unavailable. The leagues from your local folder are still here.
        </p>
      )}
      {!l.unofficialLeagues && fields.length > 0 && (
        <details className="fx-muted" data-local-coverage>
          <summary>{fields.length} leagues with all recognized clubs · Coverage</summary>
          <p>
            Team lists come from the local folder. Rosters may be incomplete or out of date. Career
            prospects develop separately, without an assumed club.
          </p>
          {missingLeagues(fields).length > 0 && (
            <p>Missing clubs or rosters · {missingLeagues(fields).join(", ")}</p>
          )}
        </details>
      )}
      {!fields.length && (
        <p className="fx-muted">
          Choose a local roster folder in Settings to browse recognized clubs.
        </p>
      )}
    </>
  );
}
/** Where a local league's names and numbers come from */
export function LocalNotice({ l, e, view }: { l: League; e: Entry; view: SeasonView }) {
  const sports = useSports(l);
  if (!e.field) return null;
  const listed = e.field.clubs.reduce((n, c) => n + c.players.length, 0),
    reference = sports?.games[e.name];
  return (
    <div className="fx-worldnote" data-pack={l.unofficialLeagues || undefined}>
      <p>
        <b>Simulated.</b> Schedule, results and statistics are made by the game, not taken from the
        real season.{" "}
        {e.tournament
          ? `${kindOf(e.name)}: shown as a round robin, not in the event's own format. `
          : ""}
        {listed
          ? `${listed} local player listings, completeness unknown. Vacant places use unnamed players, so team goals can be higher than the sum of the roster.`
          : "Directory only, 0 local player listings. Results use unnamed players."}
      </p>
      {reference != null && (
        <p>API-Sports · {reference} listed games for reference only. Not used in these results.</p>
      )}
      {view.excluded > 0 && (
        <p>
          {view.excluded} {view.excluded === 1 ? "person is" : "people are"} left out here because
          your career already has them.
        </p>
      )}
    </div>
  );
}
