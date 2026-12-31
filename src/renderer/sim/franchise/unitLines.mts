import type { Lines } from "../engine/contract.mts";

export const shortUnits = {
  threeOnThree: { name: "3-on-3", spots: ["C", "W", "D"] },
  fourOnFour: { name: "4-on-4", spots: ["C", "W", "LD", "RD"] },
  powerPlayFour: { name: "4-on-3 power play", spots: ["Point", "Left", "Bumper", "Right"] },
  penaltyKillThree: { name: "Three-man penalty kill", spots: ["C", "LD", "RD"] },
} as const;
export const shortKeys = Object.keys(shortUnits) as (keyof typeof shortUnits)[];

/** Derive omitted units from today’s dressed lines. Never rewrite a recording. */
export function completeUnits(lines: Lines): Lines {
  if (shortKeys.every((key) => lines[key])) return lines;
  const pair = [0, 1].map((row) => {
    const [wing, centre] = lines.forwards[row];
    return [centre, wing, ...lines.defence[row]];
  });
  return {
    ...lines,
    threeOnThree: lines.threeOnThree ?? pair.map((row) => row.slice(0, 3)),
    fourOnFour: lines.fourOnFour ?? pair,
    powerPlayFour: lines.powerPlayFour ?? lines.powerPlay.map((row) => row.slice(0, 4)),
    penaltyKillThree: lines.penaltyKillThree ?? pair.map(([centre, , ld, rd]) => [centre, ld, rd]),
  };
}

/** Additional jobs of a dressed skater, including the extra attacker. */
export function deployments(lines: Lines) {
  return [
    ...lines.powerPlay,
    ...lines.penaltyKill,
    ...shortKeys.flatMap((key) => lines[key] ?? []),
    ...(lines.extra ? [lines.extra] : []),
  ];
}
