/** Blue Line's original, standalone hockey model. No native-save offsets or game APIs. */
export type Position = "C" | "LW" | "RW" | "LD" | "RD" | "G";
export type Tactic = "Balanced" | "Pressure" | "Counter";
export type Club = { id: string; name: string; short: string; color: string };
export type Skater = {
  id: string;
  clubId: string;
  name: string;
  position: Position;
  age: number;
  offense: number;
  defense: number;
  skating: number;
  salary: number;
  years: number;
};
export type Fixture = { id: string; day: number; home: string; away: string };
export type MatchResult = {
  tactics?: [Tactic, Tactic];
  fixtureId: string;
  home: number;
  away: number;
  homeShots: number;
  awayShots: number;
  finish: "REG" | "OT" | "SO";
  goals: { playerId: string; clubId: string; time: number }[];
};
export type Career = {
  schema: 1;
  seed: number;
  controlled: string;
  clubs: Club[];
  players: Skater[];
  fixtures: Fixture[];
  results: MatchResult[];
  tactics: Record<string, Tactic>;
};
export type TeamRecord = {
  clubId: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  gf: number;
  ga: number;
};
export type Frame = {
  time: number;
  period: number;
  remaining: number;
  home: number;
  away: number;
  homeShots: number;
  awayShots: number;
  side: "home" | "away";
  phase: "neutral" | "attack" | "shot" | "goal" | "save" | "final";
  shooter?: string;
  x: number;
  y: number;
  text: string;
};
export type Match = { frames: Frame[]; result: MatchResult };
const positions: Position[] = [
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "LD",
  "RD",
  "LD",
  "RD",
  "LD",
  "RD",
  "G",
  "G",
];
const clubs: Club[] = [
  { id: "nor", name: "Northport Aurora", short: "NOR", color: "#1679b7" },
  { id: "har", name: "Harbour Wolves", short: "HAR", color: "#620e43" },
  { id: "ced", name: "Cedar Valley Stags", short: "CED", color: "#246d50" },
  { id: "ash", name: "Ashford Comets", short: "ASH", color: "#ac4513" },
  { id: "lak", name: "Lakehaven Frost", short: "LAK", color: "#5949b5" },
  { id: "rid", name: "Ridge City Forge", short: "RID", color: "#b33136" },
];
const first = [
  "Alex",
  "Jamie",
  "Morgan",
  "Casey",
  "Avery",
  "Jordan",
  "Riley",
  "Drew",
  "Cameron",
  "Quinn",
  "Taylor",
  "Blake",
];
const last = [
  "Harrow",
  "North",
  "Vale",
  "Briar",
  "Keene",
  "Rowan",
  "Pike",
  "Reed",
  "Mercer",
  "Finch",
  "Hayes",
  "Marlow",
  "Alder",
  "Stone",
  "Wells",
  "Frost",
  "Shaw",
  "Linden",
  "Hart",
  "Holt",
];
export function random(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1);
export const overall = (p: Skater) => Math.round((p.offense + p.defense + p.skating) / 3);
export function makeSchedule(ids: string[]): Fixture[] {
  if (ids.length < 2 || new Set(ids).size !== ids.length)
    throw Error("Use at least two unique clubs.");
  const ring: (string | null)[] = [...ids];
  if (ring.length % 2) ring.push(null);
  const rounds: Fixture[] = [];
  const count = ring.length - 1;
  for (let day = 0; day < count; day++) {
    for (let i = 0; i < ring.length / 2; i++) {
      const a = ring[i],
        b = ring[ring.length - 1 - i];
      if (!a || !b) continue;
      const [home, away] = (day + i) % 2 ? [b, a] : [a, b];
      rounds.push({ id: day + ":" + home + ":" + away, day: day + 1, home, away });
      rounds.push({
        id: day + count + ":" + away + ":" + home,
        day: day + count + 1,
        home: away,
        away: home,
      });
    }
    ring.splice(1, 0, ring.pop()!);
  }
  return rounds.sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}
