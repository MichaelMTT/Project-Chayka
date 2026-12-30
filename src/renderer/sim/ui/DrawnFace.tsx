import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { Portrait } from "../franchise/people.mts";
import { canDraw, face, keyOf, pose, ready, sizes, type Size } from "../heads/studio";

/** A drawn face, in the same places and the same shape as a photo. It is drawn once it can be seen. */
export function DrawnFace({
  of,
  size,
  className = "fx-face",
  children = null,
}: {
  of: Portrait;
  size: number;
  className?: string;
  /** What to show when faces cannot be drawn */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    [ok, setOk] = useState(canDraw);
  const kind: Size = size > 90 ? "large" : "small",
    key = keyOf(of);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const show = (b: ImageBitmap | null) => {
      if (!b) return setOk(canDraw());
      const g = c.getContext("2d");
      g?.clearRect(0, 0, c.width, c.height);
      g?.drawImage(b, 0, 0);
      c.dataset.drawn = "";
    };
    const kept = ready(key, kind);
    if (kept) return show(kept);
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    delete c.dataset.drawn;
    let stop: (() => void) | undefined;
    const eye = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) stop ??= face(of, kind, show);
      else {
        stop?.();
        stop = undefined;
      }
    });
    eye.observe(c);
    return () => {
      eye.disconnect();
      stop?.();
    };
    // `of` is new on every render, and its key says when it is another face.
  }, [key, kind]);
  if (!ok) return children;
  return (
    <canvas
      ref={ref}
      className={className}
      width={sizes[kind].width}
      height={sizes[kind].height}
      aria-hidden="true"
    />
  );
}

/** The head in the editor. Drag it, or use the arrow keys, to look at it from the side. */
export function TurningHead({ of, label }: { of: Portrait; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null),
    box = useRef<HTMLDivElement>(null),
    held = useRef<{ x: number; from: number } | null>(null),
    [turn, setTurn] = useState(0),
    [room, setRoom] = useState([0, 0]),
    [ok, setOk] = useState(canDraw);
  const key = keyOf(of),
    limit = (n: number) => Math.max(-3.1, Math.min(3.1, n));
  useEffect(() => {
    const seen = new ResizeObserver(([e]) =>
      setRoom([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]),
    );
    if (box.current) seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  useLayoutEffect(() => {
    const [w, h] = room;
    if (w < 40 || h < 40) return;
    const k = Math.min(window.devicePixelRatio || 1, 1100 / h, 1400 / w);
    if (ref.current) {
      ref.current.setAttribute("aria-busy", "true");
    }
    return pose(
      of,
      { width: Math.round(w * k), height: Math.round(h * k), turn, close: 1.055 },
      (b) => {
        const c = ref.current;
        if (!b || !c) return setOk(canDraw());
        c.width = b.width;
        c.height = b.height;
        c.getContext("2d")?.drawImage(b, 0, 0);
        c.setAttribute("aria-busy", "false");
        c.dataset.drawn = String(Number(c.dataset.drawn ?? 0) + 1);
        b.close();
      },
    );
  }, [key, turn, room[0], room[1]]);
  const down = (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = { x: e.clientX, from: turn };
    },
    move = (e: PointerEvent) => {
      if (held.current) setTurn(limit(held.current.from - (e.clientX - held.current.x) / 130));
    },
    keys = (e: KeyboardEvent) => {
      const by = { ArrowLeft: 0.25, ArrowRight: -0.25 }[e.key];
      if (e.key === "Home") setTurn(0);
      else if (by) setTurn(limit(turn + by));
      else return;
      e.preventDefault();
    };
  return (
    <div className="ce-head" ref={box}>
      {ok ? (
        <canvas
          ref={ref}
          tabIndex={0}
          role="slider"
          aria-label={label}
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={Math.round((-turn * 180) / Math.PI)}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (held.current = null)}
          onPointerCancel={() => (held.current = null)}
          onDoubleClick={() => setTurn(0)}
          onKeyDown={keys}
        />
      ) : (
        <p className="fx-empty">This computer cannot draw the head. Your choices are still kept.</p>
      )}
    </div>
  );
}
