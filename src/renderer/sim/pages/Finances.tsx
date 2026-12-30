import { useState, type ReactNode } from "react";
import { clubOf, dollars, longDate, money, shortDate } from "../franchise/core.mts";
import {
  balance,
  investment,
  earnedStaff,
  usableStaff,
  staffReward,
  policies,
  policyFor,
  requestInvestment,
  setPolicy,
  staffBudget,
  costs,
  crowdFor,
  economy,
  forecast,
  gateAt,
  incomes,
  officeOf,
  priceRange,
  result,
  setPrice,
  usualPrice,
} from "../franchise/office.mts";
import type { League, Ledger } from "../franchise/types.mts";
import { Grid, Panel, Top } from "../ui/Layout";
import { payroll } from "../franchise/market.mts";
import { Pick } from "../ui/parts";
import { ClubCell } from "../ui/bits";
import { act, openGame } from "../ui/store";
import { Table } from "../ui/Table";

const names = {
  tickets: "Tickets",
  concessions: "Food and drink",
  sponsors: "Sponsors",
  league: "Television and league",
  owner: "Paid in by the owner",
  players: "Player salaries",
  buyouts: "Bought-out contracts",
  staff: "Staff",
  operations: "Arena, travel and offices",
  payout: "Taken out by the owner",
};
const percent = (v: number) => Math.round(v * 100) + "%";
const crowd = (b: Ledger) => (b.gates ? Math.round(b.crowd / b.gates) : 0);
const season = (y: number) => `${y}–${String(y + 1).slice(2)}`;

