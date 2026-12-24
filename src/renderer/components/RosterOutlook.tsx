import { ClubReport } from "./ClubReport";
import type { Props } from "../types";
import {
  depth,
  slots,
  sessionBoards,
  issues,
  commitments,
  usd,
} from "../models/rosterModel.mjs";
export function RosterOutlook({ d, open }: Props) {
  const rows = depth(d),
    boards = sessionBoards.get(d);
  const players = rows
    .filter(
      (r) => r.unique && r.p.owner === d.controlledTeam && r.p.statusCode === 0,
    )
    .map((r) => r.p);
  const nhl = rows.filter((r) => r.group.startsWith("NHL")).map((r) => r.p);
  const injured = players
    .filter((p) => p.injury)
    .sort((a, b) =>
      (a.injury?.back || "z").localeCompare(b.injury?.back || "z"),
    );
  const expiring = players.filter((p) => p.term === 1);
  return (
    <details className="clubTools">
      <summary>
        Roster outlook · {injured.length} injured · {expiring.length} expiring
      </summary>
      <ClubReport before={nhl} after={nhl} d={d} open={open} />
      <h3>Lineup gaps · Local boards</h3>
      {boards ? (
        (["NHL", "AHL"] as const).map((c) => {
          const warnings = issues(
            rows.filter((r) => r.group.startsWith(c)).map((r) => r.p),
            boards[c],
          );
          const gaps = slots.slice(0, 20).filter((s) => warnings[s]);
          return (
            <p key={c}>
              {c} · {gaps.length} of 20 need attention {gaps.join(", ")}
            </p>
          );
        })
      ) : (
        <p>
          Open Roster and assign or load local lines to check gaps. Game
          deployment is unavailable.
        </p>
      )}
      <h3>Estimated commitments · USD</h3>
      <p>
        Flat annual salary through remaining term for {players.length} unique
        owned contract records, including affiliates. Excludes unsigned rights,
        duplicate identities, retention, future deals and cap adjustments.{" "}
        {rows.filter((r) => !r.unique).length} ambiguous records excluded.
      </p>
      {commitments(players).map((v, i) => (
        <p key={i}>
          {d.overview.year ? d.overview.year + i : "Season " + (i + 1)} ·{" "}
          {usd(v.amount)} · {v.missing} missing salary or term
        </p>
      ))}
      <h3>Saved injury returns</h3>
      {injured.length ? (
        injured.map((p) => (
          <button key={p.offset} className="clubRow" onClick={() => open(p)}>
            {p.name} · {p.injury?.back || "Return unknown"}
          </button>
        ))
      ) : (
        <p>No injuries recorded.</p>
      )}
      <h3>Expiring · one year remaining</h3>
      {expiring.length ? (
        expiring.map((p) => (
          <button key={p.offset} className="clubRow" onClick={() => open(p)}>
            {p.name} · {p.salary > 0 ? usd(p.salary) : "Salary unavailable"}
          </button>
        ))
      ) : (
        <p>No expiring contracts recorded.</p>
      )}
    </details>
  );
}
