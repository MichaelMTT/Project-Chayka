import { validOffers } from "./offers.mts";
import { legacySlot } from "./careerIdentity.mts";
import { seasonDates } from "./create.mts";
import { addDays } from "./core.mts";
import { jobScope, planEmployment, type Employment, type JobScope } from "./employment.mts";
import { validGM } from "./managers.mts";
import { officeOf } from "./office.mts";
import type { League, Office } from "./types.mts";

type Invitation = {
  kind: "offer";
  id: string;
  scope: JobScope;
  clubId: string;
  issued: string;
  expires: string;
};
type File = {
  clubId: string;
  office: Office;
  pastOffers?: League["pastOffers"];
  peaks?: League["scouting"]["peaks"];
  drafted?: League["scouting"]["drafted"];
};
export type EmploymentFile = {
  version: 1;
  jobs: Employment;
  starts: number[];
  files: File[];
  offer?: Invitation;
  declined?: number;
};

const appointmentId = (l: League, revision: number, season: number, clubId: string | null) =>
  [l.id, l.gm!.id, revision, season, clubId].join("/");
function original(l: League): EmploymentFile | undefined {
  if (l.level || l.coach || l.scenario || legacySlot(l.id) || !validGM(l.gm)) return;
  const start = Math.min(l.config.startYear, ...l.history.map((s) => s.year));
  const jobs: Employment = {
    version: 1,
    careerId: l.id,
    gmId: l.gm.id,
    appointments: [{ id: "initial-" + l.user, date: seasonDates(start).open, clubId: l.user }],
  };
  return { version: 1, jobs, starts: [start], files: [] };
}
const dateFor = (season: number) => addDays(seasonDates(season).camp, -1);
// One hiring rule for this prototype. Only the last-place owner after a missed
// postseason, inviting a GM who reached the final. No financial or ratings input.
function invitation(l: League, state: EmploymentFile): Invitation | undefined {
  const last = l.history[0],
    scope = jobScope(l, state.jobs);
  if (
    !scope?.clubId ||
    l.phase !== "Free agency" ||
    l.date !== dateFor(l.season) ||
    state.declined === l.season ||
    last?.year !== l.season ||
    ![last.champion, last.runnerUp].includes(l.user) ||
    !last.series?.length ||
    last.standings.length !== l.clubs.length ||
    new Set(last.standings.map((r) => r.clubId)).size !== l.clubs.length ||
    !l.clubs.every((c) => last.standings.some((r) => r.clubId === c.id && r.gp === l.config.games))
  )
    return;
  const clubId = last.standings.at(-1)!.clubId;
  if (
    clubId === l.user ||
    last.series.some((r) => r.clubs.includes(clubId)) ||
    !l.clubs.some((c) => c.id === clubId && c.plan === "Rebuilding")
  )
    return;
  return {
    kind: "offer",
    id: appointmentId(l, scope.revision, l.season, clubId),
    clubId,
    issued: l.date,
    expires: l.date,
    scope,
  };
}

export function validEmploymentFile(l: League) {
  const state = l.employment;
  if (state === undefined) return true;
  if (
    !state ||
    state.version !== 1 ||
    !jobScope(l, state.jobs)?.clubId ||
    l.scenario ||
    !Array.isArray(state.starts) ||
    !Array.isArray(state.files)
  )
    return false;
  const a = state.jobs.appointments;
  const initial = original(l);
  if (
    !initial ||
    state.starts.length !== a.length ||
    state.starts[0] !== initial.starts[0] ||
    state.starts.some(
      (year, i) =>
        !Number.isInteger(year) ||
        year > l.season ||
        !a[i].clubId ||
        a[i].id !== (i ? appointmentId(l, i, year - 1, a[i].clubId) : "initial-" + a[i].clubId) ||
        (i > 0 && year <= state.starts[i - 1]) ||
        a[i].date !== (i ? seasonDates(year - 1).camp : seasonDates(year).open),
    )
  )
    return false;
  const archived = new Set(a.map((t) => t.clubId));
  archived.delete(l.user);
  if (
    state.files.length !== archived.size ||
    !state.files.every(
      (f) =>
        f &&
        archived.delete(f.clubId) &&
        !!f.office?.book &&
        (f.pastOffers === undefined || validOffers(f.pastOffers, l.date)) &&
        Array.isArray(f.office.reviews) &&
        Array.isArray(f.office.past),
    )
  )
    return false;
  if (
    state.declined !== undefined &&
    (!Number.isInteger(state.declined) || state.declined > l.season)
  )
    return false;
  const offer = state.offer;
  if (offer === undefined) return true;
  if (
    !offer ||
    offer.kind !== "offer" ||
    !offer.scope ||
    !offer.clubId ||
    typeof offer.issued !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(offer.issued) ||
    offer.issued > l.date ||
    offer.id !==
      appointmentId(l, offer.scope.revision, Number(offer.issued.slice(0, 4)) - 1, offer.clubId) ||
    offer.expires !== offer.issued ||
    offer.issued !== dateFor(Number(offer.issued.slice(0, 4)) - 1)
  )
    return false;
  return !!planEmployment({ ...l, date: offer.issued }, state.jobs, offer, offer.id);
}