export function Finances({ l, tabs }: { l: League; tabs?: ReactNode }) {
  const o = officeOf(l),
    now = o.book,
    end = forecast(l),
    last = o.past[0];
  const running = l.phase === "Training camp" || l.phase === "Regular season";
  const shown: [string, Ledger][] = [["So far", now]];
  if (running) shown.push(["Forecast", end]);
  if (last) shown.push([season(last.season), last]);
  const line = (part: "in" | "out", key: string) => {
    const read = (b: Ledger) => (b[part] as Record<string, number>)[key];
    // Money to and from the owner is rare, so it only shows when there was some.
    if ((key === "owner" || key === "payout") && !shown.some(([, b]) => read(b))) return null;
    return (
      <tr key={key}>
        <td>{names[key as "tickets"]}</td>
        {shown.map(([name, b]) => (
          <td key={name}>{money(part === "in" ? read(b) : -read(b))}</td>
        ))}
      </tr>
    );
  };
  return (
    <main className="work fx-page">
      <Top
        title="Front office"
        tabs={tabs}
        note={
          season(now.season) +
          (now.since ? `. The books were opened on ${longDate(now.since)}` : "")
        }
      />
      <dl className="fx-facts fx-facts-row">
        <div>
          <dt>In the bank</dt>
          <dd data-bad={balance(now) < 0 || undefined}>{money(balance(now))}</dd>
        </div>
        <div>
          <dt title="With today's contracts, ticket price and interest. Playoff games come on top.">
            {running ? "Forecast for the season" : "Result of the season"}
          </dt>
          <dd data-bad={result(end) < 0 || undefined}>{money(result(end))}</dd>
        </div>
        <div>
          <dt>Average attendance</dt>
          <dd>
            {now.gates
              ? `${crowd(now).toLocaleString("en-US")} (${percent(crowd(now) / economy.arena)})`
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Interest in the club</dt>
          <dd>{Math.round(o.interest)} of 100</dd>
        </div>
      </dl>
      <Grid cols="minmax(0,1.1fr) minmax(0,1fr)" rows="minmax(0,2fr) minmax(0,1fr)">
        <Panel title="Income and costs">
          <table className="fx-table fx-spread">
            <thead>
              <tr>
                <th>
                  <span className="sr-only">Line</span>
                </th>
                {shown.map(([name]) => (
                  <th key={name}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {incomes.map((k) => line("in", k))}
              {costs.map((k) => line("out", k))}
              <tr>
                <td>
                  <b>Result</b>
                </td>
                {shown.map(([name, b]) => (
                  <td key={name}>
                    <b>{money(result(b))}</b>
                  </td>
                ))}
              </tr>
              <tr>
                <td>In the bank</td>
                {shown.map(([name, b]) => (
                  <td key={name}>{money(balance(b))}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </Panel>
        {o.sales ? (
          <Business l={l} running={running} />
        ) : (
          <Tickets key={o.price} l={l} running={running} />
        )}
        <Panel title="Home games">
          <Table
            label="Home games"
            size={20}
            rows={o.home.flatMap((h) => {
              const g = l.schedule.find((x) => x.id === h.id);
              return g ? [{ ...h, g }] : [];
            })}
            id={(r) => r.id}
            empty="No home game has been played yet."
            cols={[
              {
                key: "date",
                label: "Date",
                text: true,
                value: (r) => r.g.date,
                show: (r) => (
                  <button className="fx-name" onClick={() => openGame(r.id)}>
                    {shortDate(r.g.date)}
                  </button>
                ),
              },
              {
                key: "foe",
                label: "Against",
                text: true,
                value: (r) => clubOf(l, r.g.away).short,
                show: (r) => <ClubCell l={l} id={r.g.away} />,
              },
              {
                key: "crowd",
                label: "Attendance",
                value: (r) => r.crowd,
                show: (r) => r.crowd.toLocaleString("en-US"),
              },
              {
                key: "full",
                label: "Seats sold",
                value: (r) => r.crowd / economy.arena,
                show: (r) => percent(r.crowd / economy.arena),
              },
              {
                key: "income",
                label: "Income",
                value: (r) => r.income,
                show: (r) => money(r.income),
              },
            ]}
          />
        </Panel>
        <Panel title="Earlier seasons">
          <Table
            label="Earlier seasons"
            rows={o.past}
            id={(b) => String(b.season)}
            empty="Nothing yet. A season is filed here when the next training camp opens."
            cols={[
              {
                key: "season",
                label: "Season",
                text: true,
                value: (b) => b.season,
                show: (b) => season(b.season) + (b.since ? `, from ${shortDate(b.since)}` : ""),
              },
              { key: "crowd", label: "Average attendance", value: crowd },
              ...(["tickets", "players"] as const).map((k) => ({
                key: k,
                label: names[k],
                value: (b: Ledger) => (k === "tickets" ? b.in[k] : b.out[k]),
                show: (b: Ledger) => money(k === "tickets" ? b.in[k] : b.out[k]),
              })),
              { key: "result", label: "Result", value: result, show: (b) => money(result(b)) },
              { key: "bank", label: "In the bank", value: balance, show: (b) => money(balance(b)) },
            ]}
          />
        </Panel>
      </Grid>
    </main>
  );
}
function Business({ l, running }: { l: League; running: boolean }) {
  const o = officeOf(l),
    s = o.sales!,
    policy = policyFor(l, s.mode),
    gate = gateAt(l, o.price),
    cap = payroll(l, l.user),
    ask = investment(l),
    earned = earnedStaff(l),
    reward = staffReward(l);
  return (
    <Panel title="Business operations">
      <div className="fx-actions">
        {running ? (
          <Pick
            label="Ticket policy"
            list={policies}
            value={s.mode}
            onChange={(v) => act((x) => setPolicy(x, v))}
          />
        ) : (
          <span>Season closed</span>
        )}
        <strong>{s.mode === "Delegated" ? "Staff chose " + policy : policy}</strong>
      </div>
      <p>
        {policy === "Premium"
          ? "Higher prices rely on strong demand and risk fewer renewals."
          : policy === "Access"
            ? "Lower prices encourage attendance and renewals."
            : "Steady prices balance income and renewals."}{" "}
        {s.mode === "Delegated"
          ? "Staff adjust prices after each game. No action needed."
          : "Your policy stays in place across seasons. Choose Delegated to hand pricing back to staff."}
      </p>
      <table className="fx-table">
        <thead>
          <tr>
            <th>Regular season</th>
            <th>Seats</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Season tickets · locked</td>
            <td>{s.sold.toLocaleString("en-US")}</td>
            <td>{dollars(s.memberPrice)}</td>
          </tr>
          <tr>
            <td>Single game · available</td>
            <td>{(economy.arena - s.sold).toLocaleString("en-US")}</td>
            <td>{dollars(usualPrice(l) * o.price)}</td>
          </tr>
        </tbody>
      </table>
      {running && (
        <p className="fx-muted">
          Estimated home date · {gate.crowd.toLocaleString("en-US")} fans · {money(gate.tickets)}{" "}
          tickets. Demand is simulated.
        </p>
      )}
      <h3>Hockey operations</h3>
      <p>
        Staff {money(cap.staff)} of {money(staffBudget(l))} · Player cap space {money(cap.space)}
      </p>
      {earned > 0 && (
        <p>
          Earned {money(earned)} last season. Available for hiring now {money(usableStaff(l))}.
        </p>
      )}
      {reward && (
        <p>
          Hockey goals project +{money(reward.amount)} for next season’s staff budget. This season’s
          request is separate.
        </p>
      )}
      {ask.reason ? (
        <p className="fx-muted">{ask.reason}</p>
      ) : (
        <button
          onClick={() => act(requestInvestment, "The owner increased this season’s staff budget.")}
        >
          Request {money(ask.amount)} for staff
        </button>
      )}
      <p>Only signed staff salaries use cash. The player cap stays the same.</p>
    </Panel>
  );
}
function Tickets({ l, running }: { l: League; running: boolean }) {
  const o = officeOf(l),
    base = usualPrice(l);
  const [price, set] = useState(o.price);
  const gate = gateAt(l, price),
    was = gateAt(l, o.price);
  const row = (label: string, a: string, b: string) => (
    <tr>
      <td>{label}</td>
      <td>{a}</td>
      <td>{b}</td>
    </tr>
  );
  const full = (p: number) => percent(crowdFor(l, p));
  return (
    <Panel title="Ticket price">
      <div className="fx-fill fx-tickets">
        <label className="fx-price">
          <span>
            Average ticket <b>{dollars(base * price)}</b>
          </span>
          <input
            type="range"
            min={priceRange.from}
            max={priceRange.to}
            step={0.05}
            value={price}
            aria-valuetext={dollars(base * price)}
            onChange={(e) => set(Math.round(+e.target.value * 100) / 100)}
          />
        </label>
        <table className="fx-table">
          <thead>
            <tr>
              <th>A home game</th>
              <th>Now</th>
              <th>At this price</th>
            </tr>
          </thead>
          <tbody>
            {row("Seats sold", full(o.price), full(price))}
            {row(
              "Income",
              money(was.tickets + was.concessions),
              money(gate.tickets + gate.concessions),
            )}
            {running &&
              row(
                "Forecast for the season",
                money(result(forecast(l))),
                money(result(forecast(l, price))),
              )}
          </tbody>
        </table>
        <p className="fx-muted">
          The usual price in this league is {dollars(base)}. A higher price also makes people lose
          interest over time, and a good record wins them back.
        </p>
        <button
          className="primary"
          disabled={price === o.price}
          onClick={() =>
            act((x) => setPrice(x, price), `Tickets now cost ${dollars(base * price)} on average.`)
          }
        >
          Set the price
        </button>
      </div>
    </Panel>
  );
}
