import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { briefing } from "../franchise/briefing.mts";
import { clubOf, shortDate } from "../franchise/core.mts";
import { digest } from "../franchise/digest.mts";
import { subjectOf, type Subject } from "../franchise/subjects.mts";
import type { Alert } from "../franchise/alerts.mts";
import type { League } from "../franchise/types.mts";
import { Badge } from "./PlayerCard";
import { Crest } from "./parts";
import { dropAlert, openPage, openPlayer, useFranchise, type Page } from "./store";

const open = (s: Subject) =>
  s.kind === "player" ? openPlayer(s.id) : openPage(s.page as Page, s.tab);
/** How long one stays. A decision stays longer, and all wait while the pointer or focus is on them. */
const stays = { decide: 14000, bad: 9000, good: 9000 };

/** What happened while time passed, at the edge of the window. It never moves the page. */
export function Alerts({ l }: { l: League }) {
  const alerts = useFranchise((s) => s.alerts);
  const [held, hold] = useState(false);
  if (!alerts.length) return null;
  return (
    <section
      className="fx-toasts"
      aria-label="New"
      role="status"
      onMouseEnter={() => hold(true)}
      onMouseLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
    >
      {alerts.map((a, i) => (
        <Toast key={a.id} l={l} a={a} held={held} at={i} />
      ))}
    </section>
  );
}
function Toast({ l, a, held, at }: { l: League; a: Alert; held: boolean; at: number }) {
  useEffect(() => {
    if (held) return;
    const t = setTimeout(() => dropAlert(a.id), stays[a.tone]);
    return () => clearTimeout(t);
  }, [held, a.id]);
  const p = a.playerId ? l.players[a.playerId] : undefined;
  return (
    <article data-tone={a.tone} style={{ "--at": at } as CSSProperties}>
      <button
        onClick={() => {
          dropAlert(a.id);
          open(a.about);
        }}
      >
        {p ? <Badge l={l} p={p} size="big" /> : <Crest club={clubOf(l, l.user)} size={44} />}
        <span>
          <strong>{a.title}</strong>
          <span>{a.text}</span>
        </span>
      </button>
      <button aria-label={`Dismiss: ${a.title}`} onClick={() => dropAlert(a.id)}>
        ×
      </button>
    </article>
  );
}
/** The bell: decisions with their last day first, then unread news about the user's own club */
export function Notices({ l, decisions, icon }: { l: League; decisions: number; icon: ReactNode }) {
  const [shown, show] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shown) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) show(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [shown]);
  return (
    <div
      className="fx-bell"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !shown) return;
        show(false);
        bell.current?.focus();
      }}
    >
      <button
        ref={bell}
        aria-label={`Decisions: ${decisions}. Open notifications`}
        title={`Decisions: ${decisions}. Open notifications`}
        aria-expanded={shown}
        data-due={decisions > 0 || undefined}
        onClick={() => show(!shown)}
      >
        {icon}
        <span>Decisions{!decisions && " 0"}</span>
        {decisions > 0 && <i aria-hidden="true">{decisions}</i>}
      </button>
      {shown && <Drop l={l} close={() => show(false)} />}
    </div>
  );
}
function Drop({ l, close }: { l: League; close: () => void }) {
  const week = useMemo(() => briefing(l), [l]);
  const news = useMemo(
    () =>
      digest(l)
        .filter((n) => !n.read)
        .slice(0, 5),
    [l],
  );
  const to = (s: Subject) => {
    close();
    open(s);
  };
  return (
    <section aria-label="Notifications">
      <h2>To decide</h2>
      {week.items.length ? (
        week.items.map((item) => {
          const question = "question" in item;
          const id = item.playerId ?? (question ? item.question.players[0] : undefined);
          const p = id ? l.players[id] : undefined;
          return (
            <button
              key={item.id}
              data-due
              onClick={() =>
                to(question ? { kind: "page", page: "Inbox", tab: "Decisions" } : item.about)
              }
            >
              {p ? <Badge l={l} p={p} /> : <Crest club={clubOf(l, l.user)} size={32} />}
              <strong>{question ? (p?.name ?? "An offer") : item.name}</strong>
              <time dateTime={item.until}>{shortDate(item.until)}</time>
              <span>{item.reason}</span>
            </button>
          );
        })
      ) : (
        <p>
          Nothing this week.
          {week.next && ` Next: ${week.next.short}, ${shortDate(week.next.date)}.`}
        </p>
      )}
      <h2>Your club</h2>
      {news.length ? (
        news.map((n) => {
          const p = n.playerId ? l.players[n.playerId] : undefined;
          return (
            <button key={n.id} onClick={() => to(subjectOf(l, n))}>
              {p ? <Badge l={l} p={p} /> : <Crest club={clubOf(l, l.user)} size={32} />}
              <strong>{n.title}</strong>
              <time dateTime={n.date}>{shortDate(n.date)}</time>
              <span>{n.body}</span>
            </button>
          );
        })
      ) : (
        <p>Everything is read.</p>
      )}
      <button className="fx-more" onClick={() => to({ kind: "page", page: "Inbox", tab: "All" })}>
        All messages
      </button>
    </section>
  );
}
