import { ChevronLeft, ChevronRight, CloudRain, Heart, Repeat2, Sun } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import {
  countText,
  feed,
  regulars,
  trending,
  type Meme,
  type Post,
  type Voice,
} from "../franchise/social.mts";
import type { League } from "../franchise/types.mts";
import { Avatar } from "../ui/Avatar";
import { Fit } from "../ui/Fit";
import { Grid, Panel, Top } from "../ui/Layout";
import { tabsOf } from "../ui/pages.mts";
import { Badge } from "../ui/PlayerCard";
import { Crest, Empty, Tabs } from "../ui/parts";
import { openClub, openGame, openPlayer, propose, useTab } from "../ui/store";
import { Linked, openSubject, subjectText } from "./Inbox";

type Kind = (typeof tabsOf.Social)[number];
const fits = (l: League, p: Post, kind: Kind) =>
  kind === "Everything" ||
  (kind === "Your club"
    ? p.clubs.includes(l.user)
    : kind === "Memes"
      ? !!p.meme
      : kind === "Hot takes"
        ? ["Bait", "Analyst"].includes(p.who.kind)
        : p.who.kind === "Insider");

export function Social({ l }: { l: League }) {
  const [kind, setKind] = useTab("Social", tabsOf.Social);
  const posts = useMemo(() => feed(l), [l]);
  const list = useMemo(() => posts.filter((p) => fits(l, p, kind)), [l, posts, kind]);
  const hot = useMemo(() => trending(l, posts), [l, posts]);
  return (
    <main className="work fx-page fx-social">
      <Top
        title="Social"
        tabs={<Tabs label="Social" list={tabsOf.Social} value={kind} onChange={setKind} />}
      />
      <Grid cols="minmax(0,1fr) minmax(15rem,20rem)">
        {list.length ? (
          <Wall key={kind + l.date} l={l} list={list} />
        ) : (
          <Panel label="Posts">
            <Empty>
              {posts.length ? (
                <>
                  Nothing here yet.{" "}
                  <button onClick={() => setKind("Everything")}>See all posts</button>
                </>
              ) : (
                "Quiet so far. The first games and moves get people talking."
              )}
            </Empty>
          </Panel>
        )}
        <div className="fx-grid fx-social-side">
          {hot.length > 0 && (
            <Panel title="Talked about this week">
              <Fit as="ol" className="fx-trends">
                {hot.map((x) => {
                  const c = clubOf(l, x.clubId);
                  return (
                    <li key={x.clubId}>
                      <button onClick={() => openClub(c.id)}>
                        <Crest club={c} size={30} />
                        <span>
                          <strong>{clubName(c)}</strong>
                          <span>
                            {x.posts} post{x.posts > 1 && "s"}, {countText(x.likes)} likes
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </Fit>
            </Panel>
          )}
          <Panel title="Who is talking">
            <Fit as="ul" className="fx-voices">
              {regulars.map((v) => (
                <li key={v.handle}>
                  <Avatar l={l} v={v} size={34} />
                  <span>
                    <strong>{v.name}</strong>
                    <span>{v.about}</span>
                  </span>
                </li>
              ))}
            </Fit>
          </Panel>
        </div>
      </Grid>
    </main>
  );
}
const gap = 0.8,
  narrow = 19;
/**
 * Posts in pages that fill the window, so nothing scrolls. Each post is measured once. A column takes
 * the next post that fits, and looks a few posts ahead before it stays empty.
 */
function Wall({ l, list }: { l: League; list: Post[] }) {
  const box = useRef<HTMLDivElement>(null),
    ruler = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ cols: 0, width: 0, height: 0 });
  const [pages, setPages] = useState<{ posts: Post[]; full: boolean }[][]>([]);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize),
        cols = Math.max(1, Math.floor((el.clientWidth / rem + gap) / (narrow + gap)));
      setSize({
        cols,
        width: (el.clientWidth - (cols - 1) * gap * rem) / cols,
        height: el.clientHeight,
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!ruler.current || !size.cols) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const tall = [...ruler.current.children].map((x) => (x as HTMLElement).offsetHeight);
    const left = list.map((_, i) => i),
      out: typeof pages = [];
    while (left.length) {
      const columns: (typeof pages)[number] = [];
      for (let c = 0; c < size.cols; c++) {
        const column: Post[] = [];
        let free = size.height;
        for (;;) {
          const at = left.slice(0, 14).findIndex((i) => tall[i] <= free);
          // A post taller than the window still gets a column of its own.
          const take = at >= 0 ? at : !column.length && left.length ? 0 : -1;
          if (take < 0) break;
          const [i] = left.splice(take, 1);
          column.push(list[i]);
          free -= tall[i] + gap * rem;
        }
        // A column that is nearly full stretches its posts, so the columns end on one line.
        columns.push({ posts: column, full: free < size.height * 0.36 });
      }
      out.push(columns);
    }
    setPages(out);
    setPage((p) => Math.min(p, out.length - 1));
  }, [size, list]);
  return (
    <section className="fx-wall" aria-label="Posts">
      <div className="fx-wall-posts" ref={box}>
        {(pages[page] ?? []).map((column, i) => (
          <div key={page + "-" + i} data-full={column.full || undefined}>
            {column.posts.map((p) => (
              <Card key={p.id} l={l} p={p} />
            ))}
          </div>
        ))}
        {size.cols > 0 && (
          <div
            className="fx-wall-ruler"
            ref={ruler}
            style={{ width: size.width }}
            aria-hidden="true"
            inert
          >
            {list.map((p) => (
              <Card key={p.id} l={l} p={p} />
            ))}
          </div>
        )}
      </div>
      {pages.length > 1 && (
        <nav aria-label="Pages of posts">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={16} aria-hidden="true" /> Newer
          </button>
          <span className="fx-muted" aria-live="polite">
            {page + 1} of {pages.length}
          </span>
          <button disabled={page >= pages.length - 1} onClick={() => setPage(page + 1)}>
            Older <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}
const Who = ({ v }: { v: Voice }) => (
  <>
    <strong>{v.name}</strong> <small>{v.handle}</small>
  </>
);
function Card({ l, p }: { l: League; p: Post }) {
  const player = p.playerId ? l.players[p.playerId] : undefined;
  return (
    <article
      className="fx-post"
      data-kind={p.who.kind}
      data-mine={p.clubs.includes(l.user) || undefined}
    >
      <header>
        <Avatar l={l} v={p.who} />
        <div>
          <Who v={p.who} />
        </div>
        <time dateTime={p.date}>{p.date === l.date ? "Today" : shortDate(p.date)}</time>
      </header>
      <p>
        <Linked
          l={l}
          text={p.text}
          players={player ? [player] : []}
          clubs={p.clubs.map((id) => clubOf(l, id))}
        />
      </p>
      {p.meme && <Picture l={l} m={p.meme} />}
      {!p.meme && player && player.status !== "pool" && (
        <button className="fx-post-player" onClick={() => openPlayer(player.id)}>
          <Badge l={l} p={player} size="big" />
          <strong>{player.name}</strong>
          <span>
            {player.position}
            {player.clubId && `, ${clubOf(l, player.clubId).short}`}
          </span>
        </button>
      )}
      <footer>
        <span aria-label={`${p.likes} likes`}>
          <Heart size={14} aria-hidden="true" /> {countText(p.likes)}
        </span>
        <span aria-label={`${p.shares} shares`}>
          <Repeat2 size={14} aria-hidden="true" /> {countText(p.shares)}
        </span>
        {p.rumour && <em>Not confirmed</em>}
        {p.rumour && player?.clubId && player.clubId !== l.user ? (
          <button onClick={() => propose(player.id)}>Ask about a trade</button>
        ) : p.gameId ? (
          <button onClick={() => openGame(p.gameId!)}>See the game</button>
        ) : (
          p.about && <button onClick={() => openSubject(p.about!)}>{subjectText(p.about)}</button>
        )}
      </footer>
      {p.replies.length > 0 && (
        <ul>
          {p.replies.map((r, i) => (
            <li key={i}>
              <Avatar l={l} v={r.who} size={24} />
              <span>
                <strong>{r.who.name}</strong> {r.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
/** Drawn from the numbers of the post. Nothing here is a photo or a known picture from the internet. */
function Picture({ l, m }: { l: League; m: Meme }) {
  const club = "clubId" in m ? clubOf(l, m.clubId) : undefined;
  const style = { "--spot": club?.field ?? "#23415c" } as CSSProperties;
  if (m.kind === "missing")
    return (
      <figure className="fx-meme" data-meme="missing" style={style}>
        <b>MISSING</b>
        <Crest club={club!} size={96} />
        <strong>{m.what}</strong>
        <span>{m.seen}</span>
      </figure>
    );
  if (m.kind === "chart") {
    const top = Math.max(...m.rows.map(([, n]) => n));
    return (
      <figure className="fx-meme" data-meme="chart" style={style}>
        <b>{m.head}</b>
        <dl>
          {m.rows.map(([name, n]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd style={{ "--n": n / top } as CSSProperties}>{n}</dd>
            </div>
          ))}
        </dl>
        <span>{m.note}</span>
      </figure>
    );
  }
  if (m.kind === "weather")
    return (
      <figure className="fx-meme" data-meme="weather" style={style}>
        <b>{club!.city}, five-game forecast</b>
        <ol>
          {m.days.map((d, i) => (
            <li key={i} data-won={d.won || undefined}>
              <span>{d.day}</span>
              {d.won ? <Sun size={30} /> : <CloudRain size={30} />}
              <strong>{d.won ? "W" : "L"}</strong>
            </li>
          ))}
        </ol>
        <span>Tomorrow: {m.next}</span>
      </figure>
    );
  if (m.kind === "receipt")
    return (
      <figure className="fx-meme" data-meme="receipt" style={style}>
        <b>{club!.city} team store</b>
        <dl>
          {m.rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>Total</dt>
            <dd>{m.total}</dd>
          </div>
        </dl>
        <span>Thank you. No refunds.</span>
      </figure>
    );
  return (
    <figure className="fx-meme" data-meme="panels" style={style}>
      {m.panels.map(([head, score], i) => (
        <div key={head}>
          <b>{head}</b>
          <Crest club={club!} size={64} />
          <strong>{score}</strong>
          <span>{i ? "😭" : "😎"}</span>
        </div>
      ))}
    </figure>
  );
}
