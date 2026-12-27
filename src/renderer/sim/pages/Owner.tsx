import { money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import {
  economy,
  fallCost,
  goalNow,
  goalText,
  officeOf,
  staffBudget,
  trustText,
} from "../franchise/office.mts";
import type { League } from "../franchise/types.mts";
import { Empty, Points } from "../ui/parts";

export function Owner({ l }: { l: League }) {
  const o = officeOf(l);
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Owner</h1>
        <span className="fx-muted">
          Sets goals at training camp and judges them after the final.
        </span>
      </div>
      <dl className="fx-facts fx-facts-row">
        <div>
          <dt>Trust in you</dt>
          <dd data-bad={o.trust < 40 || undefined}>
            {o.trust} of 100, {trustText(o.trust).toLowerCase()}
          </dd>
        </div>
        <div>
          <dt>Staff budget</dt>
          <dd>
            {money(payroll(l, l.user).staff)} of {money(staffBudget(l))} used
          </dd>
        </div>
      </dl>
      <div className="fx-columns">
        <section>
          <h2>Goals for this season</h2>
          {o.goals.length ? (
            <ul className="fx-goals">
              {o.goals.map((g) => {
                const now = goalNow(l, g);
                return (
                  <li key={g.kind}>
                    <div>
                      <strong>{goalText(g)}</strong>
                      <span>{now.text}</span>
                    </div>
                    <b data-good={now.met}>{now.met ? "On course" : "Not yet"}</b>
                    <small>Trust ±{g.worth}</small>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No goals now. The owner sets them at the next training camp.</Empty>
          )}
        </section>
        <section>
          <h2>What the owner does</h2>
          <ul className="fx-notes">
            <li>More trust means a higher staff budget. Nobody loses the job over low trust.</li>
            <li>
              If the bank is empty after the season, the owner pays the debt, and you lose 8 trust.
            </li>
            <li>Money above {money(l.config.cap * economy.most)} is taken out after the season.</li>
            <li>Winning the championship adds 20 trust.</li>
            <li>
              Falling three places or more in the league and missing the playoffs costs {fallCost}{" "}
              trust.
            </li>
          </ul>
        </section>
      </div>
      <h2>Earlier seasons</h2>
      {o.reviews.length ? (
        <div className="fx-columns">
          {o.reviews.map((r) => (
            <section key={r.season}>
              <h3>
                {r.season}–{String(r.season + 1).slice(2)}: trust {r.trust}
                {r.champion && ", champions"}
              </h3>
              {r.goals.length ? (
                <Points
                  rows={r.goals.map((g) => [
                    goalText(g),
                    g.met ? 1 : -1,
                    (g.met ? "+" : "−") + g.worth,
                  ])}
                />
              ) : (
                <p className="fx-muted">No goals were set.</p>
              )}
            </section>
          ))}
        </div>
      ) : (
        <Empty>Nothing yet. The first review comes after the final.</Empty>
      )}
    </main>
  );
}
