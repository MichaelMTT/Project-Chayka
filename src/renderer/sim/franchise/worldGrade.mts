import { hash } from "./affiliate.mts";
import { clamp } from "./core.mts";
// Design priors on the same display scale as imported NHL players. These
// are neither ceilings nor scoring translations. Sim games allocate chances
// equally by position, so synthetic production cannot measure talent.
const centers: Record<string, number> = {
  SHL: 74,
  "National League": 74,
  Liiga: 72,
  "Extraliga ledniho hokeje": 72,
  DEL: 71,
  ECHL: 68,
  HockeyAllsvenskan: 68,
  "ICE Hockey League": 68,
  Mestis: 63,
  NCAA: 63,
  OHL: 60,
  WHL: 60,
  QMJHL: 60,
  USHL: 57,
};
export function worldGrade(
  league: string,
  id: string,
  position: string,
  age: number | null,
  known?: number,
  role: "regular" | "first round" = "regular",
) {
  const center = centers[league];
  if (
    !Number.isFinite(center) ||
    !id ||
    !age ||
    age < 15 ||
    age > 50 ||
    !["F", "D", "G", "C", "LW", "RW", "LD", "RD"].includes(position)
  )
    return;
  const junior = center <= 60,
    college = league === "NCAA";
  const goalie = position === "G",
    defender = position.endsWith("D");
  const mature = junior ? 19 : college ? 21 : goalie ? 26 : defender ? 24 : 23;
  const ageEffect =
    clamp((age - mature) * (junior ? 1.8 : college ? 1.1 : 0.65), -5, 0) -
    Math.max(0, age - (goalie ? 34 : 32)) * 0.85;
  const draw = (n: number) => hash(id + "/" + n + "/grade") / 4294967296;
  const spread = (draw(1) + draw(2) + draw(3) - 1.5) * (junior || college ? 10 : 8);
  const nhl =
    known ??
    Math.round(clamp(center + ageEffect + spread + (role === "first round" ? 10 : 0), 35, 96));
  // Group league-relative grades into bands. Do not invert the visible
  // number into the actual NHL grade, even for an unscouted top prospect.
  const local = Math.round(clamp(80 + 1.65 * (nhl - center) + (draw(4) - 0.5) * 6, 40, 98));
  const mid = Math.round((nhl + (draw(5) - 0.5) * 6) / 5) * 5;
  const radius = known !== undefined ? 5 : goalie ? 9 : 7;
  return {
    nhl,
    local,
    range: Math.max(1, mid - radius) + "–" + Math.min(99, mid + radius),
    estimated: known === undefined,
  };
}
