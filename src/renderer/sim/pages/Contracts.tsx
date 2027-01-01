import { contractAdvice } from "../franchise/contractAdvice.mts";
import type { Terms } from "../franchise/negotiate.mts";
import { fixedEntryYears } from "../franchise/worldEntry.mts";
import { publicUnits } from "../franchise/proKnowledge.mts";
import { contractLimit, maxTerm } from "../franchise/market.mts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ageOf,
  dollars,
  clubName,
  clubOf,
  contractSeason,
  daysBetween,
  endsIn,
  money,
  overall,
  seasonLabel,
  shortDate,
} from "../franchise/core.mts";
import { activeClause, clauseNames, clauseText } from "../franchise/clauses.mts";
import {
  affiliateSigningBlock,
  affiliateSalary,
  affiliateMinimum,
  affiliateMaximum,
  payText,
  twoWayEligible,
  bidFor,
  buyout,
  buyoutCost,
  canTalk,
  seekingNhl,
  committed,
  entryDeal,
  offerLimit,
  keptBy,
  offerContract,
  payroll,
  restricted,
  extensionCounter,
  talksWith,
  type Reply,
} from "../franchise/market.mts";
import { bigSigning } from "../franchise/moments.mts";
import { capForecast, forecastText } from "../franchise/salaryCap.mts";
import { moodText, moraleOf } from "../franchise/morale.mts";
import { promiseKinds, promiseText } from "../franchise/promises.mts";
import type { ClauseKind, League, Player, PromiseKind } from "../franchise/types.mts";
import { agentFor, swayOn, viewOf } from "../franchise/agents.mts";
import { offerWorth, patienceOf, salaryFor } from "../franchise/negotiate.mts";
import { offersTo } from "../franchise/offers.mts";
import { styles, wantsOf, wantText } from "../franchise/wants.mts";
import { basicCols, TeamLink, dealCols, nameCol, TalkButton } from "../ui/bits";
import { Sure } from "../ui/Sure";
import { MoneyInput } from "../ui/MoneyInput";
import { seasonDates } from "../franchise/create.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import { Portrait } from "../ui/PlayerCard";
import { Top } from "../ui/Layout";
import { Pick, Points, Tabs } from "../ui/parts";
import {
  celebrate,
  fail,
  markExtensionReviewed,
  openPlayer,
  use,
  useFranchise,
  act,
  useTab,
} from "../ui/store";
import { byPlace, byPosition, byStatus, byWant, unhappy } from "../franchise/filters.mts";
import { FilterTable, nameOfRow } from "../ui/Filters";
import { Table } from "../ui/Table";
import { tabsOf } from "../ui/pages.mts";
import { UnsignedPicks } from "./Scouting";
import { Agents } from "./Agents";
import { PayrollPlanner } from "./PayrollPlanner";
import { OwnRestricted } from "./Restricted";

