import { sheetTerm } from "../franchise/market.mts";
import { useState } from "react";
import { clubName, clubOf, money, shortDate } from "../franchise/core.mts";
import { asks, payroll } from "../franchise/market.mts";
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
  summerDates,
  walkAway,
} from "../franchise/restricted.mts";
import type { League, Player } from "../franchise/types.mts";
import { basicCols, clubCol, nameCol } from "../ui/bits";
import { Sure } from "../ui/Sure";
import { Empty } from "../ui/parts";
import { act, fail, openPlayer, use, useFranchise } from "../ui/store";
import { MoneyInput } from "../ui/MoneyInput";
import { Table } from "../ui/Table";

const terms = (salary: number, years: number) =>
  `${money(salary)} for ${years} year${years > 1 ? "s" : ""}`;

/** Your own restricted free agents: talks, arbitration and offer sheets from other clubs. */
export function OwnRestricted({ l }: { l: League }) {
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && isRestricted(l, p));
  const dates = summerDates(l.season);
  if (!own.length)
    return (
      <Empty>
        No restricted free agents. Players under 27 land here when their contract ends on July 1.
      </Empty>
    );
  return (
    <>
      <p className="fx-muted">
        Players file on {shortDate(dates.file)}. Hearings start on {shortDate(dates.hearings)}. You
        lose the rights to anyone unsigned at camp on {shortDate(dates.camp)}. Cap space:{" "}
        {money(payroll(l, l.user).space)}.
      </p>
      <div className="fx-offers">
        {own.map((p) => (
          <OwnCard key={p.id} l={l} p={p} />
        ))}
      </div>
    </>
  );
}
function OwnCard({ l, p }: { l: League; p: Player }) {
  const h = l.hearings.find((x) => x.playerId === p.id),
    s = l.sheets.find((x) => x.playerId === p.id),
    ask = asks(l, p, l.user);
  const [offer, setOffer] = useState(h?.club ?? 0);
  const stop = canArbitrate(l, p);
  return (
    <section>
      <h2>
        <button className="fx-name" onClick={() => openPlayer(p.id)}>
          {p.name}
        </button>
      </h2>
      <span className="fx-muted">
        {p.position}. Asking {terms(ask.salary, ask.years)}
      </span>
      {s && (
        <>
          <p className="fx-alert">
            {clubName(clubOf(l, s.to))} offer {terms(s.salary, s.years)}. Answer by{" "}
            {shortDate(s.until)}.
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
          <p className="fx-alert">Awarded {terms(h.award.salary, h.award.years)}.</p>
          <div className="fx-actions">
            <button
              className="primary"
              onClick={() => act((x) => answerAward(x, p.id, true), `${p.name} signs.`)}
            >
              Accept
            </button>
            <Sure
              disabled={h.award.salary < walkAway(l)}
              title={
                h.award.salary < walkAway(l)
                  ? `Awards under ${money(walkAway(l))} are binding.`
                  : undefined
              }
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
          {!h && (
            <button
              disabled={!!stop}
              title={stop ?? undefined}
              onClick={() => act((x) => fileArbitration(x, p.id), "Arbitration filed.")}
            >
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
  return (
    <>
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
                  {clubOf(l, s.from).short} can match until {shortDate(s.until)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p && <SheetForm key={p.id} l={l} p={p} onDone={() => setId("")} />}
      <Table
        label="Restricted free agents"
        rows={list.map((x) => ({ p: x, ask: asks(l, x, l.user) }))}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        empty={
          l.phase === "Free agency"
            ? "No restricted free agents are open to an offer."
            : "Offer sheets are open from July 1 until camp."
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
    </>
  );
}
function SheetForm({ l, p, onDone }: { l: League; p: Player; onDone: () => void }) {
  const ask = asks(l, p, l.user);
  const [salary, setSalary] = useState(Math.ceil((ask.salary * 1.05) / 25000) * 25000);
  const [years, setYears] = useState(ask.years);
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
      <label>
        Years
        <input
          type="number"
          min={1}
          max={sheetTerm(l)}
          value={years}
          onChange={(e) => setYears(+e.target.value)}
        />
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
