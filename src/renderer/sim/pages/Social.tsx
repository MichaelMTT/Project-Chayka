import {
  clubReference,
  locateMentions,
  socialMentions,
  type SocialMention,
} from "../franchise/socialMentions.mts";
import { ChevronLeft, ChevronRight, CloudRain, Heart, Repeat2, Sun } from "lucide-react";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import {
  countText,
  feed,
  regulars,
  originalVoices,
  trending,
  type Graphic,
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
import { openSubject, subjectText } from "./Inbox";

import "./social.css";
type Kind = (typeof tabsOf.Social)[number];
const fits = (l: League, p: Post, kind: Kind) =>
  kind === "Everything" ||
  (kind === "Your club"
    ? p.clubs.includes(l.user)
    : kind === "Memes"
      ? !!p.meme || p.who.kind === "Memes" || p.graphic?.kind === "wall"
      : kind === "Hot takes"
        ? p.id.startsWith("bait-")
        : p.who.kind === "Insider");

const Mentions = createContext<ReturnType<typeof socialMentions>>(() => []);
function MentionText({
  text,
  clubs,
  mentions,
  postId,
}: {
  text: string;
  clubs: string[];
  mentions?: SocialMention[];
  postId?: string;
}) {
  const parts = useContext(Mentions)(text, clubs, mentions, postId);
  return parts.map(({ text, target }, i) =>
    target ? (
      <button
        key={i}
        className="fx-name"
        data-entity={target.kind}
        data-entity-id={target.id}
        onClick={() => (target.kind === "player" ? openPlayer(target.id) : openClub(target.id))}
      >
        {text}
      </button>
    ) : (
      text
    ),
  );
}
export function Social({ l }: { l: League }) {
  const mentions = useMemo(() => socialMentions(l), [l]);
  return (
    <Mentions.Provider value={mentions}>
      <SocialPage l={l} />
    </Mentions.Provider>
  );
}
function SocialPage({ l }: { l: League }) {
  const [kind, setKind] = useTab("Social", tabsOf.Social);
  const posts = useMemo(() => feed(l), [l]);
  const [focus, setFocus] = useState<Voice>();
  const list = useMemo(() => posts.filter((p) => fits(l, p, kind)), [l, posts, kind]);
  const active = [...new Set(list.flatMap((p) => [p.who, ...p.replies.map((r) => r.who)]))].filter(
    (v) => regulars.includes(v),
  );
  const selected = focus;
  const filtered = useMemo(
    () =>
      selected
        ? list.filter(
            (p) =>
              p.who.handle === selected.handle ||
              p.replies.some((r) => r.who.handle === selected.handle),
          )
        : list,
    [list, selected],
  );
  const hot = useMemo(() => trending(l, posts), [l, posts]);
  return (
    <main className="work fx-page fx-social">
      <Top
        title="Social"
        tabs={
          <Tabs
            label="Social"
            list={tabsOf.Social}
            value={kind}
            onChange={(tab) => {
              setFocus(undefined);
              setKind(tab);
            }}
          />
        }
      />
      <Grid cols="minmax(0,1fr) minmax(15rem,20rem)">
        {list.length ? (
          <Wall
            key={kind + l.date + selected?.handle}
            l={l}
            list={filtered}
            selected={selected}
            author={setFocus}
            clear={() => setFocus(undefined)}
          />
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
            <ul className="fx-voices social-voices">
              {(active.length ? active : regulars).map((v) => (
                <li key={v.handle}>
                  <button
                    disabled={!active.length}
                    aria-pressed={selected === v}
                    onClick={() => setFocus(selected === v ? undefined : v)}
                  >
                    <Identity l={l} v={v} size={34} />
                    <span>
                      <strong>{v.name}</strong>
                      <span>{v.about}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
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
function Wall({
  l,
  list,
  selected,
  author,
  clear,
}: {
  l: League;
  list: Post[];
  selected?: Voice;
  author: (voice: Voice) => void;
  clear: () => void;
}) {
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
          const at = !column.length ? 0 : left.slice(0, 14).findIndex((i) => tall[i] <= free);
          // A post taller than the window still gets a column of its own.
          const take = left.length ? at : -1;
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
      {selected && (
        <button className="social-clear" onClick={clear}>
          {" "}
          {selected.name} · {list.length} {list.length === 1 ? "thread" : "threads"} · Clear filter
          ×
        </button>
      )}
      <div className="fx-wall-posts" ref={box}>
        {(pages[page] ?? []).map((column, i) => (
          <div key={page + "-" + i} data-full={column.full || undefined}>
            {column.posts.map((p) => (
              <Card key={p.id} l={l} p={p} author={author} />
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
              <Card key={p.id} l={l} p={p} author={author} />
            ))}
          </div>
        )}
      </div>
      {pages.length > 1 && (
        <nav
          aria-label="Pages of posts"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            e.stopPropagation();
            const next = Math.max(
              0,
              Math.min(pages.length - 1, page + (e.key === "ArrowRight" ? 1 : -1)),
            );
            setPage(next);
            const nav = e.currentTarget;
            requestAnimationFrame(() =>
              nav.querySelectorAll("button")[next === pages.length - 1 ? 0 : 1]?.focus(),
            );
          }}
        >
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
function Card({ l, p, author }: { l: League; p: Post; author: (voice: Voice) => void }) {
  const show = (v: Voice) => (v.kind === "Club" && v.clubId ? openClub(v.clubId) : author(v));
  const who = (v: Voice, full = false) => (
    <button
      className="fx-name social-author"
      title={(v.kind === "Club" ? "Open team for " : "Show threads with ") + v.name}
      onClick={() => show(v)}
    >
      {full ? <Who v={v} /> : <strong>{v.name}</strong>}
    </button>
  );
  const player = p.playerId ? l.players[p.playerId] : undefined;
  return (
    <article
      className="fx-post"
      data-kind={p.who.kind}
      data-mine={p.clubs.includes(l.user) || undefined}
    >
      <header>
        <Identity l={l} v={p.who} />
        <div>{who(p.who, true)}</div>
        <time dateTime={p.date}>{p.date === l.date ? "Today" : shortDate(p.date)}</time>
      </header>
      <p>
        <MentionText text={p.text} clubs={p.clubs} mentions={p.mentions} postId={p.id} />
      </p>
      {p.graphic && <Art l={l} m={p.graphic} clubs={p.clubs} />}
      {p.meme && <Picture l={l} m={p.meme} clubs={p.clubs} />}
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
              <Identity l={l} v={r.who} size={24} />
              <span>
                {who(r.who)} <MentionText text={r.text} clubs={p.clubs} mentions={r.mentions} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
/** Drawn from the numbers of the post. Nothing here is a photo or a known picture from the internet. */
function Picture({ l, m, clubs }: { l: League; m: Meme; clubs: string[] }) {
  const club = "clubId" in m ? clubOf(l, m.clubId) : undefined;
  const style = { "--spot": club?.field ?? "#23415c" } as CSSProperties;
  if (m.kind === "missing")
    return (
      <figure className="fx-meme" data-meme="missing" style={style}>
        <b>MISSING</b>
        <Crest club={club!} size={96} />
        <strong>
          <MentionText text={m.what} clubs={clubs} />
        </strong>
        <span>
          <MentionText text={m.seen} clubs={clubs} />
        </span>
      </figure>
    );
  if (m.kind === "chart") {
    const top = Math.max(...m.rows.map(([, n]) => n));
    return (
      <figure className="fx-meme" data-meme="chart" style={style}>
        <b>{m.head}</b>
        <dl>
          {m.rows.map(([name, n, mentions], i) => (
            <div key={i}>
              <dt>
                <MentionText text={name} clubs={clubs} mentions={mentions} />
              </dt>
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
        <b>
          <ClubLabel id={club!.id} name={club!.city} />, five-game forecast
        </b>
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
        <b>
          <ClubLabel id={club!.id} name={club!.city} /> team store
        </b>
        <dl>
          {m.rows.map(([k, v, mentions], i) => (
            <div key={i}>
              <dt>
                <MentionText text={k} clubs={clubs} mentions={mentions} />
              </dt>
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
function ClubLabel({ id, name }: { id: string; name: string }) {
  return (
    <MentionText
      text={name}
      clubs={[id]}
      mentions={locateMentions(name, [clubReference(id, name)])}
    />
  );
}
function Art({ l, m, clubs }: { l: League; m: Graphic; clubs: string[] }) {
  if (m.kind === "final")
    return (
      <figure className="social-art" data-art="final">
        <figcaption>
          {m.finish}
          <span>Shots</span>
          <span>Goals</span>
        </figcaption>
        {m.rows.map((r) => {
          const c = clubOf(l, r.clubId);
          return (
            <div key={c.id}>
              <b>
                <Crest club={c} size={30} />
                <ClubLabel id={c.id} name={c.short} />
              </b>
              <span>{r.shots}</span>
              <strong>{r.goals}</strong>
            </div>
          );
        })}
      </figure>
    );
  if (m.kind === "table")
    return (
      <figure className="social-art" data-art="table">
        <figcaption>Through Sunday • Points</figcaption>
        {m.rows.map(([name, n, id], i) => (
          <div key={i}>
            <b>
              <ClubLabel id={id} name={name} />
            </b>
            <i style={{ width: (100 * n) / Math.max(1, m.rows[0][1]) + "%" }} />
            <strong>{n}</strong>
          </div>
        ))}
      </figure>
    );
  if (m.kind === "wall")
    return (
      <figure className="social-art" data-art="wall">
        <svg viewBox="0 0 125 78" aria-hidden="true">
          <path
            d="M6 74V15Q6 5 16 5H109Q119 5 119 15V74"
            fill="#152435"
            stroke="#ff7466"
            strokeWidth="7"
          />
          {Array.from({ length: 5 }, (_, y) =>
            Array.from({ length: 4 }, (_, x) => (
              <rect
                key={x}
                x={11 + x * 26 + (y % 2) * 5}
                y={10 + y * 12}
                width="24"
                height="10"
                rx="2"
                fill={["#82c6ce", "#b3e4e1", "#6eabb9"][(x + y) % 3]}
              />
            )),
          )}
          <ellipse cx="30" cy="70" rx="13" ry="6" fill="#0b1624" stroke="white" strokeWidth="2" />
        </svg>
        <figcaption>
          <ClubLabel id={m.clubId} name={clubOf(l, m.clubId).short} /> • Team stops
          <strong>
            {m.shots - m.goals} / {m.shots}
          </strong>
        </figcaption>
      </figure>
    );
  if (m.kind === "lead")
    return (
      <figure className="social-art" data-art="lead">
        <figcaption>
          <ClubLabel id={m.clubId} name={clubOf(l, m.clubId).short} /> • Goal margin
        </figcaption>
        <div>
          <span>Peak +{m.peak}</span>
          <span>Final {m.final}</span>
        </div>
        <div aria-hidden="true">
          <i style={{ flex: m.peak }} />
          <i style={{ flex: -m.final }} />
        </div>
      </figure>
    );
  return (
    <figure className="social-art" data-art="press">
      <figcaption>
        <MentionText text={m.kicker} clubs={clubs} />
      </figcaption>
      <strong>
        <MentionText text={m.headline} clubs={clubs} />
      </strong>
      <svg viewBox="0 0 80 72" aria-hidden="true">
        <g fill="#21354a" stroke="#21354a" strokeWidth="3">
          <path d="M9 21V49A31 13 0 0 0 71 49V21" />
          <ellipse cx="40" cy="21" rx="31" ry="13" fill="#91adba" />
          <path
            d="M26 38v6m23-6v6M30 55q8-10 16 0"
            fill="none"
            stroke="white"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </figure>
  );
}
function Identity({ l, v, size = 40 }: { l: League; v: Voice; size?: number }) {
  if (!originalVoices.includes(v)) return <Avatar l={l} v={v} size={size} />;
  const initials = v.name
    .split(" ")
    .filter((x) => /^[A-Z]/.test(x))
    .slice(-2)
    .map((x) => x[0])
    .join("");
  return (
    <span
      className="social-sign"
      aria-hidden="true"
      style={{
        fontSize: size / 40 + "rem",
        backgroundColor: ["#235f75", "#633e83", "#9a4131", "#2e6553", "#395789"][
          v.handle.length % 5
        ],
      }}
    >
      {initials}
    </span>
  );
}
