import { pageLabel, tabLabel } from "../ui/labels.mts";
import type { Topic } from "../ui/pages.mts";
import { ArrowLeftRight, Binoculars, FileText, HeartPulse, Shield, Trophy } from "lucide-react";
import { useMemo } from "react";
import { addDays, clubName, longDate, shortDate } from "../franchise/core.mts";
import { blocker } from "../franchise/season.mts";
import { questionOf } from "../franchise/agenda.mts";
import { ahead, briefing, type BriefingItem } from "../franchise/briefing.mts";
import { counsel, type Opinion } from "../franchise/counsel.mts";
import { digest, type ClubNews } from "../franchise/digest.mts";
import {
  aroundLeague,
  named,
  namedClubs,
  subjectOf,
  type Subject,
} from "../franchise/subjects.mts";
import type { Club, League, News, Player } from "../franchise/types.mts";
import { Badge, ClubSpotlight, PlayerList, Spotlight } from "../ui/PlayerCard";
import { Panel, Top } from "../ui/Layout";
import { ClubTag, Empty, Tabs } from "../ui/parts";
import { feed } from "../franchise/social.mts";
import { Avatar } from "../ui/Avatar";
import { Fit } from "../ui/Fit";
import { AbsencePlan } from "../ui/Absence";
import { Answer } from "./Answer";
import {
  act,
  keep,
  openClub,
  openPage,
  openPlayer,
  propose,
  useFranchise,
  useTab,
  type Page,
} from "../ui/store";

const kinds = [
  "All",
  "Decisions",
  "Unread",
  "Club",
  "League",
  "Trade",
  "Injury",
  "Contract",
  "Scouting",
] as const;
const fits = (n: News, kind: (typeof kinds)[number]) =>
  kind === "All" ||
  (kind === "Unread" ? !n.read : aroundLeague(n) ? kind === "League" : n.kind === kind);
const read = (l: League, test: (n: News) => boolean): League => ({
  ...l,
  news: l.news.map((n) => (test(n) ? { ...n, read: true } : n)),
});
export const openSubject = (s: Subject) =>
  s.kind === "player" ? openPlayer(s.id) : openPage(s.page as Page, s.tab);
export const subjectText = (s: Subject) =>
  s.kind === "player"
    ? s.label
    : s.tab
      ? `${pageLabel(s.page)}, ${tabLabel(s.page, s.tab)}`
      : pageLabel(s.page);

