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
import { Grid, Panel, Top } from "../ui/Layout";
import { Ring } from "../ui/PlayerCard";
import { Empty, Points } from "../ui/parts";
import { go } from "../ui/store";

export function Owner({ l }: { l: League }) {
  const o = officeOf(l),
    used = payroll(l, l.user).staff,
    budget = staffBudget(l);
  return (
    <main className="work fx-page">
      <Top title="Owner" note="Sets goals at training camp and judges them after the final." />
      <Grid cols="minmax(16rem,1fr) minmax(0,2.4fr)">
        <Panel title="Trust in you">
          <div className="fx-fill fx-trustbox">
            <div className="fx-trust">
              <Ring value={o.trust} text={String(o.trust)} label="Trust" />
              <strong>{trustText(o.trust)}</strong>
              <span className="fx-muted">{o.trust} of 100</span>
            </div>
            <h3>
              Staff budget <button onClick={() => go("Staff")}>Staff</button>
            </h3>
            <ul className="fx-bars">
              <li>
                <span>Used</span>
                <i>
                  <i style={{ width: Math.min(100, (used / budget) * 100) + "%" }} />
                </i>
                <b>{money(used)}</b>
                <small className="fx-muted">
                  of {money(budget)} a season. More trust means a higher budget.
                </small>
              </li>
            </ul>
          </div>
        </Panel>
        <Grid rows="minmax(0,1fr) minmax(0,1fr)">
          <Panel title="Goals for this season">
            {o.goals.length ? (
              <ul className="fx-goals fx-spread">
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
          </Panel>
          <Grid cols="minmax(0,1fr) minmax(0,1fr)">
            <Panel title="What the owner does">
              <ul className="fx-notes">
                <li>Nobody loses the job over low trust.</li>
                <li>
                  If the bank is empty after the season, the owner pays the debt, and you lose 8
                  trust.
                </li>
                <li>
                  Money above {money(l.config.cap * economy.most)} is taken out after the season.
                </li>
                <li>Winning the championship adds 20 trust.</li>
                <li>
                  Falling three places or more in the league and missing the playoffs costs{" "}
                  {fallCost} trust.
                </li>
              </ul>
            </Panel>
            <Panel title="Earlier seasons">
              {o.reviews.length ? (
                <div>
                  {o.reviews.map((r) => (
                    <div key={r.season}>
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
                    </div>
                  ))}
                </div>
              ) : (
                <Empty>Nothing yet. The first review comes after the final.</Empty>
              )}
            </Panel>
          </Grid>
        </Grid>
      </Grid>
    </main>
  );
}
