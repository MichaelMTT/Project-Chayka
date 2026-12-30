import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

/** Full-size headshot. The aspect ratio follows the available space in the editor. */
export function CoachPortrait({ of }: { of: Portrait }) {
  const ref = useRef<HTMLCanvasElement>(null),
    box = useRef<HTMLDivElement>(null),
    [room, setRoom] = useState([0, 0]),
    [ok, setOk] = useState(canDraw);
  const key = keyOf(of);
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
      {
        width: Math.round(w * k),
        height: Math.round(h * k),
        // Leave space above the hair and frame the suit, including in narrow windows.
        close: Math.min(0.84, (w / h) * 1.12),
      },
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
  }, [key, room[0], room[1]]);
  return (
    <div className="ce-head" ref={box}>
      {ok ? (
        <canvas ref={ref} role="img" aria-label="GM portrait" />
      ) : (
        <p className="fx-empty">This computer cannot draw the head. Your choices are still kept.</p>
      )}
    </div>
  );
}
