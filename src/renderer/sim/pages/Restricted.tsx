import { useState } from "react";
import {
  addDays,
  ageOf,
  clubName,
  clubOf,
  money,
  overall,
  quality,
  shortDate,
} from "../franchise/core.mts";
import { asks, payroll, restricted, sheetTerm, talksWith, fullBook } from "../franchise/market.mts";
import {
  answerAward,
  answerSheet,
  arbitrationOffer,
  canArbitrate,
  canSheet,
  compensation,
  fileArbitration,
  isRestricted,
  offerSheet,
  roundsText,
  sheetCosts,
  summerDates,
  walkAway,
} from "../franchise/restricted.mts";
import type { League, Player } from "../franchise/types.mts";
import { basicCols, clubCol, dealCols, nameCol, TalkButton } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Rating } from "../ui/parts";
import { Badge } from "../ui/PlayerCard";
import { Sure } from "../ui/Sure";
import { act, fail, openPlayer, use, useFranchise } from "../ui/store";
import { MoneyInput } from "../ui/MoneyInput";
import { byAge, byPosition, byPrice, byRole, inBudget, unhappy } from "../franchise/filters.mts";
import { FilterTable, nameOfRow } from "../ui/Filters";

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const terms = (salary: number, years: number) =>
  `${money(salary)} for ${years} year${years > 1 ? "s" : ""}`;

