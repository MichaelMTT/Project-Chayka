import type { MatchReport } from "../engine/contract.mts";
import { ageOf, clamp, daysBetween, group, healthy } from "./core.mts";
import type { League, Player, Ratings } from "./types.mts";

/** An assignment survives time with the affiliate, but ends when the mentor leaves. */
export function assignedMentor(l: League, id: string | undefined) {
  const mentor = id === undefined ? undefined : l.players[id];
  return mentor?.clubId === l.user && mentor.status !== "retired" ? mentor : undefined;
}

export function activeMentor(l: League, p: Player) {
  if (p.clubId !== l.user || p.status !== "club" || p.plan?.clubId !== l.user) return undefined;
  const mentor = assignedMentor(l, p.plan.mentor);
  return mentor?.status === "club" ? mentor : undefined;
}

export const mentorGames = 20;
export type MentorPractice = { date: string; games: number };

const mentorRole = (p: Player) =>
  group(p.position) === "D" ? "D" : p.position === "G" ? "G" : "F";
const sharesDrills = (p: Player, mentor: Player) =>
  p.id !== mentor.id && p.position !== "G" && mentorRole(p) === mentorRole(mentor);

const ready = (l: League, p: Player) => healthy(l, p) && !p.suspension;

function recentPractice(practice: MentorPractice | undefined, today: string) {
  if (!practice || practice.date > today) return 0;
  const days = daysBetween(practice.date, today);
  // Long gaps let some of the repetitions go stale, regardless of why the pair stopped.
  return Math.max(0, practice.games - Math.floor(Math.max(0, days - 45) / 6));
}

/** Only retain shared main-club appearances, at most once per game day. */
export function watchMentor(l: League, p: Player, report: MatchReport) {
  const mentor = activeMentor(l, p),
    plan = p.plan;
  if (!mentor || !plan || !sharesDrills(p, mentor) || plan.mentorPractice?.date === l.date) return;
  const together = [p, mentor].every((q) => {
    const toi = report.final.players[q.id]?.toi;
    return (
      toi !== undefined &&
      Number.isFinite(toi) &&
      toi > 0 &&
      ready(l, q) &&
      !report.injuries.some((x) => x.player === q.id) &&
      !report.suspensions?.some((x) => x.player === q.id)
    );
  });
  if (together)
    plan.mentorPractice = {
      date: l.date,
      games: Math.min(mentorGames, recentPractice(plan.mentorPractice, l.date) + 1),
    };
}

/** Scale the existing single-skill allocation, leaving the amount of growth to the normal model. */
export function mentorLean(l: League, p: Player, mentor: Player, focusMatches: boolean) {
  if (!sharesDrills(p, mentor)) return 1;
  const practice = recentPractice(p.plan?.mentorPractice, l.date);
  if (!practice || !ready(l, p) || !ready(l, mentor)) return 1.4;
  const played = mentor.career.reduce(
    (games, row) => games + (row.playoffs ? 0 : (row.gp ?? 0)),
    l.stats[mentor.id]?.gp ?? 0,
  );
  const experience = 0.65 + 0.35 * clamp(played / 246, 0, 1);
  const age = 0.65 + 0.35 * clamp((25 - ageOf(l, p)) / 6, 0, 1);
  const samePosition = group(p.position) === group(mentor.position);
  const role = samePosition ? 1 : 0.8;
  // Teaching quality already affects total growth; a common drill affects only its direction.
  const focus = focusMatches ? 1 : p.focus === "Balanced" ? 0.8 : 0.6;
  return 1.4 + 0.2 * (practice / mentorGames) * experience * age * role * focus;
}

export type MentorSkill = Exclude<keyof Ratings, "goaltending">;
export const mentorSkillNames: Record<MentorSkill, string> = {
  skating: "Skating",
  shooting: "Shooting",
  passing: "Passing",
  puck: "Puck control",
  defence: "Defence",
  physical: "Strength",
  faceoffs: "Faceoffs",
};

const skills = Object.keys(mentorSkillNames) as MentorSkill[];

export function mentorSkill(p: Player, mentor: Player): MentorSkill | undefined {
  if (p.position === "G") return undefined;
  const bothCentres = p.position === "C" && mentor.position === "C";
  // Subtracting the same personal average from each rating leaves their order intact.
  return skills.reduce((best, skill) =>
    (skill !== "faceoffs" || bothCentres) && mentor.ratings[skill] > mentor.ratings[best]
      ? skill
      : best,
  );
}
