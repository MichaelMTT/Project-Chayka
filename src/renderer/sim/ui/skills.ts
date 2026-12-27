import type { Player } from "../franchise/types.mts";

export const skillNames = {
  skating: "Skating",
  shooting: "Shooting",
  passing: "Passing",
  puck: "Puck skills",
  defence: "Defence",
  physical: "Physical",
  faceoffs: "Faceoffs",
  goaltending: "Goaltending",
} as const;
export type Skill = keyof typeof skillNames;
/** The ratings that say something about this player */
export const skillsOf = (p: Player) =>
  (Object.keys(skillNames) as Skill[]).filter((k) =>
    p.position === "G" ? k === "goaltending" : k !== "goaltending",
  );
/** Six corners. Faceoffs are left to the list, because only centres need them. */
export const corners: Skill[] = ["skating", "shooting", "passing", "puck", "defence", "physical"];
