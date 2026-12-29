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
