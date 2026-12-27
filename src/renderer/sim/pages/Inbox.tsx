import { longDate, shortDate } from "../franchise/core.mts";
import { questionOf, questions } from "../franchise/agenda.mts";
import { aroundLeague, named, subjectOf, type Subject } from "../franchise/subjects.mts";
import type { League, News } from "../franchise/types.mts";
import { Empty, Tabs } from "../ui/parts";
import { Answer } from "./Answer";
import { act, keep, openPage, openPlayer, useFranchise, useTab, type Page } from "../ui/store";

const kinds = [
  "All",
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
  s.kind === "player" ? s.label : s.tab ? `${s.page}, ${s.tab.toLowerCase()}` : s.page;

/** The open message is kept in the store, so Back finds it after another page was open. */
const open = "Inbox message";
export function Inbox({ l }: { l: League }) {
  const [kind, setKind] = useTab("Inbox", kinds);
  const id = useFranchise((s) => s.tab[open]);
  const unread = l.news.filter((n) => !n.read).length;
  const now = l.news.find((n) => String(n.id) === id);
  // A message that was just read stays in the list of unread ones until another is chosen.
  const list = l.news.filter((n) => fits(n, kind) || (n === now && kind === "Unread"));
  const shown = now && list.includes(now) ? now : undefined;
  const choose = (n: News) => {
    keep(open, String(n.id));
    if (!n.read) act((x) => read(x, (m) => m.id === n.id));
  };
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Inbox</h1>
        <span className="fx-muted">{unread ? `${unread} unread` : "Everything is read."}</span>
        {unread > 0 && (
          <button onClick={() => act((x) => read(x, () => true))}>Mark all as read</button>
        )}
      </div>
      <Tabs
        label="Messages"
        list={kinds}
        value={kind}
        onChange={setKind}
        names={unread ? { Unread: `Unread (${unread})` } : undefined}
      />
      {list.length ? (
        <div className="fx-inbox">
          <ul className="fx-mail" aria-label="Messages">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  aria-current={n === shown || undefined}
                  data-new={!n.read || undefined}
                  onClick={() => choose(n)}
                >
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
          {shown ? <Message key={shown.id} l={l} n={shown} /> : <Empty>Choose a message.</Empty>}
        </div>
      ) : (
        <Empty>
          {l.news.length ? "No messages here." : "Nothing yet. News about your club arrives here."}
        </Empty>
      )}
    </main>
  );
}
function Message({ l, n }: { l: League; n: News }) {
  const about = subjectOf(l, n);
  const asks = questionOf(l, n);
  const others = named(l, n).filter((p) => about.kind !== "player" || p.id !== about.id);
  return (
    <article className="fx-letter" aria-label="Message">
      <p className="fx-muted">
        {n.kind}, {longDate(n.date)}
      </p>
      <h2>{n.title}</h2>
      <p>{n.body}</p>
      {asks && <Answer key={asks.id} l={l} q={asks} />}
      <div className="fx-actions">
        <button className="primary" onClick={() => openSubject(about)}>
          Open {subjectText(about)}
        </button>
      </div>
      {others.length > 0 && (
        <>
          <h3>Players named</h3>
          <div className="fx-actions">
            {others.map((p) => (
              <button key={p.id} onClick={() => openPlayer(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </article>
  );
}
/** The top of the home page: what waits for an answer, then the newest messages */
export function HomeInbox({ l }: { l: League }) {
  const unread = l.news.filter((n) => !n.read).length,
    waiting = questions(l);
  return (
    <section className="fx-homebox" aria-label="Inbox">
      <h2>
        Inbox {unread > 0 && <span className="fx-count">{unread}</span>}
        <button onClick={() => openPage("Inbox")}>All messages</button>
      </h2>
      {waiting.length > 0 && (
        <div className="fx-answers">
          {waiting.map((q) => (
            <Answer key={q.id} l={l} q={q} />
          ))}
        </div>
      )}
      <div className="fx-columns">
        <Latest
          l={l}
          title="Your club"
          list={l.news.filter((n) => !aroundLeague(n))}
          none="Nothing yet. News about your club arrives here."
        />
        <Latest
          l={l}
          title="Around the league"
          list={l.news.filter(aroundLeague)}
          none="No league news yet."
        />
      </div>
    </section>
  );
}
function Latest(o: { l: League; title: string; list: News[]; none: string }) {
  return (
    <div>
      <h3>{o.title}</h3>
      {o.list.length ? (
        <ul className="fx-news">
          {o.list.slice(0, 4).map((n) => (
            <li key={n.id} data-new={!n.read || undefined}>
              <time dateTime={n.date}>{shortDate(n.date)}</time>
              <div>
                <strong>
                  <button
                    onClick={() => {
                      if (!n.read) act((x) => read(x, (m) => m.id === n.id));
                      openSubject(subjectOf(o.l, n));
                    }}
                  >
                    {n.title}
                  </button>
                </strong>
                <span title={n.body}>{n.body}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{o.none}</Empty>
      )}
    </div>
  );
}
