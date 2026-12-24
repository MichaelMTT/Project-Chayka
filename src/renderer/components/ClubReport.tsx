import type { Player } from "../types";
import type { Props } from "../types";
import { projection, positionNeeds } from "../models/scoutModel.mjs";
import { sessionBoards, slots, usd, keyOf } from "../models/rosterModel.mjs";
export function ClubReport({
  before,
  after,
  d,
  open,
  home = true,
}: { before: Player[]; after: Player[]; home?: boolean } & Props) {
  const baseline = positionNeeds(before),
    outlook = positionNeeds(after);
  const expiring = after.filter((p) => p.term === 1),
    prior = before.filter((p) => p.term === 1);
  const boards = home ? sessionBoards.get(d) : undefined;
  const gaps = (pool: Player[]) =>
    slots
      .slice(0, 20)
      .filter(
        (s) => !pool.some((p) => keyOf(p) === boards?.NHL[s] && !p.injury),
      );
  const vacancies = boards
    ? slots
        .slice(0, 20)
        .filter(
          (s) => !after.some((p) => keyOf(p) === boards.NHL[s] && !p.injury),
        )
    : [];
  return (
    <details>
      <summary>
        Depth and salary review · {outlook.reduce((n, r) => n + r.need, 0)}{" "}
        projected position gaps
      </summary>
      <p>
        Estimated NHL needs · Four per forward position, three per defensive
        side and two goalies. Counts healthy primary positions only. No roster
        changes applied.
      </p>
      <p>
        Signed roster · {before.length} → {after.length} · Injured{" "}
        {before.filter((p) => p.injury).length} →{" "}
        {after.filter((p) => p.injury).length}
      </p>
      <p>
        Unknown fields after proposal · Salary{" "}
        {after.filter((p) => !(p.salary > 0)).length} · Term{" "}
        {after.filter((p) => !(p.term > 0)).length} · Contract type{" "}
        {after.filter((p) => ![0, 1].includes(p.typeCode)).length}. Waiver
        clearance and retention unavailable.
      </p>
      {boards && (
        <p>
          Local vacancies · {gaps(before).length} → {vacancies.length} · Newly
          open{" "}
          {vacancies.filter((s) => !gaps(before).includes(s)).join(", ") ||
            "None"}
        </p>
      )}
      <div className="clubFields">
        {outlook.map((r, i) => (
          <span key={r.position}>
            {r.position} {baseline[i].count} → {r.count} · Need {r.need}
          </span>
        ))}
      </div>
      <p>
        {boards
          ? "Local NHL board · Empty or unavailable after proposal · " +
            (vacancies.join(", ") || "None")
          : "No local lines for this club. Gaps reflect depth targets only."}
      </p>
      <p>
        Known annual USD commitments, flat through term for signed NHL roster
        only. Missing salary or term excludes a value and suppresses the
        difference. No retention or cap adjustments.
      </p>
      {projection(before, after).map(({ before: a, after: b, delta }, i) => (
        <p key={i}>
          {d.overview.year ? d.overview.year + i : "Season " + (i + 1)} ·{" "}
          {usd(a.amount)} → {usd(b.amount)} · Difference{" "}
          {delta === null ? "Unknown" : usd(delta)} · Missing {a.missing} →{" "}
          {b.missing}
        </p>
      ))}
      <p>
        Expiring · {prior.length} → {expiring.length} · Known pay{" "}
        {usd(projection([], prior)[0].after.amount)} →{" "}
        {usd(projection([], expiring)[0].after.amount)}
      </p>
      <details>
        <summary>Review projected players</summary>
        {after.map((p) => (
          <button className="clubRow" key={p.offset} onClick={() => open(p)}>
            {p.position} · {p.name} ·{" "}
            {p.salary > 0 ? usd(p.salary) : "Missing pay"} ·{" "}
            {p.term === 1 ? "Expiring" : p.term + " years"}
          </button>
        ))}
      </details>
    </details>
  );
}
