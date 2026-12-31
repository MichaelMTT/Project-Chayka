import { JobInvitation } from "./JobInvitation";
import type { ReactNode } from "react";
import { money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import {
  acceptMandate,
  canAgree,
  counterGoal,
  vision,
  usableStaff,
  earnedStaff,
  staffReward,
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
import { act, go } from "../ui/store";

export function Owner({ l, tabs }: { l: League; tabs?: ReactNode }) {
  const o = officeOf(l),
    a = o.owner,
    m = o.mandate,
    used = payroll(l, l.user).staff,
    budget = staffBudget(l),
    earned = earnedStaff(l),
    usable = usableStaff(l),
    counter = counterGoal(l),
    final = o.reviews.find((r) => r.season === l.season)?.staffReward,
    reward = final ?? staffReward(l);
  return (
    <main className="work fx-page">
      <Top
        title="Staff & Ownership"
        tabs={tabs}
        note={
          m
            ? m.plan +
              " · Year " +
              Math.min(m.years, l.season - m.start + 1) +
              " of " +
              m.years +
              " · " +
              m.choice
            : "Sets goals at training camp and judges them after the final."
        }
      />
      <JobInvitation l={l} />
      <Grid cols="minmax(16rem,1fr) minmax(0,2.4fr)">
        <Panel title="Trust in you">
          <div className="fx-fill fx-trustbox">
            <div className="fx-trust" data-urgent={o.trust < 25 || undefined}>
              <Ring value={o.trust} text={String(o.trust)} label="Trust" />
              <strong>
                {o.trust < 25 ? "⚠ " : ""}
                {trustText(o.trust)}
              </strong>
              <span className="fx-muted">{o.trust} of 100</span>
            </div>
            <h3>
              Staff budget <button onClick={() => go("Front office", "Staff")}>Staff</button>
            </h3>
            <ul className="fx-bars">
              <li>
                <span>Used</span>
                <i>
                  <i style={{ width: Math.min(100, (used / budget) * 100) + "%" }} />
                </i>
                <b>{money(used)}</b>
                <small className="fx-muted">
                  of {money(budget)} this season.
                  {earned > 0 &&
                    " Earned " +
                      money(earned) +
                      " last season. " +
                      money(usable) +
                      " available now."}
                  {usable < earned && " Spending is limited by cash reserves or the current cap."}
                  {!!o.sales?.approved && " Includes " + money(o.sales.approved) + " by request."}
                </small>
              </li>
            </ul>
            {reward && (
              <div>
                <h3>Next season’s staff increase</h3>
                <strong>
                  {final ? "Earned" : "Projected"} +{money(reward.amount)}
                </strong>
                <p>
                  Goals worth more trust earn a larger share.{" "}
                  {final ? "The final review is complete." : "The forecast uses today’s results."}
                </p>
                <p className="fx-muted">
                  Maximum of 0.5% of the cap. Hiring needs four dollars in reserve per extra dollar.
                </p>
              </div>
            )}
          </div>
        </Panel>
        <Grid rows={o.goals.length ? "minmax(0,1fr) minmax(0,1fr)" : "auto minmax(0,1fr)"}>
          <Panel title={a ? "Season goals · " + a.priority + " focus" : "Goals for this season"}>
            {o.goals.length ? (
              <ul className="fx-goals fx-spread">
                {o.goals.map((g, i) => {
                  const now = goalNow(l, g);
                  return (
                    <li key={g.kind}>
                      <div>
                        <strong>{goalText(g)}</strong>
                        <span>
                          {now.text}
                          {reward && " · Staff forecast +" + money(reward.contributions[i])}
                          {g.kind === "usage" && (
                            <span>
                              Forwards need 16 NHL or 15 AHL minutes. Defencemen need 21 or 20.
                            </span>
                          )}
                        </span>
                      </div>
                      <b data-good={now.met}>{now.met ? "On course" : "Not yet"}</b>
                      <small>
                        {a ? "Up to +" : "Trust ±"}
                        {g.worth}
                        {a ? " trust" : ""}
                      </small>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>
                {final
                  ? "The season is reviewed below. The next goals come at training camp."
                  : "No goals now. The owner sets them at the next training camp."}
              </Empty>
            )}
          </Panel>
          <Grid cols="minmax(0,1fr) minmax(0,1fr)">
            {m && a ? (
              <Panel title="Owner’s plan">
                <p>
                  {m.plan} for {m.years} seasons. {vision(m)}
                </p>
                <p>
                  Patience {a.patience}/3 · Ambition {a.ambition}/3 · Spending {a.spending}/3 ·
                  Involvement {a.involvement}/3
                </p>
                {canAgree(l) && counter ? (
                  <>
                    <p>
                      Terms apply automatically at the first game. Counter for a lighter team target
                      each year at a one-time cost of {m.cost} trust. This year’s alternative is “
                      {goalText(counter)}”.
                    </p>
                    <div className="fx-actions">
                      <button onClick={() => act((x) => acceptMandate(x, false))}>Agree</button>
                      <button onClick={() => act((x) => acceptMandate(x, true))}>
                        Counter (−{m.cost} trust)
                      </button>
                    </div>
                  </>
                ) : (
                  <p>
                    {m.choice === "Countered"
                      ? "Your counter reduced the team target for this agreement."
                      : "The original targets apply automatically."}
                  </p>
                )}
                <p>
                  Ambition sets the team's performance goal. Patience softens losses. Spending sets
                  the base staff budget. Involvement sets the cost of a counter.
                </p>
                <p>
                  Close finishes earn partial credit. Winning the championship adds 20 trust. This
                  owner does not dismiss managers.
                </p>
              </Panel>
            ) : (
              <Panel title="What the owner does">
                <ul className="fx-notes">
                  <li>Nobody loses the job over low trust.</li>
                  <li>Only hockey goals affect your review.</li>
                  <li>Winning the championship adds 20 trust.</li>
                  <li>
                    Falling three places or more in the league and missing the playoffs costs{" "}
                    {fallCost} trust.
                  </li>
                </ul>
              </Panel>
            )}
            <Panel title={a ? "Reviews from the owner" : "Earlier seasons"}>
              {o.updates
                ?.filter((u) => u.season === l.season && u.stage !== "Final")
                .map((u) => (
                  <div key={u.stage} className="fx-progress">
                    <h3>{u.stage}</h3>
                    <ul className="fx-notes">
                      {u.text.split(/\. (?=[A-Z])/).map((x) => (
                        <li key={x}>{x.replace(" — ", ": ").replace(/\.?$/, ".")}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              {o.reviews.length ? (
                <div>
                  {o.reviews.map((r) => (
                    <div key={r.season}>
                      <h3>
                        {r.season}–{String(r.season + 1).slice(2)}: trust {r.trust}
                        {r.champion && ", champions"}
                      </h3>
                      {r.staffReward && (
                        <p>
                          Earned +{money(r.staffReward.amount)} for staff in {r.season + 1}.
                        </p>
                      )}
                      {r.goals.length ? (
                        <Points
                          rows={r.goals.map((g, i) => [
                            goalText(g) +
                              (g.change !== undefined ? " · " + g.text : "") +
                              (r.staffReward
                                ? " · Staff +" + money(r.staffReward.contributions[i])
                                : ""),
                            g.change ?? (g.met ? 1 : -1),
                            g.change !== undefined
                              ? (g.change > 0 ? "+" : "") + g.change
                              : (g.met ? "+" : "−") + g.worth,
                          ])}
                        />
                      ) : (
                        <p className="fx-muted">No goals were set.</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : a ? (
                <p>
                  Game 20, midseason and the trade deadline are progress reports. Trust changes
                  after the final.
                </p>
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
