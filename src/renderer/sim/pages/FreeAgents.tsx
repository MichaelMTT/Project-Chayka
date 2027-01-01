import { plain } from "../franchise/art.mts";
import { Linked } from "./Inbox";
import { nameIndex, peopleIn } from "../franchise/transactions.mts";
import { clubOf, money, overall, roster, shortDate } from "../franchise/core.mts";
import { talksWith, claim, dealText, payroll, needsWaivers } from "../franchise/market.mts";
import type { League, Player } from "../franchise/types.mts";
import { basicCols, clubCol, dealCols, nameCol, potentialCol, TalkButton } from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Crest, Empty, Tabs } from "../ui/parts";
import { PlayerList } from "../ui/PlayerCard";
import { act, useTab } from "../ui/store";
import {
  byAge,
  byPosition,
  byPrice,
  byRole,
  byWant,
  hasOffer,
  inBudget,
  willTalk,
} from "../franchise/filters.mts";
import { FilterTable, nameOfRow } from "../ui/Filters";
import { Table } from "../ui/Table";
import { OfferSheets } from "./Restricted";

import { tabsOf } from "../ui/pages.mts";
import { FreeAgency } from "./FreeAgency";

const tabs = tabsOf["Free agents"];
type Row = { p: Player };
/** Everyone the user can add without a trade */
export function FreeAgents({ l }: { l: League }) {
  const [tab, setTab] = useTab("Free agents", tabs);
  const cap = payroll(l, l.user);
  return (
    <main className="work fx-page">
      <Top
        title="Free Agents & Waivers"
        note={`${money(cap.space)} cap space, ${cap.count} of ${l.config.roster} players`}
        tabs={
          <Tabs
            label="Free agents"
            list={tabs}
            value={tab}
            onChange={setTab}
            names={l.waivers.length ? { Waivers: `Waivers (${l.waivers.length})` } : undefined}
          />
        }
      />
      {tab === "Available" && <FreeAgency l={l} />}
      {tab === "Everyone" && <Everyone l={l} />}
      {tab === "Offer sheets" && <OfferSheets l={l} />}
      {tab === "Waivers" && (
        <Grid
          cols="minmax(0,1fr)"
          rows={l.waivers.length ? "minmax(0,1fr) minmax(0,1.15fr)" : "7rem minmax(0,1fr)"}
        >
          <Panel title="On waivers today">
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
          </Panel>
          <Grid cols="minmax(0,1.6fr) minmax(0,1fr)">
            <Panel title="Your players another club could claim">
              <Exposed l={l} />
            </Panel>
            <Panel title="Latest on the wire">
              <Wire l={l} />
            </Panel>
          </Grid>
        </Grid>
      )}
    </main>
  );
}
function Exposed({ l }: { l: League }) {
  const list = roster(l, l.user)
    .filter((p) => needsWaivers(l, p))
    .sort((a, b) => overall(a) - overall(b));
  return (
    <>
      <p className="fx-muted">
        These players have to clear waivers when you send them down. The lowest rated come first.
      </p>
      {list.length ? (
        <div className="fx-tiles">
          <PlayerList l={l} list={list} about={(p) => `${p.position}, ${dealText(l, p)}`} />
        </div>
      ) : (
        <Empty>Everyone on your roster can go down without waivers.</Empty>
      )}
    </>
  );
}
function Wire({ l }: { l: League }) {
  const index = nameIndex(l);
  const list = l.moves
    .filter((m) => m.kind === "Waivers" || m.kind === "Waiver claim")
    .slice(0, 30);
  if (!list.length) return <Empty>Nobody has been on waivers yet.</Empty>;
  return (
    <ul className="fx-list">
      {list.map((m, i) => (
        <li key={i}>
          <time className="fx-muted" dateTime={m.date}>
            {shortDate(m.date)}
          </time>
          <Crest club={clubOf(l, m.clubs.at(-1)!)} size={30} />
          <span>
            <Linked
              l={l}
              players={peopleIn(index, m.text)}
              clubs={m.clubs.map((id) => clubOf(l, id))}
              text={m.text}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
function Everyone({ l }: { l: League }) {
  const rows = Object.values(l.players)
    .filter((p) => p.status === "free")
    .map((p) => ({ p, ask: talksWith(l, p).demand }));
  type R = (typeof rows)[number];
  return (
    <FilterTable<R>
      label="Free agents"
      keepPlayerOrder
      kit={{
        search: nameOfRow,
        facets: [
          byPosition(),
          {
            key: "origin",
            label: "Player source",
            any: "All sources",
            choices: [
              {
                id: "real",
                name: l.openingMarket ? "Imported players" : "Real players",
                fits: (r) => !!r.p.real,
              },
              ...(l.openingMarket
                ? [
                    {
                      id: "snapshot",
                      name: "Unassigned at import",
                      fits: ({ p }: R) =>
                        !!p.real && l.openingMarket!.assumed.includes(plain(p.name) + p.birth),
                    },
                    {
                      id: "verified",
                      name: "Verified at import",
                      fits: ({ p }: R) =>
                        !!p.real && l.openingMarket!.verified.includes(plain(p.name) + p.birth),
                    },
                  ]
                : []),
              { id: "generated", name: "Generated players", fits: (r) => !r.p.real },
            ],
          },
          byAge(l),
          byPrice("Asking", (r) => r.ask.salary),
          byRole(l),
          byWant(l),
        ],
        quick: [inBudget(l, (r) => r.ask.salary), hasOffer(l), willTalk(l)],
      }}
      empty="Every free agent has signed."
      rows={rows}
      id={(r) => r.p.id}
      sort={{ key: "ovr", dir: -1 }}
      cols={[
        nameCol(l),
        ...basicCols<R>(l),
        potentialCol(l),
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
          show: (r) => <TalkButton l={l} p={r.p} />,
        },
      ]}
    />
  );
}
