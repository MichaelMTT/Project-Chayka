import { ageOn, contractSeason, draftEntryStarts, available, roster } from "./core.mts";
import { autoLines, bestLines } from "./lines.mts";
import {
  callUp,
  trade,
  buyout,
  sign,
  canTalk,
  maxTerm,
  payroll,
  needsWaivers,
  rightsUntil,
} from "./market.mts";
import { projections } from "./projections.mts";
import { moveCap } from "./salaryCap.mts";
import { pickLocks } from "./draftInventory.mts";
import type { Deal, League } from "./types.mts";

export const paths = ["Low", "Base", "High"] as const;
export type Path = (typeof paths)[number];
export type Scenario =
  | { kind: "Recall" | "Buyout"; id: string }
  | { kind: "Trade"; deal: Deal }
  | { kind: "Extension"; id: string; salary: number; years: number };

export function previewPayrollMove(l: League, move: Scenario): League {
  if (move.kind === "Recall") return callUp(l, move.id);
  if (move.kind === "Buyout") return buyout(l, move.id);
  if (move.kind === "Trade") return trade(l, move.deal);
  if (move.kind !== "Extension") throw Error("Choose an extension.");
  const p = l.players[move.id];
  if (!p?.contract || p.clubId !== l.user)
    throw Error("Choose a player under contract with your club.");
  const problem = canTalk(l, p, l.user);
  if (problem) throw Error(problem);
  if (!Number.isInteger(move.years) || move.years < 1 || move.years > maxTerm(l, p, l.user))
    throw Error("Choose an eligible extension term.");
  if (
    !Number.isFinite(move.salary) ||
    move.salary < l.config.minimum ||
    move.salary > l.config.cap * 0.2
  )
    throw Error("The salary must be between the league minimum and 20% of the current cap.");
  const next = structuredClone(l);
  sign(next, next.players[move.id], next.user, { salary: move.salary, years: move.years }, true);
  return next;
}

function nextYear(l: League, year: number, path: Path) {
  const draft = l.phase === "Draft";
  if (!draft) {
    const config = l.config;
    const growth = config.capGrowth ?? 0;
    l.config = {
      ...config,
      capPath: "Steady",
      capGrowth: growth * { Low: 0, Base: 1, High: 2 }[path],
    };
    moveCap(l);
    l.config.capGrowth = config.capGrowth;
    l.config.capPath = config.capPath;
  }
  l.phase = "Regular season";
  l.season = year;
  l.date = `${year}-10-07`;
  l.waivers = [];
  l.hearings = [];
  l.sheets = [];
  l.dead = l.dead.filter((d) => --d.years > 0);
  for (const p of Object.values(l.players)) {
    p.injury = null;
    p.suspension = null;
    const c = p.contract;
    if (!c || draftEntryStarts(p, year)) continue;
    if (--c.years === 0) {
      if (c.next) {
        const { salary, years, clause, oneWay, minorSalary } = c.next;
        p.contract = {
          salary: Math.max(salary, l.config.minimum),
          years,
          clause,
          oneWay,
          minorSalary,
          entry: false,
        };
      } else {
        p.contract = null;
        p.status = p.clubId && ageOn(p.birth, `${year}-07-01`) < 27 ? "rights" : "free";
        if (p.status === "free") p.clubId = null;
      }
    } else {
      c.salary = Math.max(c.salary, l.config.minimum);
      if (c.retained) c.retained = c.retained.filter((r) => --r.years > 0);
    }
  }
}

export function payrollPlan(l: League, path: Path, move?: Scenario) {
  const simulated = structuredClone(move ? previewPayrollMove(l, move) : l);
  const first = contractSeason(l);
  const estimate = projections(l);
  const staffRange = (id: string) => estimate(l.players[id]);
  const locks = pickLocks(simulated);
  const rights = roster(simulated, l.user, "rights").map((p) => ({
    id: p.id,
    name: p.name,
    position: p.position,
    until: rightsUntil(l, p),
    range: staffRange(p.id).range,
    confidence: staffRange(p.id).confidence,
  }));
  for (const p of Object.values(simulated.players)) {
    if (
      p.clubId === l.user &&
      p.contract &&
      p.contract.years === 1 &&
      ageOn(p.birth, `${first + 1}-07-01`) < 27 &&
      !p.contract.next
    ) {
      // These players may need a qualifying offer when the running deal expires.
      rights.push({
        id: p.id,
        name: p.name,
        position: p.position,
        until: "Qualifying offer decision after this season",
        range: staffRange(p.id).range,
        confidence: staffRange(p.id).confidence,
      });
    }
  }
  const seasons = Array.from({ length: 5 }, (_, i) => {
    const year = first + i;
    if (i) nextYear(simulated, year, path);
    const active = roster(simulated, l.user).filter((p) => available(simulated, p));
    const lines = i
      ? autoLines(active)
      : bestLines(
          simulated,
          simulated.clubs.find((c) => c.id === l.user)!,
        );
    const names = (ids: string[]) => ids.map((id) => simulated.players[id].name).join(" / ");
    const g = active.filter((p) => p.position === "G").length;
    const d = active.filter((p) => p.position.endsWith("D")).length;
    const charges = payroll(simulated, l.user);
    return {
      year,
      cap: simulated.config.cap,
      ...charges,
      forwards: lines?.forwards.map(names) ?? [],
      defence: lines?.defence.map(names) ?? [],
      goalies:
        lines?.goalies.map((id) => simulated.players[id].name) ??
        active.filter((p) => p.position === "G").map((p) => p.name),
      vacancies: {
        forwards: Math.max(0, 12 - (active.length - g - d)),
        defence: Math.max(0, 6 - d),
        goalies: Math.max(0, 2 - g),
      },
      affiliate: roster(simulated, l.user, "minors").map((p) => ({
        id: p.id,
        name: p.name,
        position: p.position,
        waivers: needsWaivers(simulated, p),
        range: staffRange(p.id).range,
      })),
      picks: simulated.picks
        .filter((p) => p.owner === l.user && p.year === year + 1)
        .map((p) => ({ id: p.id, round: p.round, locked: locks.has(p.id) })),
    };
  });
  return { seasons, rights };
}
