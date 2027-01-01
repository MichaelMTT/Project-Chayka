import { clamp, daysBetween } from "./core.mts";
import { lookDays } from "./scoutViews.mts";
import type { League, Player } from "./types.mts";

type Sample = NonNullable<League["scouting"]["proSamples"]>[string];
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function proSample(l: League, p: Player): Sample | null {
  const s = l.stats[p.id];
  if (
    l.level ||
    p.status !== "club" ||
    !p.contract ||
    p.clubId === l.user ||
    !s ||
    s.playoffs ||
    s.season !== l.season ||
    !count(s.gp) ||
    !s.gp ||
    !Number.isFinite(s.toi) ||
    !(s.toi > 0)
  )
    return null;
  const sample: Sample = { club: l.user, date: l.date, season: l.season, games: s.gp };
  if (p.position === "G") {
    if (count(s.sa) && s.sa && count(s.ga) && s.ga <= s.sa) sample.saves = [s.sa - s.ga, s.sa];
  } else {
    if (count(s.g) && count(s.sog) && s.sog && s.g <= s.sog) sample.shots = [s.g, s.sog];
    if (count(s.fow) && count(s.fol) && s.fow + s.fol > 0) sample.draws = [s.fow, s.fow + s.fol];
  }
  return sample;
}

// Role-specific scouting priors, not an inversion of player attributes.
// Goals per shot also reflect shot selection. Saves depend on team defence.
// Regress each observed rate toward the prior by one modest sample.
const rules = {
  shots: { name: "Shooting", mean: 0.11, center: 81, slope: 100, min: 40 },
  draws: { name: "Faceoffs", mean: 0.5, center: 79, slope: 115, min: 70 },
  saves: { name: "Goaltending", mean: 0.9, center: 84, slope: 155, min: 150 },
} as const;
export function attributeEvidence(l: League, p: Player) {
  const current = proSample(l, p);
  if (!current) return null;
  const view = l.scouting.views?.[p.id]?.["pro:public:" + l.user];
  const saved = l.scouting.proSamples?.[p.id];
  const age = saved ? daysBetween(saved.date, l.date) : Infinity;
  const reviewed =
    view &&
    saved &&
    saved.club === l.user &&
    saved.date === view[0] &&
    view[1] === saved.date &&
    saved.season === l.season &&
    saved.games <= current.games &&
    age >= 0 &&
    age < 2 * lookDays;
  const sample = reviewed ? saved : current;
  const keys: (keyof typeof rules)[] = p.position === "G" ? ["saves"] : ["shots", "draws"];
  const rows = keys.map((key) => {
    const { name, mean, center, slope, min } = rules[key];
    const pair = sample[key];
    if (!pair || pair[1] < min || sample.games < 5)
      return { name, label: "?", detail: "Too few recorded events" };
    const [success, n] = pair;
    const grade = Math.round(clamp(center + (slope * (success - mean * n)) / (n + min), 50, 97));
    const detail =
      success +
      " / " +
      n +
      (key === "draws" ? " draws won" : key === "shots" ? " shots scored" : " shots saved");
    const letter =
      grade >= 88 ? "A" : grade >= 80 ? "B" : grade >= 72 ? "C" : grade >= 64 ? "D" : "E";
    const skill = reviewed ? view[6] : 0;
    const repeat = reviewed && view[5] > 1 && saved.repeated?.includes(key) === true;
    if (n < 2 * min || sample.games < 10) return { name, label: letter, detail };
    if (
      reviewed &&
      age < lookDays &&
      n >= 4 * min &&
      sample.games >= 25 &&
      (skill >= 86 || (repeat && skill >= 76))
    )
      return { name, label: "~" + grade, detail };
    const half =
      12 -
      Math.min(3, Math.floor(n / (min * 2))) -
      (reviewed && age < lookDays ? Number(skill >= 60) + Number(skill >= 80) + Number(repeat) : 0);
    return { name, label: Math.max(30, grade - half) + "–" + Math.min(99, grade + half), detail };
  });
  return {
    rows,
    date: sample.date,
    games: sample.games,
    source: reviewed ? (age >= lookDays ? "Aging review" : "Scout review") : "Public results",
  };
}