/** The open message is kept in the store, so Back finds it after another page was open. */
const open = "Inbox message";
export function Inbox({ l }: { l: League }) {
  const [kind, setKind] = useTab("Inbox", kinds);
  const id = useFranchise((s) => s.tab[open]);
  const unread = l.news.filter((n) => !n.read).length;
  const week = useMemo(() => briefing(l), [l]);
  const decisions = useMemo(() => [...week.items, ...week.overflow], [week]);
  // The newest message is open until another is chosen, and stays unread until then.
  const picked = l.news.find((n) => String(n.id) === id);
  const now = picked;
  // A message that was just read stays in the list of unread ones until another is chosen.
  const list = l.news.filter((n) => fits(n, kind) || (n === now && kind === "Unread"));
  const shown = now && list.includes(now) ? now : list[0];
  // A tab without a message would only show an empty page.
  const shownKinds = kinds.filter(
    (k) => k === "All" || k === kind || k === "Decisions" || l.news.some((n) => fits(n, k)),
  );
  return (
    <main className="work fx-page">
      <Top
        title="Inbox"
        note={unread ? `${unread} unread` : "Everything is read."}
        tabs={
          <Tabs
            label="Inbox"
            list={shownKinds}
            value={kind}
            onChange={setKind}
            names={unread ? { Unread: `Unread (${unread})` } : undefined}
          />
        }
      >
        {unread > 0 && (
          <button onClick={() => act((x) => read(x, () => true))}>Mark all as read</button>
        )}
      </Top>
      {kind === "Decisions" ? (
        <Panel title="This week" className="fx-fill">
          <BriefingList l={l} items={decisions} next={week.next} />
          <Coming l={l} />
        </Panel>
      ) : list.length ? (
        <div className="fx-grid fx-inbox">
          <ul className="fx-mail" aria-label="Messages" tabIndex={-1}>
            {list.map((n) => (
              <li key={n.id}>
                <button
                  aria-current={n === shown || undefined}
                  data-new={!n.read || undefined}
                  onClick={() => openMessage(n)}
                >
                  <Sender l={l} n={n} />
                  <strong>
                    {!n.read && <span className="sr-only">Unread: </span>}
                    {n.title}
                  </strong>
                  <time dateTime={n.date}>{shortDate(n.date)}</time>
                  <span>{n.body}</span>
                </button>
              </li>
            ))}
          </ul>
          <Message key={shown.id} l={l} n={shown} />
        </div>
      ) : (
        <Empty>
          {l.news.length ? "No messages here." : "Nothing yet. News about your team arrives here."}
        </Empty>
      )}
    </main>
  );
}
/** The face of the player a message is about, or a sign for its kind */
function Sender({ l, n }: { l: League; n: News }) {
  const p = n.playerId ? l.players[n.playerId] : undefined;
  const Icon = signs[n.kind];
  return p ? (
    <Badge l={l} p={p} />
  ) : (
    <span className="fx-badge">
      <Icon size={20} aria-hidden="true" />
    </span>
  );
}
const signs = {
  Club: Shield,
  League: Trophy,
  Trade: ArrowLeftRight,
  Injury: HeartPulse,
  Contract: FileText,
  Scouting: Binoculars,
};
/** The card answers what the message is about */
const topics: Partial<Record<News["kind"], Topic>> = {
  Contract: "contract",
  Trade: "trade",
  Injury: "health",
};
const openMessage = (n: News) => {
  keep(open, String(n.id));
  if (!n.read) act((x) => read(x, (m) => m.id === n.id));
};
function Message({ l, n }: { l: League; n: News }) {
  const about = subjectOf(l, n);
  const asks = questionOf(l, n);
  const players = named(l, n),
    clubs = namedClubs(l, n);
  const main = (n.playerId && l.players[n.playerId]) || players[0];
  const others = players.filter((p) => p !== main);
  const before = main
    ? l.news.filter((x) => x !== n && x.playerId === main.id && x.id < n.id).slice(0, 8)
    : l.news.filter((x) => x.title === n.title && x.body !== n.body && x.id < n.id).slice(0, 8);
  // Most messages name the user's club, so another one says more.
  const club = main ? undefined : (clubs.find((c) => c.id !== l.user) ?? clubs[0]);
  return (
    <article className="fx-letter" aria-label="Message">
      <div>
        <p className="fx-muted">
          {n.kind}, {longDate(n.date)}
        </p>
        <h2>
          <button
            className="fx-name"
            title={`Open ${subjectText(about)}`}
            onClick={() => openSubject(about)}
          >
            {n.title}
          </button>
        </h2>
        <p>
          <Linked l={l} text={n.body} players={players} clubs={clubs} />
        </p>
        {n.kind === "Injury" && main?.status === "minors" && main.clubId === l.user && (
          <div className="fx-actions">
            <button onClick={() => openPage("Roster", "Injuries", "AHL")}>AHL injury report</button>
            <button onClick={() => openPage("Coaching", "Lines", "AHL")}>AHL lines</button>
          </div>
        )}
        {asks && <Answer key={asks.id} l={l} q={asks} />}
        {n.kind === "Injury" && main && <AbsencePlan l={l} p={main} />}
        {(about.kind !== "player" || about.id !== main?.id) && (
          <div className="fx-actions">
            <button className="primary" onClick={() => openSubject(about)}>
              Open {subjectText(about)}
            </button>
          </div>
        )}
        {main && clubs.length > 0 && (
          <div className="fx-actions">
            {clubs
              .filter((c) => c.id !== main.clubId)
              .map((c) => (
                <button key={c.id} onClick={() => openClub(c.id)}>
                  <ClubTag club={c} full />
                </button>
              ))}
          </div>
        )}
        {others.length > 0 && (
          <>
            <h3>Also in this message</h3>
            <PlayerList l={l} list={others} />
          </>
        )}
        {before.length > 0 && (
          <>
            <h3>{main ? `Earlier about ${main.name}` : "Earlier"}</h3>
            <ul className="fx-list">
              {before.map((x) => (
                <li key={x.id}>
                  <time className="fx-muted" dateTime={x.date}>
                    {shortDate(x.date)}
                  </time>
                  <button className="fx-name" onClick={() => openMessage(x)}>
                    {main ? x.title : x.body.length > 90 ? x.body.slice(0, 88) + "…" : x.body}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {main ? (
        <Spotlight l={l} p={main} topic={topics[n.kind]}>
          {main.clubId && ["club", "minors", "rights"].includes(main.status) && (
            <button onClick={() => propose(main.id)}>
              {main.clubId === l.user ? "Offer in a trade" : "Propose a trade"}
            </button>
          )}
        </Spotlight>
      ) : (
        club && <ClubSpotlight l={l} id={club.id} />
      )}
    </article>
  );
}
/** The text of a message, where every player and club it names can be opened */
export function Linked(o: {
  l: League;
  text: string;
  players: Player[];
  clubs: Club[];
  nicknames?: boolean;
}) {
  const open = new Map<string, () => void>([
    ...o.clubs.flatMap((c): [string, () => void][] => [
      [clubName(c), () => openClub(c.id)],
      [c.short, () => openClub(c.id)],
    ]),
    ...o.players.map((p): [string, () => void] => [p.name, () => openPlayer(p.id)]),
  ]);
  if (o.nicknames)
    for (const c of o.clubs) {
      const name = c.nickname || c.city;
      if (
        name &&
        !open.has(name) &&
        o.clubs.filter((x) => (x.nickname || x.city) === name).length === 1
      )
        open.set(name, () => openClub(c.id));
    }
  if (!open.size) return o.text;
  // The longest first, so a full name is not cut into its parts.
  const names = [...open.keys()]
    .sort((a, b) => b.length - a.length)
    .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = o.text.split(new RegExp(`(?<![\\p{L}])(${names.join("|")})(?![\\p{L}])`, "u"));
  return parts.map((part, i) =>
    i % 2 ? (
      <button key={i} className="fx-name" onClick={open.get(part)}>
        {part}
      </button>
    ) : (
      part
    ),
  );
}
/** The top of the home page: this week's decisions, then the newest messages */
export function HomeInbox({ l, stopped }: { l: League; stopped: boolean }) {
  const unread = l.news.filter((n) => !n.read).length,
    week = useMemo(() => briefing(l), [l]),
    clubNews = useMemo(() => digest(l), [l]),
    posts = useMemo(() => feed(l).slice(0, 6), [l]);
  // Calendar can open the trade desk. Other decisions need the controls or links in Inbox.
  const calendar = week.overflow.every((item) => item.id === "deadline");
  return (
    <Panel
      className="fx-homebox"
      title={<>Inbox {unread > 0 && <span className="fx-count">{unread}</span>}</>}
      more={
        week.items.length > 1 ? (
          <button onClick={() => openPage("Inbox", "Decisions")}>
            All {week.items.length + week.more} decisions
          </button>
        ) : (
          <button onClick={() => openPage("Inbox", "All")}>All messages</button>
        )
      }
    >
      <section aria-labelledby="home-briefing">
        <h3 id="home-briefing">
          This week{" "}
          {week.items.length > 1 && (
            <span className="fx-count">{week.items.length + week.more}</span>
          )}
        </h3>
        <BriefingList l={l} items={week.items} next={week.next} stopped={stopped} compact />
        {week.items.length < 2 && <Coming l={l} short={2 - week.items.length} />}
        {week.more > 0 && (
          <button
            className="fx-name"
            onClick={() => (calendar ? openPage("Calendar") : openPage("Inbox", "Decisions"))}
          >
            {week.more} more in {calendar ? "Calendar" : "Inbox"}
          </button>
        )}
      </section>
      <div>
        <Latest
          l={l}
          title="Your team"
          list={clubNews}
          none="Nothing yet. News about your club arrives here."
        />
        {posts.length > 0 && (
          <div className="fx-homesocial">
            <h3>On Social</h3>
            <Fit as="ul">
              {posts.map((p) => (
                <li key={p.id}>
                  <button onClick={() => openPage("Social")}>
                    <Avatar l={l} v={p.who} size={26} />
                    <span>
                      <strong>{p.who.name}</strong>
                      <span>{p.text}</span>
                    </span>
                  </button>
                </li>
              ))}
            </Fit>
          </div>
        )}
      </div>
    </Panel>
  );
}
/** What has to be done after this week, so a quiet week still shows what is on the way */
function Coming({ l, short }: { l: League; short?: number }) {
  const list = useMemo(() => ahead(l), [l]);
  if (!list.length) return null;
  const Box = short ? Fit : "ul";
  return (
    <div className="fx-coming" data-short={short ? true : undefined}>
      <h3>Coming up</h3>
      <Box {...(short ? { as: "ul" } : {})}>
        {list.slice(0, short).map((item) => (
          <li key={item.id}>
            <time dateTime={item.until}>{shortDate(item.until)}</time>
            <div>
              <strong>{item.name}</strong>
              <span>{item.reason}</span>
            </div>
            <button onClick={() => openSubject(item.about)}>{item.button}</button>
          </li>
        ))}
      </Box>
    </div>
  );
}
function BriefingList({
  l,
  items,
  next,
  compact = false,
  stopped,
}: {
  l: League;
  stopped?: boolean;
  items: BriefingItem[];
  next: ReturnType<typeof briefing>["next"];
  compact?: boolean;
}) {
  const opinions = useMemo(() => items.map((item) => counsel(l, item)), [l, items]);
  if (!items.length)
    return (
      <p className="fx-muted">
        {(stopped ?? !!blocker(l))
          ? "No dated decisions this week."
          : "Nothing to decide this week."}
        {next && ` Next: ${next.short}, ${shortDate(next.date)}.`}
      </p>
    );
  const tomorrow = addDays(l.date, 1);
  // On Home a decision that does not fit is behind the button of the box.
  const Box = compact ? Fit : "div";
  return (
    <Box className="fx-answers">
      {items.map((item, i) => {
        const when = item.until === l.date ? "today" : item.until === tomorrow ? "tomorrow" : "";
        const note = (
          <>
            <p className="fx-muted">
              Last day <time dateTime={item.until}>{shortDate(item.until)}</time>
              {when && ` (${when})`}. {item.reason}
            </p>
            <Opinions list={opinions[i]} compact={compact} />
          </>
        );
        if (compact && "question" in item) {
          const q = item.question,
            name = l.players[q.players[0]]?.name;
          return (
            <article className="fx-answer" key={item.id}>
              <h3>
                {q.kind === "offer"
                  ? `${clubName(l.clubs.find((c) => c.id === q.deal.clubs[0])!)} offer a trade`
                  : `${q.kind === "sheet" ? "Offer sheet for" : "Award for"} ${name}`}
              </h3>
              {note}
              <div className="fx-actions">
                <button onClick={() => openPage("Inbox", "Decisions")}>Answer</button>
              </div>
            </article>
          );
        }
        return "question" in item ? (
          <div className="fx-briefing-answer" key={item.id}>
            {note}
            <Answer l={l} q={item.question} />
          </div>
        ) : (
          <article className="fx-answer" key={item.id}>
            <h3>{item.name}</h3>
            {note}
            <div className="fx-actions">
              <button onClick={() => openSubject(item.about)}>{item.button}</button>
            </div>
          </article>
        );
      })}
    </Box>
  );
}
function Opinions({ list, compact }: { list: Opinion[]; compact: boolean }) {
  const first = list[0];
  const other =
    first?.yes === undefined
      ? undefined
      : list.find((a) => a.yes !== undefined && a.yes !== first.yes);
  return (compact ? list.slice(0, 1) : list).map((a) => (
    <p className="fx-muted fx-counsel" key={a.role}>
      {a.staff ? (
        <>
          <strong>
            {a.role}
            {a.yes === undefined ? "" : a.yes ? " · Yes" : " · No"}.
          </strong>{" "}
          {a.text}
          {compact && other && ` The ${other.role.toLowerCase()} disagrees.`}
        </>
      ) : (
        `You have no ${a.role.toLowerCase()} to ask.${a.text ? ` ${a.text}` : ""}`
      )}
    </p>
  ));
}
function Latest(o: { l: League; title: string; list: ClubNews[]; none: string }) {
  return (
    <div>
      <h3>{o.title}</h3>
      {o.list.length ? (
        <Fit as="ul" className="fx-news">
          {o.list.slice(0, 12).map((n) => (
            <li key={n.id} data-new={!n.read || undefined}>
              <Sender l={o.l} n={n} />
              <div>
                <strong>
                  <button
                    onClick={() => {
                      if (!n.read) {
                        const ids = new Set(n.messageIds ?? [n.id]);
                        act((x) => read(x, (m) => ids.has(m.id)));
                      }
                      openSubject(subjectOf(o.l, n));
                    }}
                  >
                    {n.title}
                  </button>
                </strong>
                <span title={n.body}>{n.body}</span>
              </div>
              <time dateTime={n.date}>{shortDate(n.date)}</time>
            </li>
          ))}
        </Fit>
      ) : (
        <Empty>{o.none}</Empty>
      )}
    </div>
  );
}
