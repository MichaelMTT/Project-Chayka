import { useEffect, useRef } from "react";
import { sample, type Timeline } from "./playback.mts";
import type { Club } from "./standalone.mts";
type C = CanvasRenderingContext2D;
function circle(g: C, x: number, y: number, r: number, fill: string, stroke = "", width = 1) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
}
function line(g: C, x: number, y: number, X: number, Y: number, color: string, w = 2) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.strokeStyle = color;
  g.lineWidth = w;
  g.stroke();
}
function label(g: C, x: number, y: number, text: string, size: number, color: string) {
  g.font = "800 " + size + 'px "Barlow Condensed", sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, x, y);
}
function ice(g: C, home: Club) {
  g.save();
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.roundRect(-13 + k * 4, -13 + k * 4, 1226 - k * 8, 536 - k * 8, 135 - k * 4);
    g.fillStyle = ["#212730", "#73818a", "#ffffff", "#d9ad47"][k];
    g.fill();
  }
  g.beginPath();
  g.roundRect(3, 3, 1194, 504, 120);
  g.clip();
  const grad = g.createLinearGradient(0, 0, 240, 510);
  grad.addColorStop(0, "#c8dfe8");
  grad.addColorStop(0.5, "#f8fbfd");
  grad.addColorStop(1, "#d5e8ee");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1200, 510);
  for (let i = 0; i < 1100; i++) {
    const x = (i * 871.23) % 1200,
      y = (i * 113.13) % 510;
    line(g, x, y, x + 50 * Math.sin(i), y + 32 * Math.cos(i), "#7597aa16", 0.7);
  }
  const red = "#cf5867",
    blue = "#4d85b8";
  line(g, 600, 0, 600, 510, red, 6);
  g.setLineDash([5, 5]);
  line(g, 600, 0, 600, 510, "white", 2);
  g.setLineDash([]);
  circle(g, 600, 255, 84, "#f6fafc", blue, 3);
  label(g, 600, 252, home.short, 64, home.color);
  label(g, 600, 292, "BLUE LINE", 17, "#627687");
  for (const sign of [-1, 1]) {
    g.save();
    g.translate(600, 255);
    g.scale(sign, 1);
    line(g, 152, -255, 152, 255, blue, 8);
    line(g, 522, -255, 522, 255, red);
    g.beginPath();
    g.arc(522, 0, 39, Math.PI / 2, 1.5 * Math.PI);
    g.fillStyle = "#94cee5";
    g.fill();
    g.strokeStyle = red;
    g.stroke();
    g.fillStyle = "#fafafa";
    g.fillRect(522, -21, 22, 42);
    for (let n = -18; n < 21; n += 5) line(g, 522, n, 544, n, "#b5c1c9", 1);
    g.strokeStyle = "#ae2738";
    g.lineWidth = 4;
    g.strokeRect(522, -21, 22, 42);
    for (const y of [-128, 128]) {
      circle(g, 389, y, 82, "transparent", red, 2);
      circle(g, 389, y, 6, red);
      circle(g, 119, y, 5, red);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          line(g, 389 + a * 9, y + b * 5, 389 + a * 25, y + b * 5, red);
          line(g, 389 + a * 9, y + b * 5, 389 + a * 9, y + b * 17, red);
          line(g, 389 + a * 12, y + b * 81, 389 + a * 12, y + b * 91, red);
        }
    }
    g.restore();
  }
  g.restore();
}
export function Rink({
  timeline,
  time,
  teams,
  names,
}: {
  timeline: Timeline;
  time: number;
  teams: Club[];
  names: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    base = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    if (!base.current) {
      const sheet = document.createElement("canvas");
      sheet.width = canvas.width;
      sheet.height = canvas.height;
      const ctx = sheet.getContext("2d")!;
      ctx.scale(2, 2);
      ctx.translate(24, 24);
      ice(ctx, teams[0]);
      base.current = sheet;
    }
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(base.current, 0, 0);
    g.save();
    g.scale(2, 2);
    g.translate(24, 24);
    const s = sample(timeline, time);
    const px = s.puck.x * 12,
      py = s.puck.y * 5.1;
    for (let n = 6; n > 0; n--) {
      const q = sample(timeline, Math.max(0, time - n * 0.065)).puck;
      if (Math.hypot(q.x - s.puck.x, q.y - s.puck.y) < 24)
        circle(g, q.x * 12, q.y * 5.1, 5 - n * 0.45, "#10233542");
    }
    for (const p of s.players) {
      const x = p.x * 12,
        y = p.y * 5.1,
        club = teams[+!p.home],
        color = club.color;
      const active = p.id === s.owner?.id && Math.hypot(x - px, y - py) < 35;
      g.save();
      g.translate(x, y);
      circle(g, 2, 5, 19, "#07182738");
      if (active) circle(g, 0, 0, 25, "#fff7", "#172331", 2);
      g.save();
      g.rotate(Math.atan2(py - y, px - x));
      line(g, 4, 11, 29, 6, "#243444", 3);
      line(g, 29, 6, 32, -3, "#243444", 4);
      if (p.goalie) for (const d of [-1, 1]) line(g, -11, d * 15, 11, d * 15, "#fff", 8);
      g.restore();
      circle(g, 0, 0, 18, p.home ? color : "#fff", p.home ? "#fff" : color, 4);
      label(g, 0, 0, String(p.no), 23, p.home ? "white" : color);
      if (names || active) {
        const name = p.name.split(" ").at(-1)!.toUpperCase();
        const h = y > 435 ? -37 : 35;
        g.fillStyle = "#0b1522e8";
        g.beginPath();
        g.roundRect(-44, h - 11, 88, 23, 4);
        g.fill();
        label(g, 0, h, name, 17, "#fff");
      }
      g.restore();
    }
    circle(g, px, py, 8, "#101317", "white", 2);
    g.restore();
  }, [time, timeline, teams, names]);
  return (
    <canvas
      width={2496}
      height={1116}
      ref={ref}
      aria-label="Overhead hockey rink with puck, skaters and goaltenders"
    />
  );
}
