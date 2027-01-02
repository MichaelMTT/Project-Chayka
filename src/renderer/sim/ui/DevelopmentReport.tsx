import { finnishU20 } from "../franchise/finnishU20.mts";
import { czechELJ } from "../franchise/czechELJ.mts";
import { addDays, seasonLabel } from "../franchise/core.mts";
import { prospectDevelopment } from "../franchise/prospectDevelopment.mts";
import type { League, Player } from "../franchise/types.mts";
import { useArt } from "./art";
import { Panel } from "./Layout";
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
export function DevelopmentReport({ l, p }: { l: League; p: Player }) {
  const source = useArt((s) => s.background);
  const d = prospectDevelopment(l, p, source);
  if (!d) return null;
  const goalie = p.position === "G";
  return (
    <Panel
      title="Development report"
      label="Development report"
      more={<span className="fx-muted">Career simulation · {seasonLabel(l.season)}</span>}
    >
      <div
        style={{ overflow: "auto", padding: "0.4rem 0.9rem", lineHeight: 1.45 }}
        data-development
      >
        <div className="fx-actions">
          <b>
            {p.position} · Age {d.age ?? "unconfirmed"}
          </b>
          <span>
            {d.assignment
              ? d.assignment.origin + " · " + d.assignment.club + " · " + d.assignment.league
              : "Playing club and league unconfirmed"}
          </span>
          <span>
            {p.status === "rights"
              ? "Rights held by " + (d.holder ?? "unknown club")
              : p.status === "pool"
                ? "Undrafted"
                : "Under contract"}
          </span>
          {d.deadline && <strong>Last signing day · {d.deadline}</strong>}
        </div>
        <p>
          <strong>{d.recommendation}</strong> {d.depth}.
        </p>
        <div className="sheet fx-sheet">
          <table aria-label="Development evidence">
            <thead>
              <tr>
                {[
                  "Projected peak",
                  "Staff confidence",
                  "Camp estimate change",
                  "Overall since camp",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{d.range?.join("–") ?? "Unknown"}</td>
                <td>{d.confidence ?? "Unrated"}</td>
                <td>
                  {d.movement == null
                    ? "Need consecutive camps"
                    : signed(d.movement) + " vs last camp"}
                </td>
                <td>{d.sinceCamp == null ? "No baseline" : signed(d.sinceCamp)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {d.seen && (
          <p>
            Scouting coverage · {Math.round(d.seen.known)}% ·{" "}
            {d.seen.watched ? "Last viewed " + d.seen.watched : "No dated viewing"} · Current
            estimate {d.seen.now.join("–")}
          </p>
        )}
        {(d.draft || d.camp) && (
          <p>
            {d.draft && (
              <>
                Draft peak {d.draft[1]}–{d.draft[2]} ·{" "}
              </>
            )}
            {d.last && <>Last camp {d.last.range.join("–")} · </>}
            {d.camp && (
              <>
                This camp {d.camp.range.join("–")} {d.camp.notes.join(" · ")}
              </>
            )}
          </p>
        )}
        <p>
          <b>Regular season · </b>
          {d.rateNote}
        </p>
        {(p.domestic || p.appearances?.some((a) => a[1] === czechELJ || a[1] === finnishU20)) && (
          <p>
            {d.selection && <strong>{d.selection} </strong>}
            Development minutes are modeled per appearance.{" "}
            {p.domestic && "Senior cover is a limited role within the same club."}
          </p>
        )}
        {!!p.appearances?.length && (
          <details>
            <summary>Simulated prospect games by club</summary>
            <p>
              Recorded appearances only. Earlier games may be missing. National team games are
              separate.
            </p>
            <ul>
              {p.appearances.map(([year, league, team, days, row]) => {
                const day = (d: number) => addDays(year + "-07-01", d);
                return (
                  <li key={year + "-" + days[0]}>
                    {team} · {league} · {day(days[0])}
                    {days.length > 1 ? " to " + day(days[days.length - 1]) : ""} · {days.length} GP
                    ·{" "}
                    {!row
                      ? "Scoring unavailable"
                      : row.length === 5
                        ? row[4] + " W · " + row[2] + " SA · " + row[3] + " GA"
                        : row[0] + " G · " + row[1] + " A · " + (row[0] + row[1]) + " PTS"}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        {d.listing?.teamGames != null && (
          <p>
            Scoring recorded · {d.listing.line?.gp ?? 0} of {d.listing.teamGames} team games. Local
            links apply to this season only.
          </p>
        )}
        {d.rows.length > 0 && (
          <div className="sheet fx-sheet">
            <table aria-label="Simulated development seasons">
              <thead>
                <tr>
                  {[
                    "Season",
                    "League",
                    "GP",
                    "Min/GP",
                    ...(goalie ? ["SA", "GA", "SV%"] : ["PTS", "P/GP"]),
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.season + r.league}>
                    {[
                      seasonLabel(r.season),
                      r.league,
                      r.gp,
                      r.minutes?.toFixed(1),
                      ...(goalie
                        ? [r.shots, r.against, r.rate?.toFixed(3)]
                        : [r.points, r.rate?.toFixed(2)]),
                    ].map((v, i) => (
                      <td key={i}>{v ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="fx-muted">
          Only simulated career games count. League strength and roles vary. Rates are compared
          within one league only. A change in a scout’s estimate does not prove skill growth.
        </p>
      </div>
    </Panel>
  );
}
