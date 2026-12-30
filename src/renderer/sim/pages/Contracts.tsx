import { contractLimit, maxTerm } from "../franchise/market.mts";
import { useEffect, useState } from "react";
import {
  ageOf,
  clubName,
  clubOf,
  contractSeason,
  endsIn,
  money,
  overall,
  roster,
  seasonLabel,
  shortDate,
} from "../franchise/core.mts";
import { clauseNames, clauseText } from "../franchise/clauses.mts";
import {
  asks,
  affiliateSalary,
  twoWayEligible,
  bidFor,
  buyout,
  buyoutCost,
  canTalk,
  committed,
  entryDeal,
  keptBy,
  offerContract,
  payroll,
  restricted,
  talksWith,
  type Reply,
} from "../franchise/market.mts";
import { capForecast, forecastText } from "../franchise/salaryCap.mts";
import { moodText, moraleOf } from "../franchise/morale.mts";
import { promiseKinds, promiseText } from "../franchise/promises.mts";
import type { ClauseKind, League, Player, PromiseKind } from "../franchise/types.mts";
import { agentFor, swayOn, viewOf } from "../franchise/agents.mts";
import { patienceOf } from "../franchise/negotiate.mts";
import { offersTo } from "../franchise/offers.mts";
import { styles, wantsOf, wantText } from "../franchise/wants.mts";
import { basicCols, ClubCell, dealCols, nameCol, TalkButton } from "../ui/bits";
import { Sure } from "../ui/Sure";
import { MoneyInput } from "../ui/MoneyInput";
import { Grid, Panel, Top } from "../ui/Layout";
import { Pick, Points, Tabs } from "../ui/parts";
import {
  fail,
  markExtensionReviewed,
  openPlayer,
  use,
  useFranchise,
  act,
  useTab,
} from "../ui/store";
import { PositionTable } from "../ui/PositionTable";
import { Table } from "../ui/Table";
import { Agents } from "./Agents";
import { PayrollPlanner } from "./PayrollPlanner";
import { OwnRestricted } from "./Restricted";

