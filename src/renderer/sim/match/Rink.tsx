import { useEffect, useRef } from "react";
import { RINK, sideIndex, type MatchEvent, type PlayerSheet } from "../engine/contract.mts";
import type { MatchController } from "./controller.mts";
import { iceImage, MARGIN } from "./drawRink";
import { sample, Tape, type Body } from "./playback.mts";
import { DISC, facing, leaving, mark, presence, turnTo } from "./pose.mts";

export const cameras = ["Full rink", "Broadcast", "Follow puck", "Zone"] as const;
export type Camera = (typeof cameras)[number];
export type View = {
  camera: Camera;
  names: boolean;
  trail: boolean;
  passes: boolean;
  shots: boolean;
  energy: boolean;
};
export const defaultView: View = {
  camera: "Full rink",
  names: false,
  trail: true,
  passes: true,
  shots: true,
  energy: false,
};
type G = CanvasRenderingContext2D;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function ring(
  g: G,
  x: number,
  y: number,
  r: number,
  color: string,
  width: number,
  from = 0,
  to = Math.PI * 2,
) {
  g.beginPath();
  g.arc(x, y, r, from, to);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
function arrow(g: G, e: MatchEvent, color: string, width: number, dashed: boolean, fade: number) {
  if (e.x === undefined || e.y === undefined || !e.to) return;
  g.save();
  g.globalAlpha = fade;
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  if (dashed) g.setLineDash([1.6, 1.6]);
  g.beginPath();
  g.moveTo(e.x, e.y);
  g.lineTo(e.to.x, e.to.y);
  g.stroke();
  g.setLineDash([]);
  g.beginPath();
  g.arc(e.x, e.y, width * 1.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function Rink({
  match,
  view,
  logo,
}: {
  match: MatchController;
  view: View;
  /** The home club's logo for centre ice. Without one, or if it cannot be read, its letters are there. */
  logo?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(view);
  latest.current = view;
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    const [home, away] = match.setup.teams;
    let badge: HTMLImageElement | undefined;
    const paint = () =>
      iceImage(
        { short: home.short, field: home.colors.field, trim: home.colors.trim },
        [home.colors, away.colors],
        badge,
      );
    let ice = paint(),
      live = true;
    // The centre-ice letters need the display font.
    void document.fonts.ready.then(() => {
      if (live) ice = paint();
    });
    if (logo) {
      const image = new Image();
      image.src = logo;
      image.decode().then(
        () => {
          badge = image;
          if (live) ice = paint();
        },
        () => undefined,
      );
    }
    const who = new Map<string, PlayerSheet & { side: 0 | 1 }>();
    match.setup.teams.forEach((t, i) =>
      t.players.forEach((p) => who.set(p.id, { ...p, side: i as 0 | 1 })),
    );
    let width = 0,
      height = 0,
      ratio = 1;
    const fit = () => {
      ratio = Math.min(2, devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    };
    const size = new ResizeObserver(fit);
    size.observe(canvas);
    fit();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cam = { x: 0, y: 0, zoom: 1 };
    // Bodies turn over a few frames, and the puck moves onto a stick the same way. Going to another
    // moment starts both afresh.
    const turned = new Map<string, number>();
    let shown = -1,
      held = 0;
    let zone = 0,
      frame = 0,
      before = performance.now();

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      match.tick(dt);
      const s = match.shot();
      if (!s || !width) return;
      const v = latest.current,
        puck = { ...s.puck },
        t = match.time;
      const base = Math.min(
        width / ((RINK.halfLength + MARGIN) * 2),
        height / ((RINK.halfWidth + MARGIN) * 2),
      );

      const kind = match.replay ? "Follow puck" : v.camera;
      if (Math.abs(puck.x) > 32) zone = Math.sign(puck.x);
      else if (Math.abs(puck.x) < 18) zone = 0;
      const want =
        kind === "Broadcast"
          ? { zoom: 1.45, x: puck.x * 0.85, y: puck.y * 0.35 }
          : kind === "Follow puck"
            ? { zoom: 2.2, x: puck.x, y: puck.y }
            : kind === "Zone"
              ? { zoom: 1.7, x: zone * 56, y: 0 }
              : { zoom: 1, x: 0, y: 0 };
      const ease = calm
        ? 1
        : 1 - Math.exp(-dt * (kind === "Follow puck" ? 3.2 : 2.2) * clamp(match.speed / 6, 1, 6));
      cam.zoom += (want.zoom - cam.zoom) * ease;
      cam.x += (want.x - cam.x) * ease;
      cam.y += (want.y - cam.y) * ease;
      const scale = base * cam.zoom;
      const roomX = Math.max(0, RINK.halfLength + MARGIN - width / scale / 2),
        roomY = Math.max(0, RINK.halfWidth + MARGIN - height / scale / 2);
      cam.x = clamp(cam.x, -roomX, roomX);
      cam.y = clamp(cam.y, -roomY, roomY);

      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, width, height);
      g.translate(width / 2, height / 2);
      g.scale(scale, scale);
      g.translate(-cam.x, -cam.y);
      g.imageSmoothingQuality = "high";
      g.drawImage(
        ice,
        -RINK.halfLength - MARGIN,
        -RINK.halfWidth - MARGIN,
        (RINK.halfLength + MARGIN) * 2,
        (RINK.halfWidth + MARGIN) * 2,
      );

      // Recent passes and shots stay visible for about a second of real time.
      const pace = match.replay ? 1 : match.speed;
      const keep = Math.min(12, 1.1 * pace);
      const { events, frames } = match.tape;
      for (let i = Tape.at(events, t); i >= 0 && events[i].t > t - keep; i--) {
        const e = events[i];
        const fade = 1 - (t - e.t) / keep;
        const club = e.side ? match.setup.teams[sideIndex(e.side)] : home;
        if (v.passes && e.type === "pass" && pace <= 16)
          arrow(
            g,
            e,
            e.outcome === "complete" ? club.colors.field : "#8a8f98",
            0.35,
            true,
            fade * 0.7,
          );
        if (v.shots && ["shot", "goal", "shootout"].includes(e.type)) {
          const goal = e.outcome === "goal";
          arrow(
            g,
            e,
            goal ? "#e8a200" : club.colors.field,
            goal ? 0.9 : 0.55,
            e.outcome === "blocked",
            fade,
          );
          if (goal && e.to)
            ring(
              g,
              e.to.x,
              e.to.y,
              3 + (calm ? 3 : (1 - fade) * 14),
              `rgba(232,162,0,${fade})`,
              0.8,
            );
        }
      }
      if (v.trail) {
        const step = 0.05 * clamp(pace / 2, 1, 6);
        for (let n = 9; n > 0; n--) {
          const old = sample(frames, t - n * step),
            q = old?.puck;
          // On a stick the puck needs no trail.
          if (!q || old.frame.carrier || Math.hypot(q.x - puck.x, q.y - puck.y) > 45) continue;
          g.beginPath();
          g.arc(q.x, q.y, 0.95 - n * 0.08, 0, Math.PI * 2);
          g.fillStyle = `rgba(16,24,34,${0.34 - n * 0.03})`;
          g.fill();
        }
      }
      const energy = v.energy ? match.state()?.energy : null;
      const r = 2.35,
        size = DISC / (r * 2);
      const passed = t - shown,
        jumped = passed < 0 || passed > 0.5 * Math.max(1, pace / 4);
      shown = t;
      if (jumped) turned.clear();
      const gone = leaving(
        s.frame,
        (id) => who.get(id)?.side ?? 0,
        (id) => who.get(id)?.position === "G",
      );
      const at = Math.max(0, Tape.at(frames, t)),
        part = clamp((t - s.frame.t) * 10, 0, 1);
      const order = (b: Body) => (s.frame.carrier === b.id ? 2 : gone.has(b.id) ? 0 : 1);
      const labels: { x: number; y: number; name: string }[] = [];
      let stick: { x: number; y: number } | null = null;
      for (const b of [...s.bodies].sort((a, c) => order(a) - order(c))) {
        const p = who.get(b.id);
        if (!p) continue;
        const { field, trim } = match.setup.teams[p.side].colors;
        const dark = p.side === 0,
          goalie = p.position === "G";
        const has = s.frame.carrier === b.id;
        const wants = facing(b, puck, {
          goalie,
          has,
          mine: s.frame.possession === (p.side ? "away" : "home"),
        });
        const was = turned.get(b.id);
        const angle = was === undefined ? wants : turnTo(was, wants, passed * 9);
        turned.set(b.id, angle);
        const off = gone.has(b.id);
        g.save();
        g.globalAlpha = presence(frames, at, b.id, part) * (off ? 0.4 : 1);
        g.translate(b.x, b.y);
        g.scale(size * (off ? 0.85 : 1), size * (off ? 0.85 : 1));
        g.beginPath();
        g.ellipse(0.25, 0.6, r * 1.02, r * 0.98, 0, 0, Math.PI * 2);
        g.fillStyle = "#0a142033";
        g.fill();
        g.save();
        g.rotate(angle);
        // Stick on the player's shooting side
        const hand = p.shoots === "L" ? -1 : 1;
        if (has)
          stick = {
            x: b.x + (Math.cos(angle) * 4.1 - Math.sin(angle) * hand * 0.7) * size,
            y: b.y + (Math.sin(angle) * 4.1 + Math.cos(angle) * hand * 0.7) * size,
          };
        g.strokeStyle = "#27323d";
        g.lineCap = "round";
        g.lineWidth = goalie ? 0.55 : 0.38;
        g.beginPath();
        g.moveTo(0.6, hand * 1.5);
        g.lineTo(3.6, hand * 1);
        g.lineTo(4, hand * 0.1);
        g.stroke();
        if (goalie) {
          g.fillStyle = dark ? "#f2f3f5" : field;
          for (const d of [-1, 1]) {
            g.beginPath();
            g.roundRect(-0.6, d * 1.9 - 0.65, 3, 1.3, 0.5);
            g.fill();
          }
        }
        g.restore();
        if (has) ring(g, 0, 0, r + 0.85, "#111820", 0.4);
        g.beginPath();
        if (goalie) g.roundRect(-r * 0.95, -r * 0.95, r * 1.9, r * 1.9, 1);
        else g.arc(0, 0, r, 0, Math.PI * 2);
        g.fillStyle = dark ? field : "#fff";
        g.fill();
        g.lineWidth = 0.42;
        g.strokeStyle = dark ? trim : field;
        g.stroke();
        const left = energy?.[b.id];
        if (left !== undefined && !goalie)
          ring(
            g,
            0,
            0,
            r + 0.4,
            left > 60 ? "#2c9c63" : left > 35 ? "#d9940f" : "#d23b3b",
            0.45,
            -Math.PI / 2,
            -Math.PI / 2 + (Math.PI * 2 * left) / 100,
          );
        g.fillStyle = dark ? "#fff" : field;
        g.font = '800 3.4px "Chayka Narrow", sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(p.number), 0, 0.18);
        g.restore();
        if ((v.names && !off) || has)
          labels.push({
            x: b.x,
            y: b.y + (b.y > 34 ? -r - 1.8 : r + 1.8),
            name: p.name.split(" ").slice(1).join(" ") || p.name,
          });
      }
      const tag = (x: number, y: number, text: string, big = false) => {
        g.font = `700 ${big ? 3 : 2.3}px "Chayka Narrow", sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const h = big ? 3.8 : 2.8,
          w = g.measureText(text).width + 1.6;
        // Inside the boards, and inside the picture when the camera is close.
        const half = Math.min(width / scale / 2, RINK.halfLength + Math.abs(cam.x)) - w / 2 - 0.6;
        const X = clamp(
          clamp(x, w / 2 - RINK.halfLength, RINK.halfLength - w / 2),
          cam.x - half,
          cam.x + half,
        );
        g.fillStyle = big ? "#ffffffeb" : "#0b0d12d9";
        g.beginPath();
        g.roundRect(X - w / 2, y - h / 2, w, h, 0.5);
        g.fill();
        g.fillStyle = big ? "#0b0d12" : "#fff";
        g.fillText(text, X, y + 0.12);
      };
      for (const l of labels) tag(l.x, l.y, l.name);
      // What just happened, for as long as it takes to read at this speed
      if (v.shots && pace <= 8) {
        const read = 1.3 * pace;
        for (let i = Tape.at(events, t); i >= 0 && events[i].t > t - read; i--) {
          const m = mark(events[i]);
          if (!m) continue;
          const age = (t - events[i].t) / read;
          g.globalAlpha = Math.min(1, (1 - age) * 3);
          if (events[i].type !== "stoppage")
            ring(g, m.x, m.y, calm ? 3 : 1.6 + age * 3, "#0b0d12", 0.4);
          tag(m.x, m.y + (m.y < -34 ? 5.2 : -5.2), m.text, true);
          g.globalAlpha = 1;
          break;
        }
      }
      // The engine keeps a carried puck within reach of the skater. It is drawn on the blade, so it
      // does not cover the number.
      held = jumped
        ? Number(!!stick)
        : clamp(held + (stick ? passed : -passed) * 8, 0, stick ? 1 : 0);
      if (stick) {
        puck.x += (stick.x - puck.x) * held;
        puck.y += (stick.y - puck.y) * held;
      }
      const lift = 1 + puck.z * 0.08;
      g.beginPath();
      g.arc(puck.x + 0.2, puck.y + 0.3 + puck.z * 0.3, 0.8, 0, Math.PI * 2);
      g.fillStyle = "#0004";
      g.fill();
      g.beginPath();
      g.arc(puck.x, puck.y, 0.85 * lift, 0, Math.PI * 2);
      g.fillStyle = "#0c0e11";
      g.fill();
      g.lineWidth = 0.28;
      g.strokeStyle = "#fff";
      g.stroke();
    }
    frame = requestAnimationFrame(draw);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      size.disconnect();
    };
  }, [match, logo]);
  return (
    <canvas
      ref={ref}
      className="mx-ice"
      role="img"
      aria-label={`Home team: ${match.setup.teams[0].name}. Overhead rink with every skater, both goalies and the puck. The play-by-play describes the same events.`}
    />
  );
}