// Opt-in entry point only. A caller cannot nominate a club or trigger a dismissal.
export function issueInvitation(l: League): League {
  if (!validEmploymentFile(l)) return l;
  const state = l.employment ?? original(l);
  if (!state) return l;
  const offer = invitation(l, state);
  if (!offer || state.offer?.id === offer.id) return l;
  return { ...l, employment: { ...state, offer } };
}
export function declineInvitation(l: League, id: string): League {
  const state = l.employment;
  if (
    !state?.offer ||
    !validEmploymentFile(l) ||
    state.offer.id !== id ||
    invitation(l, state)?.id !== id
  )
    return l;
  const { offer, ...rest } = state;
  return { ...l, employment: { ...rest, declined: l.season } };
}
function pending(l: League) {
  if (
    l.draft ||
    l.bids?.length ||
    l.hearings.length ||
    l.sheets.length ||
    l.waivers.length ||
    l.offers.length ||
    l.waives.some((w) => w.until >= l.date)
  )
    return "Resolve outstanding league decisions before changing jobs.";
  if (l.legacy?.numbers.some((n) => n.open)) return "Decide the pending number retirement first.";
  if (
    Object.values(l.players).some((p) => p.promise?.clubId === l.user || p.plan?.clubId === l.user)
  )
    return "The current club still has active role promises or development plans.";
  if (
    Object.values(l.talks).some((t) => t.on && t.until >= l.date) ||
    l.staff.some((s) => s.talks?.until && s.talks.until >= l.date)
  )
    return "Wait for pending negotiations to close.";
  if (l.assistant?.called.length) return "Review temporary call-ups first.";
  return null;
}
export function transferBlocker(l: League, id: string): string | null {
  const state = l.employment;
  if (
    !state?.offer ||
    !validEmploymentFile(l) ||
    state.offer.id !== id ||
    invitation(l, state)?.id !== id ||
    !planEmployment(l, state.jobs, state.offer, id)
  )
    return "This owner invitation is no longer current.";
  if (l.schedule.some((g) => !g.result) || l.affiliate.schedule.some((g) => !g.result))
    return "The season is not complete.";
  return pending(l);
}

/** Returns a one-time camp hook for a private clone. Save/UI code must never
 * assign League.user directly or expose an intermediate state. */
export function campHandoff(source: League, id: string) {
  const reason = transferBlocker(source, id);
  if (reason) throw Error(reason);
  const state = source.employment!,
    offer = state.offer!;
  const jobs = planEmployment(source, state.jobs, offer, id)!;
  const year = source.season + 1,
    day = seasonDates(source.season).camp;
  const appointments = jobs.appointments.map((a) => (a.id === id ? { ...a, date: day } : a));
  let used = false;
  return (l: League) => {
    if (
      used ||
      l === source ||
      l.id !== source.id ||
      l.user !== source.user ||
      l.gm?.id !== source.gm?.id ||
      l.employment?.offer?.id !== id ||
      l.date !== day ||
      l.phase !== "Training camp" ||
      l.season !== year
    )
      throw Error("Invalid appointment boundary.");
    used = true;
    const reason = pending(l);
    if (reason) throw Error(reason);
    const outgoing = l.user,
      incoming = offer.clubId;
    const files = l.employment.files,
      prior = files.find((f) => f.clubId === incoming);
    const file: File = {
      clubId: outgoing,
      office: officeOf(l),
      pastOffers: l.pastOffers,
      peaks: l.scouting.peaks,
      drafted: l.scouting.drafted,
    };
    l.employment = {
      version: 1,
      jobs: { ...jobs, appointments },
      starts: [...state.starts, year],
      files: [...files.filter((f) => f.clubId !== incoming), file],
    };
    l.user = incoming;
    l.office = prior?.office;
    l.pastOffers = prior?.pastOffers;
    l.scouting = {
      knowledge: {},
      assigned: {},
      list: [],
      peaks: prior?.peaks,
      drafted: prior?.drafted,
    };
    l.news = [];
    l.assistant = { keep: [], called: [], off: true };
    l.block = [];
    l.talks = {};
    l.waives = [];
    l.offers = [];
    delete l.bids;
    for (const staff of l.staff) {
      delete staff.talks;
      delete staff.former;
    }
    for (const p of Object.values(l.players)) delete p.recoveryWatch;
    for (const c of l.clubs)
      if (c.id === outgoing || c.id === incoming) {
        delete c.goalieRest;
        delete c.start;
        delete c.prospectReviewSeason;
        const bench = l.affiliate.benches[c.id];
        if (bench) delete bench.start;
      }
    if (!validEmploymentFile(l)) throw Error("The new appointment could not be verified.");
  };
}