type Row = { p: Player };
const tabs = ["Payroll", "Extensions", "Restricted", "Agents", "League caps"] as const;
export function Contracts({ l }: { l: League }) {
  const [tab, setTab] = useTab("Contracts", tabs);
  const [planner, setPlanner] = useState(false);
  // Back, sorting and position changes keep the same review. Leaving the tab or advancing ends it.
  useEffect(() => {
    if (tab !== "Extensions") return;
    return () => useFranchise.setState({ reviewedExtensions: undefined });
  }, [tab, l.id, l.user, l.date]);
  const cap = payroll(l, l.user);
  const next = capForecast(l);
  const years = [0, 1, 2, 3, 4];
  const firstYear = contractSeason(l);
  const outlook = years.map((ahead) => committed(l, l.user, ahead));
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && p.contract);
  const most = Math.max(l.config.cap, ...outlook);
  return (
    <main className="work fx-page">
      <Top
        title="Contracts"
        tabs={<Tabs label="Contracts" list={tabs} value={tab} onChange={setTab} />}
        note={
          !l.config.capGrowth
            ? undefined
            : next
              ? forecastText(l, next)
              : ["Regular season", "Playoffs"].includes(l.phase)
                ? `The cap is ${money(l.config.cap)}. The league gives a forecast for next season on January 15.`
                : `The cap is ${money(l.config.cap)}.`
        }
      >
        {tab === "Payroll" && (
          <button aria-pressed={planner} onClick={() => setPlanner(!planner)}>
            {planner ? "Current payroll" : "Roster planner"}
          </button>
        )}
      </Top>
      {tab === "Payroll" && planner && <PayrollPlanner key={l.id + l.user + l.date} l={l} />}
      {!(tab === "Payroll" && planner) && (
        <dl className="fx-facts fx-facts-row">
          {(
            [
              ["Cap space", cap.space],
              ["Cap used", cap.used],
              ["Roster", cap.active],
              ["Affiliate over the limit", cap.minors],
              ["Buyouts", cap.dead],
              ["Kept in trades", cap.retained],
              ["Injury relief", -cap.relief],
              ...(cap.openingAdjustment
                ? [["Opening estimate", cap.openingAdjustment] as const]
                : []),
              ["Staff, not on the cap", cap.staff],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt
                title={
                  k === "Injury relief"
                    ? "Today's cap credit can change before a player is cleared. See the medical report for the estimated return."
                    : k === "Opening estimate"
                      ? "This estimate affects only the cap and ends on July 1."
                      : undefined
                }
              >
                {k}
              </dt>
              <dd data-bad={(k === "Cap space" && v < 0) || undefined}>{money(v)}</dd>
            </div>
          ))}
          {l.config.nhlRules && (
            <div title="Pending offer sheets and arbitration count too">
              <dt>Contract slots</dt>
              <dd>
                {cap.contracts} of {contractLimit}
              </dd>
            </div>
          )}
        </dl>
      )}
      {!(tab === "Payroll" && planner) && cap.floorShortfall > 0 && (
        <p className="fx-alert">You are {money(cap.floorShortfall)} under the cap floor.</p>
      )}
      {tab === "Payroll" && !planner && (
        <div className="fx-fill">
          <div
            className="fx-outlook"
            role="img"
            aria-label={years
              .map((y) => `${seasonLabel(firstYear + y)} ${money(outlook[y])}`)
              .join(", ")}
          >
            {years.map((y) => (
              <div key={y}>
                <span>{seasonLabel(firstYear + y)}</span>
                <b>{money(outlook[y])}</b>
                <i>
                  <i style={{ width: (outlook[y] / most) * 100 + "%" }} />
                </i>
              </div>
            ))}
          </div>
          <PositionTable<Row>
            label="Payroll"
            rows={own.map((p) => ({ p }))}
            id={(r) => r.p.id}
            sort={{ key: "salary", dir: -1 }}
            cols={[
              nameCol(l),
              ...basicCols<Row>(l),
              {
                key: "where",
                label: "Status",
                text: true,
                value: (r) => (r.p.status === "club" ? "Roster" : "Affiliate"),
              },
              ...dealCols<Row>(),
              {
                key: "ends",
                label: "Ends",
                title: "Last season, extensions included",
                value: (r) => endsIn(l, r.p),
              },
              {
                key: "type",
                label: "Type",
                text: true,
                value: (r) =>
                  r.p.contract!.next
                    ? `Extended, ${money(r.p.contract!.next.salary)} next`
                    : r.p.contract!.entry
                      ? "Entry level"
                      : r.p.contract!.clause
                        ? clauseNames[r.p.contract!.clause.kind]
                        : "Standard",
                show: (r) => (
                  <span title={r.p.contract!.clause ? clauseText(l, r.p) : undefined}>
                    {r.p.contract!.next
                      ? `Extended, ${money(r.p.contract!.next.salary)} next`
                      : r.p.contract!.entry
                        ? "Entry level"
                        : r.p.contract!.clause
                          ? clauseNames[r.p.contract!.clause.kind]
                          : "Standard"}
                  </span>
                ),
              },
              {
                key: "then",
                label: "Then",
                text: true,
                title: "Status when the contract ends",
                value: (r) =>
                  ageOf(l, r.p) + endsIn(l, r.p) - l.season < 27 ? "Restricted" : "Unrestricted",
              },
              {
                key: "buyout",
                label: "",
                value: () => null,
                show: (r) => (
                  <Sure
                    ask={`Buy out ${r.p.name}? It costs ${money(buyoutCost(r.p).amount)} of cap space a season for ${buyoutCost(r.p).years} seasons, and they become a free agent.`}
                    yes="Buy out"
                    run={() => act((x) => buyout(x, r.p.id), `${r.p.name} bought out.`)}
                  >
                    Buy out
                  </Sure>
                ),
              },
            ]}
          />
        </div>
      )}
      {tab === "Payroll" && !planner && keptBy(l, l.user).length > 0 && (
        <section className="fx-kept">
          <h2>Salary you still pay</h2>
          <ul className="fx-list">
            {keptBy(l, l.user).map((r) => (
              <li key={r.playerId}>
                <button className="fx-name" onClick={() => openPlayer(r.playerId)}>
                  {l.players[r.playerId].name}
                </button>
                <span>
                  {money(r.amount)} for {r.years} more season{r.years > 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === "Extensions" && (
        <PositionTable<Row>
          label="Extensions"
          keepPlayerOrder
          rows={expiring(l).map((p) => ({ p }))}
          id={(r) => r.p.id}
          sort={{ key: "ovr", dir: -1 }}
          empty="Everyone in the last season of a contract is signed."
          cols={[
            nameCol(l),
            ...basicCols<Row>(l),
            ...dealCols<Row>(),
            {
              key: "type",
              label: "Status",
              text: true,
              value: (r) => (restricted(l, r.p) ? "Restricted" : "Unrestricted"),
            },
            {
              key: "mood",
              label: "Morale",
              value: (r) => moraleOf(r.p),
              show: (r) => (r.p.request ? "Wants a trade" : moodText(moraleOf(r.p))),
            },
            {
              key: "ask",
              label: "Asking",
              value: (r) => talksWith(l, r.p).demand.salary,
              show: (r) => {
                const { demand } = talksWith(l, r.p);
                return `${money(demand.salary)} × ${demand.years}`;
              },
            },
            {
              key: "talk",
              label: "",
              value: () => null,
              show: (r) => <TalkButton l={l} p={r.p} />,
            },
          ]}
        />
      )}
      {tab === "Restricted" && <OwnRestricted l={l} />}
      {tab === "Agents" && <Agents l={l} />}
      {tab === "League caps" && (
        <Table
          label="League caps"
          rows={l.clubs.map((c) => ({
            c,
            cap: payroll(l, c.id),
            avg:
              roster(l, c.id).reduce((n, p) => n + overall(p), 0) /
              Math.max(1, roster(l, c.id).length),
          }))}
          id={(r) => r.c.id}
          sort={{ key: "space", dir: -1 }}
          selected={(r) => r.c.id === l.user}
          cols={[
            {
              key: "club",
              label: "Club",
              text: true,
              value: (r) => clubOf(l, r.c.id).city + " " + r.c.nickname,
              show: (r) => <ClubCell l={l} id={r.c.id} full />,
            },
            { key: "count", label: "Players", value: (r) => r.cap.count },
            {
              key: "avg",
              label: "Average OVR",
              value: (r) => r.avg,
              show: (r) => r.avg.toFixed(1),
            },
            {
              key: "used",
              label: "Cap used",
              value: (r) => r.cap.used,
              show: (r) => money(r.cap.used),
            },
            {
              key: "dead",
              label: "Buyouts and retained salary",
              value: (r) => r.cap.dead + r.cap.retained,
              show: (r) => money(r.cap.dead + r.cap.retained),
            },
            {
              key: "space",
              label: "Space",
              value: (r) => r.cap.space,
              show: (r) => money(r.cap.space),
            },
          ]}
        />
      )}
    </main>
  );
}
/** The user's players in the last season of a contract who have no new one, best first */
export const expiring = (l: League) =>
  Object.values(l.players)
    .filter((p) => p.clubId === l.user && p.contract && p.contract.years === 1 && !p.contract.next)
    .sort((a, b) => overall(b) - overall(a));
const moods = {
  yes: "Would sign this",
  close: "Close",
  talks: "Wants more, and will keep talking",
  insult: "Far too low. It hurts the talks",
};
const offerAnswers = {
  accept: "Signed",
  counter: "Wanted more",
  insult: "Called an insult",
  ended: "Ended negotiations",
};
/** Talks with one player: extension, free agent or draft pick. */
export function Talks({ l, p }: { l: League; p: Player }) {
  const first = talksWith(l, p);
  const { ask, demand } = first;
  const [salary, setSalary] = useState(demand.salary);
  const [affiliate, setAffiliate] = useState(false);
  const twoWay = affiliate && twoWayEligible(l, p);
  const [years, setYears] = useState(ask.years);
  const [clause, setClause] = useState<ClauseKind | "none">("none");
  const [promise, setPromise] = useState<PromiseKind | "none">("none");
  const [reply, setReply] = useState<Reply | null>(null);
  const stop = canTalk(l, p, l.user);
  const offer = {
    salary,
    years,
    ...(twoWay && { twoWay: true }),
    ...(clause !== "none" && { clause }),
    ...(promise !== "none" && { promise }),
  };
  const worth = promise === "none" ? 0 : (ask.lean?.promises?.[promise] ?? 0);
  const { mood, gap, ends } = talksWith(l, p, offer);
  const busy = useFranchise((s) => s.busy);
  const extension = p.clubId === l.user && !!p.contract;
  const entry = entryDeal(p),
    rival = bidFor(l, p.id),
    agent = agentFor(l, p),
    { by, rounds, why } = swayOn(l, p),
    patience = patienceOf(p, rounds) - patienceOf(p),
    past = offersTo(l, p.id);
  return (
    <section className="fx-talks">
      <h2>{extension ? "Extension" : "Contract offer"}</h2>
      {!entry && (
        <p>
          Looks for{" "}
          <b>
            {wantsOf(l, p)
              .map((w) => wantText[w.want].toLowerCase())
              .join(", then ")}
          </b>
          .
        </p>
      )}
      {rival && (
        <p className="fx-alert">
          {clubName(clubOf(l, rival.clubId))} offer {money(rival.salary)} for {rival.years} year
          {rival.years > 1 ? "s" : ""}. The player decides on {shortDate(rival.until)}.
        </p>
      )}
      {reply && (
        <div role="status" className="fx-alert">
          <p>{reply.text}</p>
          {!stop &&
            reply.options?.map((o) => (
              <button
                key={o.years + (o.clause ?? "")}
                onClick={() => {
                  setSalary(o.salary);
                  setYears(o.years);
                  setClause(o.clause ?? "none");
                }}
              >
                Use {money(o.salary)} × {o.years}
                {o.clause ? `, ${clauseNames[o.clause].toLowerCase()}` : ""}
              </button>
            ))}
        </div>
      )}
      {stop ? (
        <p className="fx-muted">{stop}</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const r = offerContract(l, p.id, { ...offer, salary: Math.round(salary) });
              use(r.league);
              markExtensionReviewed(p.id);
              setReply(r.reply);
              // Signing changes the form, so the answer also goes in the message bar.
              useFranchise.setState({
                error: "",
                note: r.reply.answer === "accept" ? r.reply.text : "",
              });
            } catch (x) {
              fail(x);
            }
          }}
        >
          <p>
            Asking {money(demand.salary)} for {ask.years} year{ask.years > 1 ? "s" : ""}.{" "}
            {ask.reason}.{extension && " The new deal starts when this one ends."}
            {!!l.talks[p.id]?.failed && " Negotiations failed before, so the price is higher."}
          </p>
          <div className="fx-field">
            <span>Salary a season</span>
            <MoneyInput
              label="Salary a season"
              min={l.config.minimum}
              max={Math.floor(l.config.cap * 0.2)}
              value={salary}
              onChange={setSalary}
            />
          </div>
          <Pick
            label="Years"
            value={String(years)}
            list={Array.from({ length: maxTerm(l, p, l.user) }, (_, i) => String(i + 1))}
            onChange={(v) => setYears(+v)}
          />
          {twoWayEligible(l, p) && (
            <>
              <Pick
                label="Assignment"
                value={twoWay ? "Two-way" : "One-way"}
                list={["One-way", "Two-way"] as const}
                onChange={(v) => {
                  setAffiliate(v === "Two-way");
                  setClause("none");
                  setPromise("none");
                }}
              />
              {twoWay && (
                <p>
                  Affiliate pay {money(affiliateSalary(salary))} a season. Normal waiver rules apply
                  before assignment. The NHL rate applies on recall.
                </p>
              )}
            </>
          )}
          {!entry && !twoWay && (
            <Pick
              label="Clause"
              value={clause}
              list={["none", "M-NTC", "NTC", "NMC"] as const}
              names={{ none: "No clause", ...clauseNames }}
              onChange={setClause}
            />
          )}
          {!entry && !twoWay && (
            <Pick
              label="Promise"
              value={promise}
              list={["none", ...promiseKinds(p)] as const}
              names={{
                none: "No promise",
                ...Object.fromEntries(promiseKinds(p).map((k) => [k, promiseText(p, k)])),
              }}
              onChange={setPromise}
            />
          )}
          <div className="fx-send">
            {ends && <p>The agent is out of patience. This offer ends negotiations.</p>}
            <div className="fx-interest">
              <i
                style={{ width: Math.min(100, Math.max(4, (1 - gap) * 100)) + "%" }}
                data-ok={mood === "yes" || undefined}
              />
              <span>{ends && mood === "talks" ? "Wants more" : moods[mood]}</span>
            </div>
            <button className="primary" disabled={!!busy}>
              Send offer
            </button>
          </div>
          {promise !== "none" && (
            <p className="fx-muted">
              {worth >= 0.005
                ? `Worth ${Math.round(worth * 100)}% of the salary to this player. The game checks it for one season.`
                : "This player does not care about that, but you would still have to keep it."}
            </p>
          )}
          {!entry && (
            <p className="fx-muted">
              Agent: {agent.name}, {agent.style.toLowerCase()}. {styles[agent.style].about} View of
              you: {viewOf(l, agent).word.toLowerCase()}.
            </p>
          )}
          {!entry && why && (
            <p>
              The agent asks {Math.abs(by * 100)}% {by < 0 ? "less" : "more"}
              {patience > 0 && " and hears one more offer"}
              {patience < 0 && " and hears one offer fewer"}. {why.label} on {shortDate(why.date)}{" "}
              {why.date.slice(0, 4)}.
            </p>
          )}
          <Points
            rows={ask.parts.map((x) => [
              x.label,
              -x.by,
              `${x.by > 0 ? "+" : "−"}${Math.abs(x.by * 100).toFixed(0)}%`,
            ])}
          />
        </form>
      )}
      {past.length > 0 && (
        <>
          <h3>Past offers</h3>
          <ul className="fx-close">
            {past.map((o, i) => (
              <li key={i}>
                {shortDate(o.date)} {o.date.slice(0, 4)}: {money(o.salary)} × {o.years}
                {o.clause ? `, ${clauseNames[o.clause].toLowerCase()}` : ""}
                {o.promise ? ", with a promise" : ""}.{" "}
                <span className="fx-muted">
                  {offerAnswers[o.answer]}
                  {o.want ? `, asked for ${money(o.want.salary)} × ${o.want.years}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
