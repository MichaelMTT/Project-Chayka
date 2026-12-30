import { legacySlot } from "./careerIdentity.mts";
import { clubTradeReports } from "./clubHistory.mts";
import { validGM } from "./managers.mts";
import type { League } from "./types.mts";

// Voluntary camp appointments may be persisted. A dismissal is still preview-only.
// A null appointment records dismissal. The event order disambiguates same-day changes.
type Appointment = Readonly<{ id: string; date: string; clubId: string | null }>;
export type Employment = Readonly<{
  version: 1;
  careerId: string;
  gmId: string;
  appointments: readonly Appointment[];
}>;

export type JobScope = Readonly<{
  careerId: string;
  gmId: string;
  clubId: string | null;
  revision: number;
  appointmentId: string;
}>;

type Decision = Readonly<
  {
    id: string;
    scope: JobScope;
    issued: string;
  } & ({ kind: "offer"; clubId: string; expires: string } | { kind: "dismissal"; clubId: string })
>;

function date(value: string) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

const club = (l: League, id: string) => typeof id === "string" && l.clubs.some((c) => c.id === id);
const key = (id: string) => typeof id === "string" && !!id.trim();

/** Require a checked parent league and a trusted appointment record. Never infer a
 * job from l.user, an old report, a roster, or the active launch-menu profile. */
export function jobScope(l: League, jobs: Employment): JobScope | null {
  if (
    !jobs ||
    (l.employment !== undefined && (l.employment?.version !== 1 || l.employment.jobs !== jobs)) ||
    jobs.version !== 1 ||
    !Array.isArray(jobs.appointments) ||
    !jobs.appointments.length ||
    !date(l.date) ||
    l.level ||
    l.coach ||
    !validGM(l.gm) ||
    legacySlot(l.id) ||
    jobs.careerId !== l.id ||
    jobs.gmId !== l.gm.id
  )
    return null;
  const used = new Set<string>();
  let since = "";
  let active: string | null = null;
  for (const job of jobs.appointments) {
    if (
      !job ||
      !key(job.id) ||
      used.has(job.id) ||
      !date(job.date) ||
      job.date < since ||
      job.date > l.date ||
      job.clubId === active ||
      (job.clubId !== null && !club(l, job.clubId))
    )
      return null;
    used.add(job.id);
    since = job.date;
    active = job.clubId;
  }
  // League.user has no unemployed representation today. No controls while vacant.
  if (active !== null && active !== l.user) return null;
  return {
    careerId: l.id,
    gmId: l.gm.id,
    clubId: active,
    revision: jobs.appointments.length,
    appointmentId: jobs.appointments.at(-1)!.id,
  };
}

function matches(scope: JobScope | null, request: JobScope) {
  return (
    !!scope &&
    !!request &&
    scope.careerId === request.careerId &&
    scope.gmId === request.gmId &&
    scope.clubId === request.clubId &&
    scope.revision === request.revision &&
    scope.appointmentId === request.appointmentId
  );
}

/** Necessary club boundary only. #155 permissions and individual action rules still apply. */
export function holdsPost(l: League, jobs: Employment, request: JobScope, target: string) {
  const scope = jobScope(l, jobs);
  return scope?.clubId != null && scope.clubId === target && matches(scope, request);
}

export function privateTradeReports(l: League, jobs: Employment, request: JobScope) {
  return holdsPost(l, jobs, request, l.user) ? structuredClone(clubTradeReports(l)) : [];
}

/** Preview only. The future owner system must supply its current, outstanding
 * decision independently of the GM's acceptance. It owns vacancies and dismissal
 * criteria. Neither a caller-selected destination nor a low trust value is an offer. */
export function planEmployment(
  l: League,
  jobs: Employment,
  decision: Decision,
  acceptedOfferId?: string,
): Employment | null {
  const scope = jobScope(l, jobs);
  if (
    !scope ||
    !decision ||
    !matches(scope, decision.scope) ||
    !key(decision.id) ||
    jobs.appointments.some((j) => j.id === decision.id) ||
    !club(l, decision.clubId) ||
    !date(decision.issued) ||
    decision.issued < jobs.appointments.at(-1)!.date ||
    decision.issued > l.date
  )
    return null;
  let next: string | null;
  if (decision.kind === "offer") {
    if (
      acceptedOfferId !== decision.id ||
      decision.clubId === scope.clubId ||
      !date(decision.expires) ||
      decision.expires < l.date
    )
      return null;
    next = decision.clubId;
  } else if (decision.kind === "dismissal") {
    if (
      acceptedOfferId !== undefined ||
      decision.clubId !== scope.clubId ||
      decision.issued !== l.date
    )
      return null;
    next = null;
  } else return null;
  return {
    version: 1,
    careerId: l.id,
    gmId: scope.gmId,
    appointments: [
      ...jobs.appointments.map(({ id, date, clubId }) => ({ id, date, clubId })),
      { id: decision.id, date: l.date, clubId: next },
    ],
  };
}
