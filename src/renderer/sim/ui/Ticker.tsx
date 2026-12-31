import { Pause, Play } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { clubOf } from "../franchise/core.mts";
import { ticker, type Item, type Section } from "../franchise/ticker.mts";
import type { League } from "../franchise/types.mts";
import { finishText } from "../franchise/eras.mts";
import { openSubject } from "../pages/Inbox";
import { Badge } from "./PlayerCard";
import { Crest } from "./parts";
import { openClub, openGame, openPlayer } from "./store";
import { useReducedMotion } from "./motion";

/** Pixels a second. Slow enough to read a line before it leaves. */
const speedKey = "project-chayka-ticker-speed";
const speedEvent = "chayka-ticker-speed";
function speedSetting() {
  try {
    const n = Number(localStorage.getItem(speedKey));
    return n === 10 || n === 26 ? n : 16;
  } catch {
    return 16;
  }
}
export function TickerSpeed() {
  const [speed, setSpeed] = useState<number>(speedSetting);
  return (
    <label className="fx-pick fx-ticker-setting">
      News ticker speed
      <select
        value={speed}
        onChange={(e) => {
          const n = Number(e.target.value);
          setSpeed(n);
          try {
            localStorage.setItem(speedKey, String(n));
          } catch {
            /* Only for this session. */
          }
          window.dispatchEvent(new CustomEvent(speedEvent, { detail: n }));
        }}
      >
        <option value={10}>Slow</option>
        <option value={16}>Standard</option>
        <option value={26}>Fast</option>
      </select>
    </label>
  );
}
const key = "project-chayka-ticker";
const wantsMotion = () => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved === "on";
  } catch {
    // Without storage the ticker uses its default setting.
  }
  return true;
};

/**
 * Scores, moves and talk around the league along the bottom of the window. It stops under the
 * pointer, with the focus on it and with its button. Standing still, it can be moved by hand.
 */
export function Ticker({ l, busy }: { l: League; busy: boolean }) {
  const sections = useMemo(() => ticker(l), [l]);
  const [wantsMoving, setMoving] = useState(wantsMotion);
  const reduced = useReducedMotion();
  const moving = wantsMoving && !reduced;
  const motionLabel = reduced
    ? "Ticker paused by reduced motion"
    : moving
      ? "Stop the ticker"
      : "Start the ticker";
  const [speed, setSpeed] = useState<number>(speedSetting);
  const strip = useRef<HTMLDivElement>(null);
  const [loops, setLoops] = useState(false);
  useLayoutEffect(() => {
    const change = (e: Event) => setSpeed((e as CustomEvent<number>).detail);
    window.addEventListener(speedEvent, change);
    return () => window.removeEventListener(speedEvent, change);
  }, []);
  useLayoutEffect(() => {
    const el = strip.current,
      view = el?.parentElement?.parentElement;
    if (!el || !view) return;
    const watch = new ResizeObserver(() => setLoops(el.offsetWidth > view.clientWidth));
    watch.observe(el);
    watch.observe(view);
    return () => watch.disconnect();
  }, [sections.length > 0]);
  // Keep the distance already read when the viewport or the speed changes.
  useLayoutEffect(() => {
    const el = strip.current,
      run = el?.parentElement,
      view = run?.parentElement;
    if (!el || !run || !view || !moving || !loops) return;
    let animation: Animation | undefined;
    const stop = () => {
      if (!animation) return;
      const offset = (Number(animation.currentTime ?? 0) * speed) / 1000;
      animation.cancel();
      animation = undefined;
      view.scrollLeft = (view.scrollLeft + offset) % Math.max(1, el.getBoundingClientRect().width);
    };
    const start = () => {
      stop();
      const width = el.getBoundingClientRect().width;
      if (!width) return;
      const offset = view.scrollLeft;
      view.scrollLeft = 0;
      animation = run.animate(
        [{ transform: "translateX(0)" }, { transform: "translateX(-" + width + "px)" }],
        { duration: (1000 * width) / speed, iterations: Infinity },
      );
      animation.currentTime = (offset * 1000) / speed;
      sync();
    };
    function sync() {
      if (view?.matches(":hover") || view?.contains(document.activeElement)) {
        if (animation) {
          const now = animation.currentTime;
          animation.pause();
          animation.currentTime = now;
        }
      } else animation?.play();
    }
    const watch = new ResizeObserver(start);
    watch.observe(el);
    start();
    const events = ["mouseenter", "mouseleave", "focusin", "focusout"];
    for (const event of events) view.addEventListener(event, sync);
    return () => {
      watch.disconnect();
      for (const event of events) view.removeEventListener(event, sync);
      stop();
    };
  }, [moving, speed, loops, l.date, l.phase, sections.length > 0]);
  if (!sections.length) return null;
  const toggle = () => {
    setMoving(!wantsMoving);
    try {
      localStorage.setItem(key, wantsMoving ? "off" : "on");
    } catch {
      // Without storage the choice lasts until the game is closed.
    }
  };
  return (
    <aside className="fx-ticker" aria-label="Around the league" inert={busy ? true : undefined}>
      <button
        className="fx-ticker-stop"
        aria-label={motionLabel}
        title={motionLabel}
        disabled={reduced}
        onClick={toggle}
      >
        {moving ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <div className="fx-ticker-window" data-moving={moving || undefined}>
        <div className="fx-ticker-run" key={l.date + l.phase}>
          <div ref={strip}>
            <Strip l={l} sections={sections} />
          </div>
          {/* The second copy follows the first, so the band has no gap. */}
          {loops && !reduced && (
            <div aria-hidden="true" inert>
              <Strip l={l} sections={sections} copy />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
function Strip({ l, sections, copy }: { l: League; sections: Section[]; copy?: boolean }) {
  return sections.map((s) => (
    <section key={s.name} aria-label={s.name}>
      <b>{s.name}</b>
      {s.items.map((x) => (
        <Line key={x.id} l={l} x={x} copy={copy} />
      ))}
    </section>
  ));
}
function Line({ l, x, copy }: { l: League; x: Item; copy?: boolean }) {
  if ("game" in x) {
    const r = x.game.result!;
    return (
      <button
        id={copy ? undefined : "home-score-" + x.game.id}
        data-mine={[x.game.home, x.game.away].includes(l.user) || undefined}
        onClick={() => openGame(x.game.id)}
      >
        {[1, 0].map((i) => {
          const c = clubOf(l, i ? x.game.away : x.game.home);
          return (
            <span key={i} data-lost={r.score[i] < r.score[1 - i] || undefined}>
              <Crest club={c} size={18} /> {c.short} <strong>{r.score[i]}</strong>
            </span>
          );
        })}
        <small>{finishText(r.finish)}</small>
      </button>
    );
  }
  const p = x.playerId ? l.players[x.playerId] : undefined;
  const club = x.clubId ? clubOf(l, x.clubId) : undefined;
  return (
    <button
      onClick={() =>
        x.about ? openSubject(x.about) : p ? openPlayer(p.id) : club && openClub(club.id)
      }
    >
      {p ? <Badge l={l} p={p} /> : club && <Crest club={club} size={18} />}
      {x.id.startsWith("social-") && <strong>{x.strong}</strong>}
      <span>{x.text}</span>
      {!x.id.startsWith("social-") && x.strong && <strong>{x.strong}</strong>}
    </button>
  );
}