type Row = { p: Player };
const tabs = tabsOf.Contracts;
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
        title="Contracts & Cap"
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
              // What else is in the total, and only when it costs something.
              ...(
                [
                  ["Affiliate over the limit", cap.minors],
                  ["Buyouts", cap.dead],
                  ["Kept in trades", cap.retained],
                  ["Injury relief", -cap.relief],
                ] as const
              ).filter(([, v]) => v),
              ...(cap.openingAdjustment
                ? [["Opening estimate", cap.openingAdjustment] as const]
                : []),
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
          <FilterTable<Row>
            label="Payroll"
            tight
            kit={{
              search: nameOfRow,
              facets: [
                byPosition(),
                {
                  key: "ends",
                  label: "Ends",
                  any: "Ends in any year",
                  choices: [...new Set(own.map((p) => endsIn(l, p)))]
                    .sort((a, b) => a - b)
                    .map((y) => ({
                      id: String(y - l.season),
                      name: `Ends in ${y}`,
                      fits: (r) => endsIn(l, r.p) === y,
                    })),
                },
                byPlace(),
              ],
              quick: [
                {
                  key: "free",
                  name: "No clause",
                  title: "You can trade them anywhere without asking",
                  fits: (r) => !activeClause(l, r.p),
                },
                {
                  key: "leaves",
                  name: "Can leave",
                  title: "Unrestricted when the contract ends",
                  fits: (r) => ageOf(l, r.p) + endsIn(l, r.p) - l.season >= 27,
                },
                unhappy(),
              ],
            }}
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
      {tab === "Extensions" && <Core l={l} />}
      {tab === "Extensions" && (
        <FilterTable<Row>
          label="Extensions"
          keepPlayerOrder
          kit={{
            search: nameOfRow,
            facets: [byPosition(), byStatus(l), byWant(l)],
            quick: [
              {
                key: "talk",
                name: "Will talk",
                title: "Leaves out players who asked for a trade or ended the talks",
                fits: (r) => !canTalk(l, r.p, l.user),
              },
              unhappy(),
            ],
          }}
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
      {tab === "Unsigned picks" && <UnsignedPicks l={l} />}
      {tab === "Agents" && <Agents l={l} />}
      {tab === "League caps" && (
        <Table
          label="League caps"
          rows={l.clubs.map((c) => ({
            c,
            cap: payroll(l, c.id),
            units: publicUnits(l, c.id),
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
              show: (r) => <TeamLink l={l} id={r.c.id} full />,
            },
            { key: "count", label: "Players", value: (r) => r.cap.count },
            {
              key: "units",
              label: "F / D / G",
              text: true,
              title:
                "Estimated overall by position, with observed player counts. Your own roster uses known ratings.",
              value: (r) => r.units.map((u) => u.label).join(" / "),
              show: (r) => (
                <span>
                  {r.units.map((u) => u.label).join(" / ")}
                  <small className="fx-muted" style={{ display: "block" }}>
                    {r.units.map((u) => u.count + "/" + u.total).join(" · ")} observed
                  </small>
                </span>
              ),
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
/** The best players whose contracts end, and how long the user has to keep them */
function Core({ l }: { l: League }) {
  const list = expiring(l).slice(0, 4);
  if (!list.length) return null;
  const until = seasonDates(l.phase === "Free agency" ? l.season + 1 : l.season).market,
    days = daysBetween(l.date, until);
  return (
    <section className="fx-core" aria-label="Who stays">
      <div>
        <strong>{days}</strong>
        <span>{days === 1 ? "day" : "days"} until their contracts end</span>
      </div>
      <ul>
        {list.map((p) => {
          const { demand } = talksWith(l, p),
            { on, failed } = l.talks[p.id] ?? {};
          return (
            <li key={p.id} style={{ "--spot": clubOf(l, l.user).field } as CSSProperties}>
              <button onClick={() => openPlayer(p.id)}>
                <Portrait l={l} p={p} size={150} />
                <span>
                  <small>
                    {roleAt(l, p, l.user).text}, {overall(p)}
                  </small>
                  <strong>{p.name}</strong>
                  <b>
                    {money(demand.salary)} × {demand.years}
                  </b>
                  <small>
                    {p.request
                      ? "Wants a trade"
                      : failed
                        ? "Talks broke down"
                        : on
                          ? "Talks are open"
                          : `Morale: ${moodText(moraleOf(p)).toLowerCase()}`}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
/** The user's players in the last season of a contract who have no new one, best first */
export const expiring = (l: League) =>
  Object.values(l.players)
    .filter((p) => p.clubId === l.user && p.contract && p.contract.years === 1 && !p.contract.next)
    .sort((a, b) => overall(b) - overall(a));
const moods = {
  yes: "Player likes these terms",
  close: "Close",
  talks: "Wants more, and will keep talking",
  insult: "Far too low. It hurts the talks",
};
const offerAnswers = {
  accept: "Signed",
  counter: "Countered",
  insult: "Called an insult",
  ended: "Ended negotiations",
};
function ContractAdvice({
  l,
  p,
  counter,
  busy,
  apply,
}: {
  l: League;
  p: Player;
  counter?: Terms;
  busy: boolean;
  apply: (terms: Terms) => void;
}) {
  const [open, setOpen] = useState(false);
  const advice = open ? contractAdvice(l, p, counter) : null;
  const terms = advice?.terms;
  return (
    <details
      className="fx-contract-advice"
      onToggle={(e) => {
        const panel = e.currentTarget;
        setOpen(panel.open);
        if (panel.open)
          requestAnimationFrame(() => {
            if (panel.open) panel.scrollIntoView({ block: "start" });
          });
      }}
    >
      <summary>Contract advice</summary>
      {advice && (
        <div>
          {terms && (
            <p>
              <b>
                {dollars(terms.salary)} × {terms.years} yr
              </b>{" "}
              · {entryDeal(p, l) ? "Entry-level / Two-way" : terms.twoWay ? "Two-way" : "One-way"}
              {terms.minorSalary ? " · " + dollars(terms.minorSalary) + " AHL" : ""}
              {terms.assign && " \u00b7 Starts in AHL"}
            </p>
          )}
          {advice.warning && (
            <p>
              <b>{advice.warning}</b>
            </p>
          )}
          {advice.range && advice.range[0] !== advice.range[1] && (
            <p>
              Salary range · {dollars(advice.range[0])}–{dollars(advice.range[1])}
            </p>
          )}
          {advice.blocked && (
            <p>
              <b>{advice.blocked}</b>
            </p>
          )}
          {terms && !counter && !advice.blocked && (
            <>
              <p className="fx-muted">Fills the fields without sending.</p>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.currentTarget.closest("details")!.open = false;
                  apply(terms);
                }}
              >
                Apply suggestion
              </button>
            </>
          )}
          <p>{advice.impact}</p>
          <p>{advice.adviser}</p>

          <p>
            <b>Coach</b> · {advice.coach}
          </p>
          <p>
            <b>Scouting</b> · {advice.scout}
          </p>
          <p>{advice.evidence}</p>
        </div>
      )}
    </details>
  );
}

/** Talks with one player: extension, free agent or draft pick. */
export function Talks({ l, p }: { l: League; p: Player }) {
  const first = talksWith(l, p);
  const { ask, demand } = first;
  const resumed = extensionCounter(l, p);
  const initial = resumed?.options?.[0];
  // Match the value of the one-way ask using the existing negotiation pricing.
  // This is a starting offer only. Never replace a counter or a typed salary.
  const [suggested] = useState(() => {
    if (initial || !p.contract || p.clubId !== l.user || !twoWayEligible(l, p)) return null;
    if (!p.contract.minorSalary && p.status !== "minors" && roleAt(l, p, l.user).text !== "Extra")
      return null;
    const minor = Math.min(
      affiliateMaximum(p, demand.salary, l),
      Math.max(affiliateMinimum, p.contract.minorSalary ?? affiliateSalary(demand.salary)),
    );
    const value = offerWorth(ask, demand, false);
    return {
      salary: Math.min(
        offerLimit(l, p),
        salaryFor(ask, value, demand.years, undefined, false, undefined, minor),
      ),
      minorSalary: minor,
    };
  });
  const [affiliate, setAffiliate] = useState(initial ? !!initial.twoWay : suggested !== null);
  const [editedSalary, setSalary] = useState(
    initial?.salary ?? (suggested === null ? demand.salary : undefined),
  );
  const salary = editedSalary ?? (affiliate ? suggested?.salary : null) ?? demand.salary;
  const entry = entryDeal(p, l);
  const fixed = !!fixedEntryYears(l, p);
  const twoWay = entry || (affiliate && twoWayEligible(l, p));
  const [rate, setRate] = useState<number | null>(
    initial?.minorSalary ?? suggested?.minorSalary ?? null,
  );
  const [assign, setAssign] = useState(false);
  const maximum = affiliateMaximum(p, salary, l);
  const minorSalary =
    rate ??
    Math.min(
      maximum,
      Math.max(affiliateMinimum, p.contract?.minorSalary ?? affiliateSalary(salary)),
    );
  const [years, setYears] = useState(initial?.years ?? ask.years);
  const [clause, setClause] = useState<ClauseKind | "none">("none");
  const [promise, setPromise] = useState<PromiseKind | "none">(initial?.promise ?? "none");
  const [sent, setReply] = useState<{ reply: Reply; date: string } | null>(null);
  const reply = sent?.date === l.date ? sent.reply : resumed;
  const stop = canTalk(l, p, l.user);
  const offer = {
    salary,
    years,
    twoWay,
    ...(twoWay && { minorSalary, assign: assign && seekingNhl(p) }),
    ...(clause !== "none" && { clause }),
    ...(promise !== "none" && { promise }),
  };
  const worth = promise === "none" ? 0 : (ask.lean?.promises?.[promise] ?? 0);
  const { mood, gap, ends, patience: left } = talksWith(l, p, offer);
  const busy = useFranchise((s) => s.busy);
  const extension = p.clubId === l.user && !!p.contract;
  const terms = useRef<HTMLDivElement>(null);
  // A manual invalid draft stays local to MoneyInput until explicitly replaced.
  const [revision, setRevision] = useState(0);
  function fillTerms(o: Terms) {
    setRevision((n) => n + 1);
    setSalary(o.salary);
    revealTerms(true);
    setAffiliate(!!o.twoWay);
    setRate(o.minorSalary ?? null);
    setAssign(!!o.assign);
    setYears(o.years);
    setClause(o.clause ?? "none");
    setPromise(o.promise ?? "none");
  }
  // Measure the newly rendered fields against the sticky footer, including a reused counter.
  function revealTerms(focusTerms = false) {
    if (!extension && !focusTerms) return;
    requestAnimationFrame(() => {
      const pair = terms.current;
      if (!pair) return;
      if (focusTerms) pair.querySelector("select")?.focus();
      const form = pair.closest("form");
      const send = form?.querySelector(".fx-send");
      const fields = form?.querySelectorAll(".fx-field");
      const last = fields?.[fields.length - 1];
      if (
        send &&
        last &&
        last.getBoundingClientRect().bottom >
          Math.min(innerHeight, send.getBoundingClientRect().top)
      ) {
        pair.previousElementSibling?.scrollIntoView({ block: "start" });
        if (
          last.getBoundingClientRect().bottom >
          Math.min(innerHeight, send.getBoundingClientRect().top)
        )
          pair.scrollIntoView({ block: "start" });
      }
    });
  }
  // A fresh proposal may already be two-way. Keep a resumed agent reply at the top.
  useEffect(() => {
    if (!resumed) revealTerms();
  }, []);
  const initialAhl = twoWay && !entry && seekingNhl(p);
  const ahlBlock = initialAhl ? affiliateSigningBlock(l, p, salary, minorSalary) : null;
  const cap = !entry && seekingNhl(p) ? payroll(l, l.user) : null;
  const nhlFull = !!cap && cap.count >= l.config.roster;
  const destinationBlock = offer.assign
    ? ahlBlock
    : nhlFull
      ? "The NHL roster is full. Make room or choose an eligible two-way AHL signing."
      : cap && salary > cap.space
        ? `That is ${money(salary - cap.space)} over your cap space.`
        : null;
  const ready = mood === "yes" && !destinationBlock;
  const counter = reply?.options?.[0];
  const rival = bidFor(l, p.id),
    agent = agentFor(l, p),
    { by, rounds, why } = swayOn(l, p),
    full = patienceOf(p, rounds),
    patience = full - patienceOf(p),
    past = offersTo(l, p.id);
  return (
    <section className="fx-talks">
      <h2>{extension ? "Extension" : p.ahlDeal ? "NHL contract offer" : "Contract offer"}</h2>
      {!entry && (
        <p className="fx-agent">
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
        <div role="status" className="fx-reply" key={past.length} data-answer={reply.answer}>
          <p>{reply.text}</p>
          {counter?.minorSalary && !entry && seekingNhl(p) && (
            <p>
              Starts in the {counter.assign ? "AHL" : "NHL"}. The counter factors in two-way pay and
              term.
            </p>
          )}
          {!stop &&
            reply.options?.map((o) => (
              <button key={o.years + (o.clause ?? "")} onClick={() => fillTerms(o)}>
                Use {money(o.salary)} × {o.years}
                {payText(o) && ", " + payText(o)}
                {o.clause ? `, ${clauseNames[o.clause].toLowerCase()}` : ""}
              </button>
            ))}
        </div>
      )}
      {stop ? (
        <p className="fx-muted">{stop}</p>
      ) : (
        <form
          className={extension ? "fx-extension" : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || destinationBlock) return;
            try {
              const r = offerContract(l, p.id, { ...offer, salary: Math.round(salary) });
              use(r.league);
              markExtensionReviewed(p.id);
              const signed = r.league.players[p.id];
              if (r.reply.answer === "accept" && !offer.assign && bigSigning(r.league, signed))
                return celebrate({
                  kind: "signed",
                  id: p.id,
                  how: extension ? "stays" : entry ? "starts" : "joins",
                  salary: Math.round(salary),
                  years,
                });
              setReply({ reply: r.reply, date: l.date });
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
          <div className="fx-table2">
            <div>
              <small>{counter ? "Last counter" : entry ? "They ask" : "One-way ask"}</small>
              <strong>{money(counter?.salary ?? demand.salary)}</strong>
              <span>
                {(counter ?? demand).years} year{(counter ?? demand).years > 1 ? "s" : ""}
              </span>
            </div>
            <div data-ok={ready || undefined}>
              <small>{extension && twoWay ? "Two-way offer" : "You offer"}</small>
              <strong>{money(salary)}</strong>
              <span>
                {years} year{years > 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="fx-patience">
            <span>Patience</span>
            <span role="img" aria-label={left === 1 ? "One more offer" : `${left} more offers`}>
              {Array.from({ length: Math.max(left, full) }, (_, i) => (
                <i key={i} data-on={i < left || undefined} />
              ))}
            </span>
            <b data-low={left <= 1 || undefined}>
              {left === 1 ? "Last offer" : `${left} offers left`}
            </b>
          </div>
          <ContractAdvice l={l} p={p} counter={counter} busy={!!busy} apply={fillTerms} />
          <div className="fx-pair" ref={terms}>
            <Pick
              label="Years"
              value={String(years)}
              list={
                fixed
                  ? [String(ask.years)]
                  : Array.from({ length: maxTerm(l, p, l.user) }, (_, i) => String(i + 1))
              }
              onChange={(v) => setYears(+v)}
            />{" "}
            {twoWayEligible(l, p) && (
              <>
                {entry ? (
                  <strong>Entry-level / Two-way{fixed ? " / Reports to AHL" : ""}</strong>
                ) : (
                  <Pick
                    label="Contract type"
                    value={twoWay ? "Two-way" : "One-way"}
                    list={["One-way", "Two-way"] as const}
                    onChange={(v) => {
                      setAffiliate(v === "Two-way");
                      revealTerms();
                      setClause("none");
                      setPromise("none");
                      setAssign(
                        v === "Two-way" &&
                          nhlFull &&
                          !affiliateSigningBlock(l, p, salary, minorSalary),
                      );
                    }}
                  />
                )}
              </>
            )}
          </div>
          <div className="fx-field">
            <span>{extension ? "NHL cap hit per season" : "NHL salary per season"}</span>
            <MoneyInput
              key={revision}
              label={extension ? "NHL cap hit per season" : "Salary a season"}
              min={l.config.minimum}
              max={fixed ? offerLimit(l, p) : Math.floor(l.config.cap * 0.2)}
              value={salary}
              onChange={setSalary}
            />
          </div>
          {!entry && !twoWay && (
            <Pick
              label="Clause"
              value={clause}
              list={["none", "M-NTC", "NTC", "NMC"] as const}
              names={{ none: "No clause", ...clauseNames }}
              onChange={setClause}
            />
          )}
          {twoWay && (
            <>
              <div className="fx-field">
                <span>AHL salary per season</span>
                <MoneyInput
                  key={revision}
                  label="AHL salary"
                  min={affiliateMinimum}
                  max={maximum}
                  value={minorSalary}
                  onChange={setRate}
                />
              </div>
              {initialAhl && (
                <>
                  <Pick
                    label="Initial assignment"
                    value={assign ? "AHL" : "NHL"}
                    list={["NHL", "AHL"] as const}
                    onChange={(v) => setAssign(v === "AHL")}
                  />
                  <p className="fx-muted">
                    {ahlBlock ??
                      "An AHL signing reports directly to the affiliate without waivers."}
                  </p>
                </>
              )}
              <p className="fx-muted">
                {extension
                  ? "Assignment stays unchanged. Two-way pay does not change waiver rules."
                  : `NHL cap hit ${dollars(salary)}. AHL pay ${dollars(minorSalary)}.`}
              </p>
            </>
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
            {twoWay && (
              <small>
                Two-way / {years} yr / {dollars(salary)} NHL / {dollars(minorSalary)} AHL
              </small>
            )}
            {ends && <p>The agent is out of patience. This offer ends negotiations.</p>}
            <div className="fx-interest">
              <i
                style={{ width: Math.min(100, Math.max(4, (1 - gap) * 100)) + "%" }}
                data-ok={ready || undefined}
              />
              <span>
                {destinationBlock && mood === "yes"
                  ? "Interested · offer blocked"
                  : ends && mood === "talks"
                    ? "Wants more"
                    : moods[mood]}
              </span>
            </div>
            {destinationBlock && <p role="status">{destinationBlock}</p>}
            <button className="primary" disabled={!!busy || !!destinationBlock}>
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
          <p>
            {ask.reason}.{extension && " The new deal starts when this one ends."}
            {!!l.talks[p.id]?.failed && " Negotiations failed before, so the price is higher."}
          </p>
          {!entry && (
            <p className="fx-muted">
              {agent.name} is the agent. {styles[agent.style].about} View of you:{" "}
              {viewOf(l, agent).word.toLowerCase()}.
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
                {payText(o) && ", " + payText(o)}
                {o.clause ? `, ${clauseNames[o.clause].toLowerCase()}` : ""}
                {o.promise ? ", with a promise" : ""}.{" "}
                <span className="fx-muted">
                  {offerAnswers[o.answer]}
                  {o.want
                    ? `${o.answer === "insult" ? ", asked for" : " at"} ${money(o.want.salary)} × ${o.want.years}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
