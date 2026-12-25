import { useMemo, useState } from "react";
import {
  ageOf,
  clubName,
  clubOf,
  group,
  hit,
  money,
  overall,
  seasonLabel,
  shortDate,
} from "../franchise/core.mts";
import { termChoices, termsText } from "../franchise/conditions.mts";
import {
  lockedPicks,
  asks,
  claim,
  counter,
  judge,
  payroll,
  pickLabel,
  trade,
} from "../franchise/market.mts";
import type { Deal, League, Player } from "../franchise/types.mts";
import { basicCols, clubCol, dealCols, nameCol } from "../ui/bits";
import { Crest, Empty, Pick, Rating, Tabs } from "../ui/parts";
import { act, openPlayer, use, useTab } from "../ui/store";
import { Table } from "../ui/Table";
import { OfferSheets } from "./Restricted";

const tabs = ["Trade", "Offers", "Free agents", "Offer sheets", "Waivers", "Log"] as const;
type Row = { p: Player };
export function Transactions({ l }: { l: League }) {
  const [tab, setTab] = useTab("Transactions", tabs);
  const [draft, setDraft] = useState<Deal>(() => fresh(l));
  return (
    <main className="work fx-page">
      <h1>Transactions</h1>
      <Tabs
        label="Transactions"
        list={tabs}
        value={tab}
        onChange={setTab}
        names={l.offers.length ? { Offers: `Offers (${l.offers.length})` } : undefined}
      />
      {tab === "Trade" && <TradeDesk l={l} deal={draft} onChange={setDraft} />}
      {tab === "Offers" && (
        <Offers
          l={l}
          onCounter={(d) => {
            setDraft({
              ...d,
              id: "draft",
              clubs: [d.clubs[1], d.clubs[0]],
              players: [d.players[1], d.players[0]],
              picks: [d.picks[1], d.picks[0]],
              retain: d.retain,
              terms: d.terms,
            });
            setTab("Trade");
          }}
        />
      )}
      {tab === "Free agents" && <FreeAgents l={l} />}
      {tab === "Offer sheets" && <OfferSheets l={l} />}
      {tab === "Waivers" && (
        <Table
          label="Waivers"
          rows={l.waivers.map((w) => ({ p: l.players[w.playerId], w }))}
          id={(r) => r.p.id}
          empty="Nobody is on waivers today."
          cols={[
            nameCol(l),
            clubCol(l),
            ...basicCols<Row & { w: League["waivers"][number] }>(l),
            ...dealCols<Row & { w: League["waivers"][number] }>(),
            {
              key: "claim",
              label: "",
              value: () => null,
              show: (r) =>
                r.w.clubId === l.user ? (
                  <span className="fx-muted">Yours. Settles tomorrow</span>
                ) : (
                  <button onClick={() => act((x) => claim(x, r.p.id))}>
                    {r.w.claims.includes(l.user) ? "Withdraw claim" : "Claim"}
                  </button>
                ),
            },
          ]}
        />
      )}
      {tab === "Trade" && l.conditions.length > 0 && (
        <section>
          <h2>Conditional picks</h2>
          <ul className="fx-list">
            {l.conditions.map((c) => (
              <li key={c.id}>
                <span>
                  {pickLabel(
                    l,
                    l.picks.find((k) => k.id === c.pick)!,
                  )}
                </span>
                <span>
                  {clubOf(l, c.from).short} to {clubOf(l, c.to).short}, {termsText(l, c)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === "Log" && (
        <Table
          label="Transaction log"
          empty="No moves yet."
          rows={l.moves.map((m, i) => ({ ...m, i }))}
          id={(r) => String(r.i)}
          cols={[
            {
              key: "date",
              label: "Date",
              text: true,
              value: (r) => r.date,
              show: (r) => shortDate(r.date),
            },
            { key: "kind", label: "Type", text: true, value: (r) => r.kind },
            {
              key: "clubs",
              label: "Clubs",
              text: true,
              value: (r) => r.clubs.map((c) => clubOf(l, c).short).join(", "),
            },
            { key: "text", label: "Details", text: true, value: (r) => r.text },
          ]}
        />
      )}
    </main>
  );
}
const fresh = (l: League): Deal => ({
  id: "draft",
  date: l.date,
  clubs: [l.user, l.clubs.find((c) => c.id !== l.user)!.id],
  players: [[], []],
  picks: [[], []],
});
function TradeDesk({ l, deal, onChange }: { l: League; deal: Deal; onChange: (d: Deal) => void }) {
  // Pieces that moved since the draft was built drop out of it.
  const clean = useMemo((): Deal => {
    const at = (i: 0 | 1) =>
      deal.players[i].filter(
        (id) =>
          l.players[id]?.clubId === deal.clubs[i] &&
          ["club", "minors", "rights"].includes(l.players[id].status),
      );
    const pk = (i: 0 | 1) =>
      deal.picks[i].filter((id) => l.picks.find((k) => k.id === id)?.owner === deal.clubs[i]);
    const players: Deal["players"] = [at(0), at(1)];
    const retain = Object.fromEntries(
      Object.entries(deal.retain ?? {}).filter(
        ([id, share]) => share && players.flat().includes(id),
      ),
    );
    const picks: Deal["picks"] = [pk(0), pk(1)];
    const terms = Object.fromEntries(
      Object.entries(deal.terms ?? {}).filter(
        ([id, t]) =>
          picks.flat().includes(id) &&
          (t.kind === "playoffs" || t.kind === "lottery" || players.flat().includes(t.subject)),
      ),
    );
    return { ...deal, players, picks, retain, terms };
  }, [deal, l]);
  const verdict = judge(l, clean);
  const some = clean.players.flat().length + clean.picks.flat().length > 0;
  const [tip, setTip] = useState("");
  const toggle = (kind: "players" | "picks", i: 0 | 1, id: string) => {
    const next = structuredClone(clean);
    next[kind][i] = next[kind][i].includes(id)
      ? next[kind][i].filter((x) => x !== id)
      : [...next[kind][i], id];
    setTip("");
    onChange(next);
  };
  return (
    <div className="fx-trade">
      {([0, 1] as const).map((i) => {
        const club = clubOf(l, clean.clubs[i]),
          cap = payroll(l, club.id);
        const list = Object.values(l.players)
          .filter((p) => p.clubId === club.id && ["club", "minors", "rights"].includes(p.status))
          .sort((a, b) => overall(b) - overall(a));
        return (
          <section key={i}>
            <header>
              <Crest club={club} size={40} />
              {i ? (
                <Pick
                  label="Trade with"
                  hide
                  value={club.id}
                  list={l.clubs.filter((c) => c.id !== l.user).map((c) => c.id)}
                  names={Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)]))}
                  onChange={(id) =>
                    onChange({
                      ...clean,
                      clubs: [l.user, id],
                      players: [clean.players[0], []],
                      picks: [clean.picks[0], []],
                    })
                  }
                />
              ) : (
                <h2>{clubName(club)}</h2>
              )}
              <span className="fx-muted">
                {club.plan}. {money(cap.space)} space, {cap.count} players
              </span>
            </header>
            <div
              className="fx-assets"
              tabIndex={0}
              role="group"
              aria-label={`${clubName(club)} players and picks`}
            >
              {list.map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    disabled={p.contract?.noTrade && !p.request}
                    checked={clean.players[i].includes(p.id)}
                    onChange={() => toggle("players", i, p.id)}
                  />
                  <Rating v={overall(p)} />
                  <span>{p.name}</span>
                  <small>
                    {p.position}, {ageOf(l, p)}
                    {p.contract ? `, ${money(hit(p))} × ${p.contract.years}` : ", unsigned"}
                    {p.request
                      ? ", wants a trade"
                      : p.contract?.noTrade
                        ? ", no trade"
                        : p.status === "minors"
                          ? ", affiliate"
                          : ""}
                  </small>
                </label>
              ))}
              {l.picks
                .filter(
                  (k) =>
                    k.owner === club.id &&
                    (!l.draft || k.year > l.season + 1) &&
                    !lockedPicks(l).has(k.id),
                )
                .map((k) => (
                  <label key={k.id}>
                    <input
                      type="checkbox"
                      checked={clean.picks[i].includes(k.id)}
                      onChange={() => toggle("picks", i, k.id)}
                    />
                    <span>{pickLabel(l, k)}</span>
                  </label>
                ))}
            </div>
          </section>
        );
      })}
      <section className="fx-verdict">
        <h2>Proposal</h2>
        <Terms l={l} d={clean} onChange={onChange} />
        {some && (
          <>
            <div className="fx-interest">
              <i
                data-ok={verdict.ok || undefined}
                style={{
                  width:
                    Math.min(100, Math.max(3, (verdict.get / Math.max(0.1, verdict.need)) * 100)) +
                    "%",
                }}
              />
              <span>{verdict.text}</span>
            </div>
            {verdict.problems.slice(1).map((p) => (
              <p key={p} className="fx-muted">
                {p}
              </p>
            ))}
          </>
        )}
        <div className="fx-actions">
          <button
            className="primary"
            disabled={!verdict.ok}
            onClick={() => {
              if (act((x) => trade(x, clean), "Trade completed."))
                onChange({ ...fresh(l), clubs: clean.clubs });
            }}
          >
            Complete trade
          </button>
          <button
            disabled={!some || verdict.ok || verdict.problems.length > 0}
            onClick={() => {
              const c = counter(l, clean);
              if (!c) return setTip("No single change on your side would make this work.");
              const next = structuredClone(clean);
              if (c.kind === "retain") next.retain = { ...next.retain, [c.id]: c.share! };
              else next[c.kind === "player" ? "players" : "picks"][0].push(c.id);
              setTip(
                `They would accept if you ${c.kind === "retain" ? "keep" : "add"} ${c.label}. It is in the proposal now.`,
              );
              onChange(next);
            }}
          >
            Ask what they want
          </button>
          <button disabled={!some} onClick={() => onChange({ ...fresh(l), clubs: clean.clubs })}>
            Clear
          </button>
        </div>
        {tip && <p role="status">{tip}</p>}
      </section>
    </div>
  );
}
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What each side sends. With onChange the extra terms can be edited. */
function Terms({ l, d, onChange }: { l: League; d: Deal; onChange?: (d: Deal) => void }) {
  return (
    <div className="fx-terms">
      {[0, 1].map((i) => (
        <div key={i}>
          <h3>{clubOf(l, d.clubs[i]).short} send</h3>
          {d.players[i].map((id) => (
            <div key={id} className="fx-term">
              <button className="fx-name" onClick={() => openPlayer(id)}>
                {l.players[id].name}, {l.players[id].position}, {overall(l.players[id])}
              </button>
              {onChange && l.players[id].contract ? (
                <select
                  aria-label={`Salary ${clubOf(l, d.clubs[i]).short} keep paying for ${l.players[id].name}`}
                  value={d.retain?.[id] ?? 0}
                  onChange={(e) =>
                    onChange({ ...d, retain: { ...d.retain, [id]: +e.target.value } })
                  }
                >
                  <option value={0}>No salary kept</option>
                  {[0.1, 0.25, 0.5].map((v) => (
                    <option key={v} value={v}>
                      Keep {v * 100}% ({money(hit(l.players[id]) * v)})
                    </option>
                  ))}
                </select>
              ) : (
                !!d.retain?.[id] && (
                  <span className="fx-muted">{d.retain[id] * 100}% of salary kept</span>
                )
              )}
            </div>
          ))}
          {d.picks[i].map((id) => {
            const k = l.picks.find((x) => x.id === id)!,
              t = d.terms?.[id];
            const choices = onChange
              ? termChoices(l, k, d.clubs[i], d.clubs[1 - i], d.players[1 - i])
              : [];
            return (
              <div key={id} className="fx-term">
                <span>{pickLabel(l, k)}</span>
                {choices.length > 0 ? (
                  <select
                    aria-label={`Condition on ${pickLabel(l, k)}`}
                    value={t ? JSON.stringify(t) : ""}
                    onChange={(e) => {
                      const terms = { ...d.terms };
                      if (e.target.value) terms[id] = JSON.parse(e.target.value);
                      else delete terms[id];
                      onChange!({ ...d, terms });
                    }}
                  >
                    <option value="">No condition</option>
                    {[
                      ...choices,
                      ...(t && !choices.some((c) => JSON.stringify(c) === JSON.stringify(t))
                        ? [t]
                        : []),
                    ].map((c) => (
                      <option key={JSON.stringify(c)} value={JSON.stringify(c)}>
                        {sentence(termsText(l, c))}
                      </option>
                    ))}
                  </select>
                ) : (
                  t && <span className="fx-muted">{sentence(termsText(l, t))}</span>
                )}
              </div>
            );
          })}
          {!d.players[i].length && !d.picks[i].length && <span className="fx-muted">Nothing</span>}
        </div>
      ))}
    </div>
  );
}
function Offers({ l, onCounter }: { l: League; onCounter: (d: Deal) => void }) {
  if (!l.offers.length)
    return <Empty>No offers right now. Other clubs call when they want one of your players.</Empty>;
  const drop = (d: Deal) => use({ ...l, offers: l.offers.filter((o) => o.id !== d.id) });
  return (
    <div className="fx-offers">
      {l.offers.map((d) => {
        const v = judge(l, d);
        return (
          <section key={d.id}>
            <h2>
              <Crest club={clubOf(l, d.clubs[0])} size={30} /> {clubName(clubOf(l, d.clubs[0]))}
            </h2>
            <span className="fx-muted">Received {shortDate(d.date)}</span>
            <Terms l={l} d={d} />
            {v.problems[0] && <p className="fx-alert">{v.problems[0]}</p>}
            <div className="fx-actions">
              <button
                className="primary"
                disabled={v.problems.length > 0}
                onClick={() => act((x) => trade(x, d, false), "Trade completed.")}
              >
                Accept
              </button>
              <button onClick={() => onCounter(d)}>Change it</button>
              <button onClick={() => drop(d)}>Decline</button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
function FreeAgents({ l }: { l: League }) {
  const [kind, setKind] = useState<"All" | "C" | "W" | "D" | "G">("All");
  const rows = Object.values(l.players)
    .filter((p) => p.status === "free" && (kind === "All" || group(p.position) === kind))
    .map((p) => ({ p, ask: asks(l, p, l.user) }));
  type R = (typeof rows)[number];
  return (
    <>
      <div className="fx-actions">
        <Pick
          label="Position"
          value={kind}
          list={["All", "C", "W", "D", "G"] as const}
          names={{ All: "All positions", C: "Centres", W: "Wingers", D: "Defenders", G: "Goalies" }}
          onChange={setKind}
        />
        <span className="fx-muted">
          {money(payroll(l, l.user).space)} space, {payroll(l, l.user).count} of {l.config.roster}{" "}
          players, {seasonLabel(l.season)}
        </span>
      </div>
      <Table<R>
        label="Free agents"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[
          nameCol(l),
          ...basicCols<R>(l),
          { key: "pot", label: "Potential", value: (r) => r.p.potential },
          {
            key: "ask",
            label: "Asking",
            value: (r) => r.ask.salary,
            show: (r) => money(r.ask.salary),
          },
          { key: "yrs", label: "Years", value: (r) => r.ask.years },
          {
            key: "go",
            label: "",
            value: () => null,
            show: (r) => <button onClick={() => openPlayer(r.p.id)}>Negotiate</button>,
          },
        ]}
      />
    </>
  );
}