export function newCareer(controlled: string, seed = 20261224): Career {
  if (!clubs.some((c) => c.id === controlled)) throw Error("Choose a club.");
  const rng = random(seed);
  const players = clubs.flatMap((club, ci) =>
    positions.map((position, i): Skater => {
      const rating = 65 + Math.floor(rng() * 24) + (ci % 3);
      return {
        id: club.id + "-" + (i + 1),
        clubId: club.id,
        name: first[(i + ci * 3) % first.length] + " " + last[(i + ci * 7) % last.length],
        position,
        age: 19 + Math.floor(rng() * 17),
        offense: clamp(rating + Math.floor(rng() * 11) - 5, 45, 99),
        defense: clamp(rating + Math.floor(rng() * 11) - 5, 45, 99),
        skating: clamp(rating + Math.floor(rng() * 11) - 5, 45, 99),
        salary: Math.round((0.65 + Math.pow((rating - 55) / 35, 2) * 6) * 100) * 10000,
        years: 1 + Math.floor(rng() * 5),
      };
    }),
  );
  return {
    schema: 1,
    seed,
    controlled,
    clubs: clubs.map((c) => ({ ...c })),
    players,
    fixtures: makeSchedule(clubs.map((c) => c.id)),
    results: [],
    tactics: Object.fromEntries(clubs.map((c) => [c.id, "Balanced"])),
  };
}
export const availableClubs = () => clubs.map((c) => ({ ...c }));
export function nextDay(c: Career) {
  const played = new Set(c.results.map((r) => r.fixtureId));
  return c.fixtures.filter((f) => !played.has(f.id))[0]?.day ?? null;
}
export function standings(c: Career): TeamRecord[] {
  const map = new Map(
    c.clubs.map((t) => [t.id, { clubId: t.id, gp: 0, w: 0, l: 0, otl: 0, pts: 0, gf: 0, ga: 0 }]),
  );
  const fixtures = new Map(c.fixtures.map((f) => [f.id, f]));
  for (const r of c.results) {
    const f = fixtures.get(r.fixtureId)!;
    const h = map.get(f.home)!,
      a = map.get(f.away)!;
    h.gp++;
    a.gp++;
    const hg = r.home - Number(r.finish === "SO" && r.home > r.away),
      ag = r.away - Number(r.finish === "SO" && r.away > r.home);
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    const win = r.home > r.away ? h : a,
      lose = win === h ? a : h;
    win.w++;
    win.pts += 2;
    if (r.finish === "REG") lose.l++;
    else {
      lose.otl++;
      lose.pts++;
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      b.pts - a.pts || b.w - a.w || b.gf - b.ga - (a.gf - a.ga) || a.clubId.localeCompare(b.clubId),
  );
}
export function unitAt(time: number, period: number) {
  const shift = Math.floor(Math.max(0, time) / 50),
    f = (shift % 4) * 3,
    d = 12 + (shift % 3) * 2;
  return period === 4 ? [f, f + 1, d] : [f, f + 1, f + 2, d, d + 1];
}
export function simulate(c: Career, f: Fixture): Match {
  if (
    !c.fixtures.some(
      (x) => x.id === f.id && x.home === f.home && x.away === f.away && x.day === f.day,
    )
  )
    throw Error("Game not found on the schedule.");
  const rng = random(c.seed ^ hash(f.id));
  const teams = [f.home, f.away].map((id) => {
    const roster = c.players.filter((p) => p.clubId === id);
    const skaters = roster.filter((p) => p.position !== "G");
    const goalies = roster.filter((p) => p.position === "G");
    return {
      id,
      skaters,
      offense: avg(skaters.map((p) => p.offense)),
      defense: avg(skaters.map((p) => p.defense)),
      goalie: Math.max(...goalies.map((p) => p.defense)),
      tactic: c.tactics[id] ?? "Balanced",
    };
  });
  const r: MatchResult = {
    tactics: [c.tactics[f.home], c.tactics[f.away]],
    fixtureId: f.id,
    home: 0,
    away: 0,
    homeShots: 0,
    awayShots: 0,
    finish: "REG",
    goals: [],
  };
  const frames: Frame[] = [];
  let possession = rng() < 0.5 ? 0 : 1;
  const frame = (
    time: number,
    period: number,
    remaining: number,
    phase: Frame["phase"],
    x: number,
    y: number,
    text: string,
  ) =>
    frames.push({
      time,
      period,
      remaining,
      home: r.home,
      away: r.away,
      homeShots: r.homeShots,
      awayShots: r.awayShots,
      side: possession === 0 ? "home" : "away",
      phase,
      x,
      y,
      text,
    });
  frame(0, 1, 1200, "neutral", 50, 50, "Opening faceoff");
  const play = (period: number, duration: number, start: number) => {
    for (let elapsed = 10; elapsed <= duration; elapsed += 10) {
      const time = start + elapsed;
      if (rng() < 0.34) possession = 1 - possession;
      const team = teams[possession],
        opp = teams[1 - possession];
      const dir = possession === 0 ? 1 : -1;
      const attack = clamp(
        0.54 +
          (team.offense - opp.defense) / 100 +
          (team.tactic === "Pressure" ? 0.08 : team.tactic === "Counter" ? -0.03 : 0),
        0.25,
        0.8,
      );
      const zone = rng() < attack;
      let shooter: Skater | undefined;
      let phase: Frame["phase"] = zone ? "attack" : "neutral";
      let x = 50 + dir * (zone ? 15 + rng() * 25 : rng() * 12),
        y = 25 + rng() * 50;
      let text = zone ? "Offensive zone possession" : "Neutral zone transition";
      const shotChance = clamp(
        0.29 + (team.offense - opp.defense) / 160 + (team.tactic === "Pressure" ? 0.045 : 0),
        0.12,
        0.5,
      );
      if (zone && rng() < shotChance) {
        if (possession === 0) r.homeShots++;
        else r.awayShots++;
        const unit = unitAt(time - 1, period);
        const candidates = unit.map((i) => team.skaters[i]);
        shooter = candidates[Math.floor(rng() * candidates.length)];
        const scorer = shooter;
        const chance = clamp(
          0.095 +
            (scorer.offense - opp.goalie) / 220 +
            (opp.tactic === "Pressure" ? 0.012 : 0) +
            (team.tactic === "Counter" ? 0.014 : 0),
          0.045,
          0.22,
        );
        x = 50 + dir * 43;
        y = 46 + rng() * 8;
        if (rng() < chance) {
          if (possession === 0) r.home++;
          else r.away++;
          r.goals.push({ playerId: scorer.id, clubId: team.id, time });
          phase = "goal";
          text = scorer.name + " scores!";
        } else {
          phase = "save";
          text = "Save on " + scorer.name;
        }
      }
      frame(time, period, duration - elapsed, phase, x, y, text);
      if (shooter) frames.at(-1)!.shooter = shooter.id;
      if (phase === "goal") {
        if (period === 4) return true;
        possession = 1 - possession;
      }
    }
    return false;
  };
  for (let p = 1; p <= 3; p++) play(p, 1200, (p - 1) * 1200);
  if (r.home === r.away) {
    r.finish = "OT";
    frame(3600, 4, 300, "neutral", 50, 50, "Overtime faceoff");
    if (!play(4, 300, 3600)) {
      r.finish = "SO";
      // A shootout adds a deciding goal to the game score, not player goals or shots.
      possession =
        rng() < clamp(0.5 + (teams[0].offense - teams[1].offense) / 160, 0.3, 0.7) ? 0 : 1;
      if (possession === 0) r.home++;
      else r.away++;
      frame(3900, 5, 0, "goal", possession === 0 ? 94 : 6, 50, "Shootout winner");
    }
  }
  const last = frames.at(-1)!;
  frame(last.time, last.period, last.remaining, "final", 50, 50, "Final");
  return { frames, result: r };
}
export function commitResult(c: Career, f: Fixture, r: MatchResult): Career {
  if (c.results.some((x) => x.fixtureId === f.id))
    throw Error("This game has already been played.");
  if (
    f.day !== nextDay(c) ||
    !c.fixtures.some(
      (x) => x.id === f.id && x.home === f.home && x.away === f.away && x.day === f.day,
    )
  )
    throw Error("Play games in schedule order.");
  // The authoritative result must match the deterministic engine, not a client-edited scoreboard.
  if (JSON.stringify(simulate(c, f).result) !== JSON.stringify(r))
    throw Error("Result does not match the simulation.");
  return { ...c, results: [...c.results, r] };
}
export function replayMatch(c: Career, f: Fixture): Match | null {
  const result = c.results.find((r) => r.fixtureId === f.id);
  if (!result?.tactics) return null;
  const match = simulate(
    { ...c, tactics: { ...c.tactics, [f.home]: result.tactics[0], [f.away]: result.tactics[1] } },
    f,
  );
  return JSON.stringify(match.result) === JSON.stringify(result) ? match : null;
}
export function completeDay(c: Career): Career {
  const day = nextDay(c);
  let updated = c;
  for (const f of c.fixtures.filter(
    (f) => f.day === day && !c.results.some((r) => r.fixtureId === f.id),
  )) {
    updated = commitResult(updated, f, simulate(updated, f).result);
  }
  return updated;
}
export function setTactic(c: Career, tactic: Tactic): Career {
  if (!["Balanced", "Pressure", "Counter"].includes(tactic)) throw Error("Unknown tactic.");
  return { ...c, tactics: { ...c.tactics, [c.controlled]: tactic } };
}
export const careerKey = "blue-line-standalone-career-v1";
export function readCareer(raw: string | null): Career | null {
  if (!raw) return null;
  const c = JSON.parse(raw) as Career;
  if (
    c.schema !== 1 ||
    !Number.isInteger(c.seed) ||
    !c.clubs?.some((t) => t.id === c.controlled) ||
    !Array.isArray(c.players) ||
    !Array.isArray(c.fixtures) ||
    !Array.isArray(c.results) ||
    !c.tactics
  )
    throw Error("Unsupported standalone career.");
  // Current prototype has a fixed original league; refuse unrecognized or changed structural data.
  const expected = newCareer(c.controlled, c.seed);
  if (
    JSON.stringify(c.clubs) !== JSON.stringify(expected.clubs) ||
    JSON.stringify(c.players) !== JSON.stringify(expected.players) ||
    JSON.stringify(c.fixtures) !== JSON.stringify(expected.fixtures)
  )
    throw Error("Career league data is invalid.");
  if (c.clubs.some((t) => !["Balanced", "Pressure", "Counter"].includes(c.tactics[t.id])))
    throw Error("Invalid tactics.");
  const seen = new Set<string>();
  for (const r of c.results) {
    const f = c.fixtures.find((f) => f.id === r.fixtureId);
    if (
      !f ||
      seen.has(r.fixtureId) ||
      r.home === r.away ||
      !["REG", "OT", "SO"].includes(r.finish) ||
      ![r.home, r.away, r.homeShots, r.awayShots].every((n) => Number.isInteger(n) && n >= 0) ||
      !Array.isArray(r.goals) ||
      r.goals.some(
        (g) =>
          !c.players.some(
            (p) =>
              p.id === g.playerId &&
              p.clubId === g.clubId &&
              (g.clubId === f.home || g.clubId === f.away),
          ),
      )
    )
      throw Error("Invalid career results.");
    if (
      r.goals.filter((g) => g.clubId === f.home).length +
        (r.finish === "SO" && r.home > r.away ? 1 : 0) !==
        r.home ||
      r.goals.filter((g) => g.clubId === f.away).length +
        (r.finish === "SO" && r.away > r.home ? 1 : 0) !==
        r.away ||
      r.homeShots < r.goals.filter((g) => g.clubId === f.home).length ||
      r.awayShots < r.goals.filter((g) => g.clubId === f.away).length
    )
      throw Error("Inconsistent career result.");
    if (
      r.tactics !== undefined &&
      (!Array.isArray(r.tactics) ||
        r.tactics.length !== 2 ||
        r.tactics.some((t) => !["Balanced", "Counter", "Pressure"].includes(t)) ||
        !replayMatch(c, f))
    )
      throw Error("Invalid replay data.");
    seen.add(r.fixtureId);
  }
  return c;
}
