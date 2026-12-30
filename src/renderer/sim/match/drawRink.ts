import { RINK } from "../engine/contract.mts";

/** Pixels per foot in the prepared ice image, and the margin around the boards in feet. */
export const DETAIL = 10;
export const MARGIN = 5;
type G = CanvasRenderingContext2D;
const red = "#c8394b",
  blue = "#2f6fb0";

function boards(g: G, grow: number) {
  const { halfLength: L, halfWidth: W, corner } = RINK;
  g.beginPath();
  g.roundRect(-L - grow, -W - grow, (L + grow) * 2, (W + grow) * 2, corner + grow);
}
function stroke(g: G, color: string, width: number, draw: () => void) {
  g.beginPath();
  draw();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
const line = (g: G, x: number, y: number, X: number, Y: number, color: string, width = 1 / 6) =>
  stroke(g, color, width, () => {
    g.moveTo(x, y);
    g.lineTo(X, Y);
  });
const circle = (g: G, x: number, y: number, r: number, color: string, width = 1 / 6) =>
  stroke(g, color, width, () => g.arc(x, y, r, 0, Math.PI * 2));
const dot = (g: G, x: number, y: number, r: number, color: string) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
};

/** Regulation markings in feet around centre ice. Shared by the match, shot maps and heatmaps. */
export function drawIce(
  g: G,
  club: { short: string; field: string; trim: string } | null,
  quiet = false,
  logo?: HTMLImageElement,
) {
  const { halfLength: L, halfWidth: W, goalLine, blueLine } = RINK;
  boards(g, 1.6);
  g.fillStyle = quiet ? "#3a3c42" : "#c9a23c";
  g.fill();
  boards(g, 1);
  g.fillStyle = quiet ? "#3a3c42" : "#f4f5f7";
  g.fill();
  g.save();
  boards(g, 0);
  g.clip();
  g.fillStyle = quiet ? "#101114" : "#eaf2f6";
  g.fillRect(-L, -W, L * 2, W * 2);
  if (!quiet) {
    const shine = g.createLinearGradient(-L, -W, L * 0.4, W);
    shine.addColorStop(0, "#d3e4ec");
    shine.addColorStop(0.5, "#f8fbfd");
    shine.addColorStop(1, "#d9e8ef");
    g.fillStyle = shine;
    g.fillRect(-L, -W, L * 2, W * 2);
    // Skate marks, always the same.
    g.globalAlpha = 0.08;
    for (let i = 0; i < 700; i++) {
      const x = ((i * 87.123) % 200) - 100,
        y = ((i * 31.71) % 85) - 42.5;
      line(g, x, y, x + 4 * Math.sin(i), y + 3 * Math.cos(i * 1.7), "#5d7f92", 0.07);
    }
    g.globalAlpha = 1;
  }
  const alpha = quiet ? "88" : "";
  if (club && !quiet) {
    dot(g, 0, 0, 15, "#ffffff99");
    if (logo?.naturalWidth) {
      // Keep opaque corners inside the centre circle without enlarging wide marks.
      const k = Math.min(
        24 / Math.max(logo.naturalWidth, logo.naturalHeight),
        28 / Math.hypot(logo.naturalWidth, logo.naturalHeight),
      );
      g.globalAlpha = 0.9;
      g.imageSmoothingQuality = "high";
      g.drawImage(
        logo,
        (-logo.naturalWidth * k) / 2,
        (-logo.naturalHeight * k) / 2,
        logo.naturalWidth * k,
        logo.naturalHeight * k,
      );
      g.globalAlpha = 1;
    }
    g.fillStyle = club.field;
    g.font = '800 11px "Chayka Narrow", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.globalAlpha = 0.85;
    if (!logo?.naturalWidth) g.fillText(club.short, 0, 0.6);
    g.globalAlpha = 1;
  }
  line(g, 0, -W, 0, W, red + alpha, 1);
  if (!quiet) for (let y = -W; y < W; y += 2) line(g, 0, y, 0, y + 0.8, "#fff", 0.45);
  circle(g, 0, 0, 15, blue + alpha);
  dot(g, 0, 0, 0.5, blue);
  for (const s of [-1, 1]) {
    line(g, s * blueLine, -W, s * blueLine, W, blue + alpha, 1);
    line(g, s * goalLine, -W, s * goalLine, W, red + alpha);
    // Crease
    g.beginPath();
    g.moveTo(s * goalLine, -4);
    g.lineTo(s * (goalLine - 4.5), -4);
    g.arc(s * goalLine, 0, 6, s > 0 ? Math.PI + 0.73 : -0.73, s > 0 ? Math.PI - 0.73 : 0.73, s > 0);
    g.lineTo(s * goalLine, 4);
    g.closePath();
    g.fillStyle = quiet ? "#2f6fb033" : "#9fd0e8";
    g.fill();
    g.strokeStyle = red + alpha;
    g.lineWidth = 1 / 6;
    g.stroke();
    // Net
    g.fillStyle = quiet ? "#ffffff18" : "#ffffffcc";
    g.beginPath();
    g.roundRect(s > 0 ? goalLine : -goalLine - 3.4, -3.4, 3.4, 6.8, 1);
    g.fill();
    g.strokeStyle = red;
    g.lineWidth = 0.35;
    g.stroke();
    // Behind-the-net area
    line(g, s * goalLine, -11, s * L, -14, red + alpha);
    line(g, s * goalLine, 11, s * L, 14, red + alpha);
    for (const t of [-1, 1]) {
      const x = s * 69,
        y = t * 22;
      circle(g, x, y, 15, red + alpha);
      dot(g, x, y, 1, red + alpha);
      dot(g, s * 20, y, 1, red + alpha);
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          line(g, x + a * 2, y + b * 0.75, x + a * 6, y + b * 0.75, red + alpha);
          line(g, x + a * 2, y + b * 0.75, x + a * 2, y + b * 3.75, red + alpha);
        }
        line(g, x + a * 2.9, y + t * 15, x + a * 2.9, y + t * 17, red + alpha);
        line(g, x + a * 2.9, y - t * 15, x + a * 2.9, y - t * 17, red + alpha);
      }
    }
  }
  g.restore();
}
/** The players' benches and the penalty boxes, on the sides the engine uses */
function drawBenches(g: G, clubs: { field: string; trim: string }[]) {
  const { halfWidth: W } = RINK;
  clubs.forEach((c, i) => {
    const s = i ? 1 : -1;
    for (const [x, w, y] of [
      [s > 0 ? 4 : -32, 28, -W - 4.4],
      [s > 0 ? 3 : -11, 8, W + 1.8],
    ]) {
      g.beginPath();
      g.roundRect(x, y, w, 2.6, 0.6);
      g.fillStyle = c.field;
      g.fill();
      g.strokeStyle = c.trim;
      g.lineWidth = 0.3;
      g.stroke();
    }
    // The door
    line(g, s * 14, -W - 0.5, s * 22, -W - 0.5, c.field, 1);
  });
}
export function iceImage(
  club: Parameters<typeof drawIce>[1],
  benches: { field: string; trim: string }[] = [],
  logo?: HTMLImageElement,
) {
  const c = document.createElement("canvas");
  c.width = (RINK.halfLength + MARGIN) * 2 * DETAIL;
  c.height = (RINK.halfWidth + MARGIN) * 2 * DETAIL;
  const g = c.getContext("2d")!;
  g.scale(DETAIL, DETAIL);
  g.translate(RINK.halfLength + MARGIN, RINK.halfWidth + MARGIN);
  drawIce(g, club, false, logo);
  drawBenches(g, benches);
  return c;
}