/** Your own restricted free agents: talks, arbitration and offer sheets from other clubs. */
export function OwnRestricted({ l }: { l: League }) {
  const own = Object.values(l.players)
    .filter((p) => p.clubId === l.user && isRestricted(l, p))
    .sort((a, b) => quality(b) - quality(a));
  const dates = summerDates(l.season);
  if (!own.length)
    return (
      <div className="fx-fill">
        <p className="fx-muted">
          No restricted free agents now. These players are in the last season of their contract and
          land here on July 1, unless you extend them first.
        </p>
        <Upcoming l={l} own />
        <Summer l={l} />
      </div>
    );
  return (
    <div className="fx-fill">
      <p className="fx-muted">
        {l.date < dates.file && `Players file on ${shortDate(dates.file)}. `}
        {l.date < dates.hearings &&
          `You can go to arbitration until ${shortDate(addDays(dates.hearings, -1))}. Hearings start on ${shortDate(dates.hearings)}. `}
        You lose the rights to anyone unsigned at camp on {shortDate(dates.camp)}. Cap space:{" "}
        {money(payroll(l, l.user).space)}.
      </p>
      <div className="fx-offers">
        {own.map((p) => (
          <OwnCard key={p.id} l={l} p={p} />
        ))}
      </div>
      {own.length < 5 && <Summer l={l} />}
    </div>
  );
}
/** The dates of the summer and what an offer sheet brings */
function Summer({ l }: { l: League }) {
  return (
    <Grid cols="minmax(0,1fr) minmax(0,1fr)">
      <Panel title="How the summer goes">
        <ul className="fx-notes">
          <li>July 1: contracts end. You keep the rights to these players until camp.</li>
          <li>
            Until {shortDate(summerDates(l.season).file)}: they can ask for arbitration, which sets
            a salary by {shortDate(summerDates(l.season).settle)}.
          </li>
          <li>Other clubs can sign them to an offer sheet. You match it or take the picks.</li>
          <li>An extension now avoids all of that. Negotiate opens it.</li>
        </ul>
      </Panel>
      <Panel title="Picks you would get for an offer sheet">
        <table className="fx-table fx-spread">
          <tbody>
            {sheetCosts(l).map(({ to, rounds }, i, all) => (
              <tr key={i}>
                <td>{to ? `Up to ${money(to)}` : `Above ${money(all[i - 1].to!)}`}</td>
                <td data-text>{capital(roundsText(rounds))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </Grid>
  );
}
/** Who becomes a restricted free agent on July 1 as things are: yours, or the other clubs' */
function Upcoming({ l, own }: { l: League; own?: boolean }) {
  const rows = Object.values(l.players)
    .filter(
      (p) =>
        p.clubId &&
        (p.clubId === l.user) === !!own &&
        p.contract?.years === 1 &&
        !p.contract.next &&
        restricted(l, p),
    )
    .map((p) => ({ p, ask: own ? talksWith(l, p).demand : asks(l, p, p.clubId!) }));
  type R = (typeof rows)[number];
  return (
    <FilterTable<R>
      label="Restricted on July 1"
      scope={own ? "Own restricted" : "Restricted on July 1"}
      kit={{
        search: nameOfRow,
        facets: [
          byPosition(),
          ...(own ? [] : [byRole<R>(l)]),
          byPrice("Asking", (r) => r.ask.salary),
        ],
        quick: own ? [unhappy()] : [inBudget(l, (r) => r.ask.salary)],
      }}
      rows={rows}
      id={(r) => r.p.id}
      sort={{ key: "ovr", dir: -1 }}
      empty="Nobody under 27 is in the last season of a contract."
      cols={[
        nameCol(l),
        ...(own ? [] : [clubCol<R>(l)]),
        ...basicCols<R>(l),
        // Everyone here has one year left.
        ...dealCols<R>().filter((c) => c.key !== "years"),
        {
          key: "ask",
          label: "Asking",
          value: (r) => r.ask.salary,
          show: (r) => `${money(r.ask.salary)} × ${r.ask.years}`,
        },
        ...(own
          ? []
          : [
              {
                key: "cost",
                label: "An offer sheet would cost",
                text: true,
                value: (r: R) => capital(roundsText(compensation(l, r.ask.salary))),
              },
            ]),
        {
          key: "go",
          label: "",
          value: () => null,
          show: (r) =>
            own ? (
              <TalkButton l={l} p={r.p} />
            ) : (
              <button onClick={() => openPlayer(r.p.id)}>Profile</button>
            ),
        },
      ]}
    />
  );
}
function OwnCard({ l, p }: { l: League; p: Player }) {
  const h = l.hearings.find((x) => x.playerId === p.id),
    s = l.sheets.find((x) => x.playerId === p.id),
    ask = talksWith(l, p).demand;
  const [offer, setOffer] = useState(h?.club ?? 0);
  const stop = canArbitrate(l, p);
  return (
    <section>
      <h2>
        <Badge l={l} p={p} size="big" />
        <span>
          <button className="fx-name" onClick={() => openPlayer(p.id)}>
            {p.name}
          </button>
          <small>
            {p.position}, {ageOf(l, p)} years old
          </small>
        </span>
        <Rating v={overall(p)} />
      </h2>
      <p className="fx-asking">
        Asks for <b>{money(ask.salary)}</b> over {ask.years} {ask.years > 1 ? "years" : "year"}
      </p>
      {s && (
        <>
          <p className="fx-alert">
            {clubName(clubOf(l, s.to))} offer {terms(s.salary, s.years)}. Answer by{" "}
            {shortDate(addDays(s.until, -1))}.
          </p>
          <p>
            If you let the player go you get: {roundsText(compensation(l, s.salary)).toLowerCase()}.
          </p>
          <div className="fx-actions">
            <button
              className="primary"
              onClick={() => act((x) => answerSheet(x, s.id, true), `${p.name} stays.`)}
            >
              Match
            </button>
            <button onClick={() => act((x) => answerSheet(x, s.id, false), `${p.name} leaves.`)}>
              Take the picks
            </button>
          </div>
        </>
      )}
      {h && !h.award && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act((x) => arbitrationOffer(x, p.id, offer), "Your number is filed.");
          }}
        >
          <p>
            Hearing on {shortDate(h.date)}. The player wants {money(h.player)}. The award falls
            between the two numbers. A very low one counts against you.
          </p>
          <div className="fx-field">
            <span>Your number</span>
            <MoneyInput
              label="Your number"
              min={l.config.minimum}
              max={h.player}
              value={offer}
              onChange={setOffer}
            />
          </div>
          <button disabled={offer === h.club}>File it</button>
        </form>
      )}
      {h?.award && (
        <>
          <p className="fx-alert">
            Awarded {terms(h.award.salary, h.award.years)}.{" "}
            {h.award.salary < walkAway(l)
              ? `Awards under ${money(walkAway(l))} are binding.`
              : `You can walk away until ${shortDate(addDays(h.date, 1))}.`}
          </p>
          <div className="fx-actions">
            <button
              className="primary"
              onClick={() => act((x) => answerAward(x, p.id, true), `${p.name} signs.`)}
            >
              Accept
            </button>
            <Sure
              disabled={h.award.salary < walkAway(l)}
              ask={`Walk away from ${p.name}? They become a free agent.`}
              yes="Walk away"
              run={() => act((x) => answerAward(x, p.id, false))}
            >
              Walk away
            </Sure>
          </div>
        </>
      )}
      {!s && !h?.award && (
        <div className="fx-actions">
          <button onClick={() => openPlayer(p.id)}>Negotiate</button>
          {!h && stop && <span className="fx-muted">No arbitration. {stop}</span>}
          {!h && !stop && (
            <button onClick={() => act((x) => fileArbitration(x, p.id), "Arbitration filed.")}>
              Go to arbitration
            </button>
          )}
        </div>
      )}
    </section>
  );
}
/** Other clubs' restricted free agents, and the offer sheets that are out. */
export function OfferSheets({ l }: { l: League }) {
  const [id, setId] = useState("");
  const list = Object.values(l.players).filter(
    (p) => p.clubId !== l.user && isRestricted(l, p) && !canSheet(l, p, l.user),
  );
  const p = list.find((x) => x.id === id);
  if (l.phase !== "Free agency")
    return (
      <div className="fx-fill">
        <p className="fx-muted">
          Offer sheets are open from July 1 until camp. These are the other clubs' players who could
          be restricted free agents then.
        </p>
        <Upcoming l={l} />
      </div>
    );
  return (
    <div className="fx-fill">
      {l.sheets.length > 0 && (
        <section>
          <h2>Waiting for an answer</h2>
          <ul className="fx-list">
            {l.sheets.map((s) => (
              <li key={s.id}>
                <button className="fx-name" onClick={() => openPlayer(s.playerId)}>
                  {l.players[s.playerId].name}
                </button>
                <span>
                  {clubOf(l, s.to).short} offer {terms(s.salary, s.years)}.{" "}
                  {clubOf(l, s.from).short} can match until {shortDate(addDays(s.until, -1))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p && <SheetForm key={p.id} l={l} p={p} onDone={() => setId("")} />}
      <FilterTable<{ p: Player; ask: ReturnType<typeof asks> }>
        label="Restricted free agents"
        rows={list.map((x) => ({ p: x, ask: asks(l, x, l.user) }))}
        kit={{
          search: nameOfRow,
          facets: [byPosition(), byAge(l), byPrice("Asking", (r) => r.ask.salary), byRole(l)],
          quick: [inBudget(l, (r) => r.ask.salary)],
        }}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        empty={
          fullBook(l, l.user)
            ? "All 50 contract slots are committed. Move a contract to make an offer."
            : "No eligible players remain. Check on July 1 before signings and arbitration."
        }
        cols={[
          nameCol(l),
          clubCol(l),
          ...basicCols<{ p: Player; ask: ReturnType<typeof asks> }>(l),
          {
            key: "ask",
            label: "Asking",
            value: (r) => r.ask.salary,
            show: (r) => money(r.ask.salary),
          },
          {
            key: "cost",
            label: "Cost in picks",
            text: true,
            value: (r) => {
              const text = roundsText(compensation(l, r.ask.salary));
              return text[0].toUpperCase() + text.slice(1);
            },
          },
          {
            key: "go",
            label: "",
            value: () => null,
            show: (r) => <button onClick={() => setId(r.p.id)}>Offer sheet</button>,
          },
        ]}
      />
    </div>
  );
}
function SheetForm({ l, p, onDone }: { l: League; p: Player; onDone: () => void }) {
  const ask = asks(l, p, l.user);
  const [salary, setSalary] = useState(Math.ceil((ask.salary * 1.05) / 25000) * 25000);
  const [years, setYears] = useState(Math.min(ask.years, sheetTerm(l)));
  const busy = useFranchise((s) => s.busy);
  return (
    <form
      className="fx-talks"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const r = offerSheet(l, p.id, { salary: Math.round(salary), years });
          use(r.league);
          useFranchise.setState({ error: "", note: r.text });
          onDone();
        } catch (x) {
          fail(x);
        }
      }}
    >
      <h2>Offer sheet for {p.name}</h2>
      <p>
        {clubName(clubOf(l, p.clubId))} have a week to match. If they do not, it costs you{" "}
        {roundsText(compensation(l, salary)).toLowerCase()}.
      </p>
      <div className="fx-field">
        <span>Salary</span>
        <MoneyInput
          label="Salary"
          min={l.config.minimum}
          max={l.config.cap * 0.2}
          value={salary}
          onChange={setSalary}
        />
      </div>
      <label className="fx-field">
        <span>Years</span>
        <select value={years} onChange={(e) => setYears(+e.target.value)}>
          {Array.from({ length: sheetTerm(l) }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="fx-actions">
        <button className="primary" disabled={!!busy}>
          Send offer sheet
        </button>
        <button type="button" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
