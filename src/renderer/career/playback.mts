import { unitAt, type Career, type Fixture, type Frame, type Match } from "./standalone.mts";
export type Point = { x: number; y: number };
export type Marker = Point & {
  id: string;
  name: string;
  no: number;
  home: boolean;
  goalie: boolean;
};
const bound = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
function tween(a: Point, b: Point, u: number) {
  return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) };
}
export function timeline(c: Career, f: Fixture, m: Match) {
  const clubs = [f.home, f.away].map((id) => c.players.filter((p) => p.clubId === id));
  const clips = m.frames.map((event, i) => {
    const so = event.period === 5,
      team = Number(event.side === "away");
    const reverse = event.period % 2 === 0;
    const sign = (team === 0 ? 1 : -1) * (reverse ? -1 : 1);
    const draw = i === 0 || event.text.includes("faceoff") || event.phase === "final";
    const shot = !!event.shooter || (so && !draw);
    const target = draw
      ? 50
      : shot
        ? 50 + sign * (so ? 32 : 23 + (i % 10))
        : reverse
          ? 100 - event.x
          : event.x;
    const lane = draw ? 50 : shot ? 28 + ((i * 17) % 45) : event.y;
    const players = clubs.flatMap((roster, t) => {
      const attacking = t === team,
        dir = (t === 0 ? 1 : -1) * (reverse ? -1 : 1);
      const unit = so ? (attacking ? [0] : []) : unitAt(event.time - 1, event.period);
      const ids =
        so && attacking ? unit : [...unit, roster[18].defense >= roster[19].defense ? 18 : 19];
      return ids.map((n, j): Marker => {
        const p = roster[n],
          goalie = n >= 18;
        let x = 50,
          y = 50;
        if (goalie) {
          x = 50 - dir * 42;
          y = bound(50 + (lane - 50) * 0.24, 45, 55);
        } else if (draw) {
          x = 50 - dir * [3, 9, 9, 20, 20][j];
          y = [50, 22, 78, 34, 66][j];
        } else {
          const spread = [0, -23, 23, -16, 16][j];
          const rush = attacking ? [0, -6, -8, -23, -26] : [8, 5, 6, 13, 14];
          x = target + sign * rush[j] + Math.sin(i * 0.67 + j * 3 + t) * 3;
          y = 50 + spread + (lane - 50) * (attacking ? 0.53 : 0.34) + Math.cos(i + j * 2 + t) * 5;
          if (attacking && (p.id === event.shooter || (!event.shooter && j === 0))) {
            x = target;
            y = lane;
          }
          if (!attacking) x = mix(x, 50 + sign * 40, 0.21);
        }
        return {
          x: bound(x, 7, 93),
          y: bound(y, 10, 90),
          id: p.id,
          no: n + 1,
          home: t === 0,
          name: p.name,
          goalie,
        };
      });
    });
    const own = players.filter((p) => p.home === (team === 0) && !p.goalie);
    const carrier = own.find((p) => p.id === event.shooter) ?? own[0];
    const passer = own.find((p) => p.id !== carrier?.id) ?? carrier;
    const puck = draw
      ? { x: 50, y: 50 }
      : shot
        ? { x: 50 + sign * (event.phase === "goal" ? 44 : 42), y: 49 + (i % 3) }
        : { x: carrier.x + sign * 1.6, y: carrier.y };
    return { event, players, carrier, passer, puck, shot, sign, draw };
  });
  // Give stoppages their own display time without changing the game clock.
  let end = 0;
  const spans = clips.map((clip, i) => {
    const start = end,
      prev = clips[i - 1]?.event;
    const reset =
      !!prev && (prev.phase === "goal" || (prev.remaining === 0 && clip.event.period !== 5));
    const duration =
      i === 0
        ? 0
        : clip.event.phase === "final"
          ? 1
          : clip.event.period === 5
            ? 10
            : Math.max(1, clip.event.time - prev.time);
    const hit = start + duration;
    end = hit + (clip.event.phase === "goal" ? 12 : clip.event.phase === "save" ? 2 : 0);
    return { ...clip, start, hit, end, reset };
  });
  return { spans, end };
}
export type Timeline = ReturnType<typeof timeline>;
export function sample(t: Timeline, time: number) {
  let lo = 0,
    hi = t.spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (t.spans[mid].end < time) lo = mid + 1;
    else hi = mid;
  }
  const i = lo;
  const b = t.spans[i],
    a = t.spans[Math.max(0, i - 1)];
  const u = bound((time - b.start) / (b.hit - b.start || 1), 0, 1),
    v = u * u * (3 - 2 * u);
  const done = time >= b.hit;
  const shown = done ? b.event : a.event;
  const period = b.event.period;
  const remaining =
    period === 5
      ? 0
      : Math.ceil(
          mix(
            a.event.period === period ? a.event.remaining : period === 4 ? 300 : 1200,
            b.event.remaining,
            u,
          ),
        );
  const players = b.players.map((p, j) => {
    const old =
      a.players.find((k) => k.id === p.id) ??
      a.players.filter((k) => k.home === p.home)[
        b.players.filter((k) => k.home === p.home).indexOf(p)
      ] ??
      p;
    const start =
      b.reset && b.event.phase !== "final"
        ? {
            x: p.goalie
              ? p.x
              : 50 - (p.home ? 1 : -1) * (period % 2 === 0 ? -1 : 1) * (4 + (j % 5) * 3),
            y: p.goalie ? 50 : [50, 22, 78, 34, 66][j % 5],
          }
        : old;
    const pos = tween(start, p, v);
    return {
      ...p,
      ...pos,
      y: bound(pos.y + Math.sin(u * Math.PI) * Math.sin(i * 2 + j) * 5, 9, 91),
    };
  });
  const owner = players.find((p) => p.id === b.carrier?.id);
  const pass = players.find((p) => p.id === b.passer?.id);
  let puck = b.puck;
  if (!done && owner && pass && !b.draw) {
    const from = b.reset || period === 5 ? { x: 50, y: 50 } : a.puck;
    const stick = { x: owner.x + b.sign * 1.6, y: owner.y };
    puck =
      u < 0.29
        ? tween(from, pass, u / 0.29)
        : u < 0.52
          ? tween(pass, stick, (u - 0.29) / 0.23)
          : b.shot && u > 0.81
            ? tween(stick, b.puck, (u - 0.81) / 0.19)
            : stick;
  }
  return {
    players,
    puck,
    owner,
    shown,
    period,
    remaining,
    index: done ? i : Math.max(0, i - 1),
    goal: done && b.event.phase === "goal",
    caption: done
      ? shown.text
      : b.draw
        ? b.event.text
        : period === 5
          ? "Shootout attempt"
          : u < 0.52
            ? "Puck movement"
            : (owner?.name ?? "") + " in possession",
  };
}
export type Mode = "Full game" | "Chances" | "Goals";
export function advance(t: Timeline, time: number, step: number, mode: Mode) {
  let next = Math.min(t.end, time + step);
  if (mode === "Full game") return next;
  const target = t.spans.find(
    (s) => s.end > next && (s.event.phase === "goal" || (mode === "Chances" && s.shot)),
  );
  return target ? Math.max(next, target.start) : t.end;
}
