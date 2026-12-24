/** Frozen: Blue Line Live 0.2.0, kept so games recorded on it replay. Do not edit. */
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
export function random(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
