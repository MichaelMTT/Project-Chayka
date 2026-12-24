import { useEffect, useRef } from "react";
import { RINK, sideIndex, type MatchEvent, type PlayerSheet } from "../engine/contract.mts";
import type { MatchController } from "./controller.mts";
import { iceImage, MARGIN } from "./drawRink";
import { sample, Tape } from "./playback.mts";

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

export function Rink({ match, view }: { match: MatchController; view: View }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(view);
  latest.current = view;
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    const [home, away] = match.setup.teams;
    const paint = () =>
      iceImage({ short: home.short, field: home.colors.field, trim: home.colors.trim });
    let ice = paint(),
      live = true;
    // The centre-ice letters need the display font.
    void document.fonts.ready.then(() => {
      if (live) ice = paint();
    });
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
        { puck } = s,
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
          const q = sample(frames, t - n * step)?.puck;
          if (!q || Math.hypot(q.x - puck.x, q.y - puck.y) > 45) continue;
          g.beginPath();
          g.arc(q.x, q.y, 0.95 - n * 0.08, 0, Math.PI * 2);
          g.fillStyle = `rgba(16,24,34,${0.34 - n * 0.03})`;
          g.fill();
        }
      }
      const energy = v.energy ? match.state()?.energy : null;
      const r = 2.35;
      for (const b of s.bodies) {
        const p = who.get(b.id);
        if (!p) continue;
        const { field, trim } = match.setup.teams[p.side].colors;
        const dark = p.side === 0,
          goalie = p.position === "G";
        const has = s.frame.carrier === b.id;
        const angle =
          Math.hypot(b.vx, b.vy) > 2
            ? Math.atan2(b.vy, b.vx)
            : Math.atan2(puck.y - b.y, puck.x - b.x);
        g.save();
        g.translate(b.x, b.y);
        g.beginPath();
        g.ellipse(0.25, 0.6, r * 1.02, r * 0.98, 0, 0, Math.PI * 2);
        g.fillStyle = "#0a142033";
        g.fill();
        g.save();
        g.rotate(angle);
        // Stick on the player's shooting side
        const hand = p.shoots === "L" ? -1 : 1;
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
        g.font = '800 2.9px "Barlow Condensed", sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(p.number), 0, 0.18);
        if (v.names || has) {
          const name = p.name.split(" ").slice(1).join(" ") || p.name;
          g.font = '700 2.3px "Barlow Condensed", sans-serif';
          const w = g.measureText(name).width + 1.4,
            at = b.y > 34 ? -r - 2.4 : r + 2.2;
          g.fillStyle = "#0b0d12d9";
          g.beginPath();
          g.roundRect(-w / 2, at - 1.4, w, 2.8, 0.5);
          g.fill();
          g.fillStyle = "#fff";
          g.fillText(name, 0, at + 0.12);
        }
        g.restore();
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
  }, [match]);
  return (
    <canvas
      ref={ref}
      className="mx-ice"
      role="img"
      aria-label="Overhead rink with every skater, both goalies and the puck. The play-by-play describes the same events."
    />
  );
}
