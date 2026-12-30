import { seasonDates } from "./create.mts";
import { jobScope, type Employment } from "./employment.mts";
import type { League } from "./types.mts";

export type CareerTenure = Readonly<{ clubId: string; fromSeason: number }>;

type TenuredLeague = League & {
  employment?: { jobs: Employment; starts: readonly number[] };
};

export const earliestCreditSeason = (l: League) =>
  l.history.reduce((year, h) => Math.min(year, h.year), l.config.startYear);

export function tenureAt(tenures: readonly CareerTenure[], season: number) {
  for (let i = tenures.length - 1; i >= 0; i--)
    if (tenures[i].fromSeason <= season) return tenures[i];
  return undefined;
}

/** Undefined preserves single-club careers. Null means the saved timeline cannot support credit. */
export function careerTenures(l: TenuredLeague): CareerTenure[] | null | undefined {
  const employment = l.employment;
  if (employment === undefined) return undefined;
  if (!employment || !Array.isArray(employment.starts) || !jobScope(l, employment.jobs))
    return null;
  const { jobs, starts } = employment;
  if (starts.length !== jobs.appointments.length || starts[0] !== earliestCreditSeason(l))
    return null;
  const tenures: CareerTenure[] = [];
  for (const [i, job] of jobs.appointments.entries()) {
    const year = starts[i];
    if (
      !job.clubId ||
      !Number.isSafeInteger(year) ||
      year > l.season ||
      (i > 0 && year <= starts[i - 1]) ||
      job.date !== (i === 0 ? seasonDates(year).open : seasonDates(year - 1).camp)
    )
      return null;
    tenures.push({ clubId: job.clubId, fromSeason: year });
  }
  return tenures;
}
