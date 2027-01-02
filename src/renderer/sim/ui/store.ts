import { reconcileDepthWatches } from "../franchise/depthWatches.mts";
import { backgroundRecorder } from "../franchise/backgroundEvidence.mts";
import { useArt } from "./art.ts";
import { isExhibition } from "../franchise/preseason.mts";
import { historyPlaces } from "./tableHistory.mts";
import { newSeriesOutcome } from "../franchise/events.mts";
import { create } from "zustand";
import type { MatchSetup, Side } from "../engine/contract.mts";
import { isDraw } from "../engine/drawPreview.mts";
import type { previewCareer } from "../engine/previewCareer.mts";
type Preview = ReturnType<typeof previewCareer>;
const livePreviews = new WeakMap<MatchController, Preview>();
async function selectedPreview(l: League) {
  if (!isDraw(l.previewEngine)) throw Error("This preview version is unavailable.");
  return (await import("../engine/previewCareer.mts")).previewCareer(l);
}
import { engine, engineFor } from "../engine/registry.mts";
import { alertsOf, type Alert } from "../franchise/alerts.mts";
import { recapOf, type Recap } from "../franchise/recap.mts";
import type { Moment } from "../franchise/moments.mts";
import { managedAdvance as advance } from "../franchise/managedAdvance.mts";
import { recordWatched, type Target } from "../franchise/season.mts";
import { coached } from "../franchise/plans.mts";
import { longDate } from "../franchise/core.mts";
import {
  affiliateView,
  isAffiliateGame,
  isTryout,
  throughAffiliate,
  viewOf,
} from "../franchise/affiliate.mts";
import { canTalk } from "../franchise/market.mts";
import { setupFor } from "../franchise/lines.mts";
import { archive, bindRecording, matchesRecording, verify } from "../franchise/replay.mts";
import { backupDue, type BackupInfo } from "../franchise/backups.mts";
import {
  appointment,
  commitInvitation,
  backUp,
  deleteLeague,
  listBackups,
  loadGame,
  restore,
  saveGame,
  saveLeague,
} from "../franchise/storage.mts";
import type { Archive, Deal, Game, League } from "../franchise/types.mts";
import { MatchController } from "../match/controller.mts";
import { playbackOptions } from "../match/preferences.mts";
import type { Mode } from "../match/playback.mts";

import { levelKey, levelled, tabState, type Level, type Page } from "./pages.mts";
export { pages, type Page } from "./pages.mts";
/** Where Back returns to, with the scroll position and the tabs that were changed on the way out */
type Stop = {
  places?: ReturnType<typeof historyPlaces>;
  origin?: WeakRef<Element>;
  originId?: string;
  playerOrder?: string[];
  playerList?: {
    from: string;
    sheet: WeakRef<Element>;
    top: number;
    left: number;
    select: (id: string) => void;
  };
  page: Page;
  player: string | null;
  game: string | null;
  y: number;
  tab: Record<string, string | undefined>;
};
type Ahead = Pick<Stop, "page" | "player" | "game" | "y" | "places"> & {
  tab: Record<string, string>;
  stop: Stop;
};
export type Open = { match: MatchController; title: string; side: Side | null; game?: Game };
export type Ask = { text: string; yes: string; run: () => unknown };
type State = {
  restoring?: Stop["places"];
  saveStatus?: "Saving" | "Saved" | "Retry save";
  league: League | null;
  page: Page;
  tab: Record<string, string>;
  player: string | null;
  game: string | null;
  trail: Stop[];
  /** What Back left, for Forward. Any other step empties it. */
  ahead: Ahead[];
  /** Leagues opened in Hockey World, the last one first. On this computer, for every career. */
  recentLeagues: string[];
  reviewedExtensions?: ReadonlySet<string>;
  draft: Deal | null;
  busy: string;
  error: string;
  note: string;
  /** A question for the bar at the top, when there is no button to ask beside */
  ask: (Ask & { origin: HTMLElement | null }) | null;
  open: Open | null;
  /**
   * What the last simulation brought in each league, until the user moves on. The switch moves
   * between the two. Nothing of it is saved.
   */
  recap: (Record<Level, Recap> & { origin?: Stop }) | null;
  /** Something worth a page of its own, such as a big signing. It leaves with the next step. */
  moment: Moment | null;
  /** The user's choice on this computer, for every career */
  recaps: boolean;
  /** What needs a word after time has passed. They leave by themselves, and nothing is saved. */
  alerts: Alert[];
};
/** The filters of a list are kept in tab too, under this and the name of the list. */
export const filterKey = "Filter:";
const filtersKey = "project-chayka-filters";
/** What was typed in a search is for that moment. The other filters are there the next time. */
function saveFilters() {
  const kept = Object.entries(get().tab).flatMap(([k, v]) => {
    if (!k.startsWith(filterKey) || !v) return [];
    const { search: _, ...rest } = JSON.parse(v) as Record<string, string>;
    return Object.values(rest).some(Boolean) ? [[k, JSON.stringify(rest)]] : [];
  });
  try {
    localStorage.setItem(filtersKey, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Without storage the filters last until the game closes.
  }
}
function savedFilters(): Record<string, string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(filtersKey) ?? "{}");
    return Object.fromEntries(
      Object.entries(v && typeof v === "object" ? v : {}).filter(
        ([k, x]) => k.startsWith(filterKey) && typeof x === "string",
      ),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}
const recapKey = "project-chayka-recap";
const wantsRecap = () => {
  try {
    return localStorage.getItem(recapKey) !== "off";
  } catch {
    return true;
  }
};
const leaguesKey = "project-chayka-world-leagues";
function savedLeagues(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(leaguesKey) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}
export const useFranchise = create<State>(() => ({
  league: null,
  page: "Home",
  tab: {},
  player: null,
  game: null,
  trail: [],
  ahead: [],
  recentLeagues: savedLeagues(),
  draft: null,
  busy: "",
  error: "",
  note: "",
  ask: null,
  open: null,
  recap: null,
  moment: null,
  recaps: wantsRecap(),
  alerts: [],
}));
const set = useFranchise.setState,
  get = useFranchise.getState;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const askFirst = (
  ask: Ask,
  origin = document.activeElement instanceof HTMLElement ? document.activeElement : null,
) => {
  if (changing) return;
  const shown = get().league;
  set({
    ask: {
      ...ask,
      origin,
      run: () => {
        if (!changing && get().league === shown) return ask.run();
      },
    },
    error: "",
    note: "",
  });
  window.scrollTo(0, 0);
};
export const fail = (e: unknown) => set({ error: message(e) });

/** What the League page shows: a junior or college club, one of their leagues, a club of the main league */
export const teamKey = "Prospect club",
  worldKey = "Prospect league",
  /** Someone listed in the local folder, who is not in the career */
  personKey = "World player",
  worldViewKey = "World view",
  worldSeasonKey = "World season",
  clubKey = "League club",
  seriesKey = "Playoff series";
export const celebrate = (moment: Moment) => set({ moment, note: "" });
export const closeMoment = () => set({ moment: null });
export const closeRecap = () => set({ recap: null });
export const dropAlert = (id: string) =>
  set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));
export function showRecaps(on: boolean) {
  set({ recaps: on });
  try {
    localStorage.setItem(recapKey, on ? "on" : "off");
  } catch {
    // Without storage the choice lasts until the game is closed.
  }
}
function recapped(before: League, after: League) {
  set({ alerts: alertsOf(before, after) });
  if (get().league !== after) return;
  // Draft day starts with the lottery, which is on Home.
  if (!before.draft && after.draft) {
    keep(levelKey, "NHL");
    set({ page: "Home", player: null, game: null, trail: [], ahead: [] });
  }
  const farm = [affiliateView(before), affiliateView(after)] as const;
  if (!get().recaps) {
    const news = levelOf() === "AHL" ? newSeriesOutcome(...farm) : newSeriesOutcome(before, after);
    if (news) set({ page: "Home", player: null, game: null, trail: [], ahead: [] });
    return;
  }
  // A recap belongs to the page that advanced the calendar. If a player or game
  // covers that page, Back should reveal the recap before leaving its origin.
  const current = get();
  let depth = current.trail.length;
  let view: Pick<State, "player" | "game"> = current;
  while (depth && (view.player || view.game)) view = current.trail[--depth];
  set({
    recap: { NHL: recapOf(before, after), AHL: recapOf(...farm), origin: current.trail[depth - 1] },
  });
  window.scrollTo(0, 0);
}
export const go = (page: Page, tab?: string, level?: Level) => {
  set((s) => ({
    page,
    restoring: undefined,
    player: null,
    game: null,
    trail: [],
    ahead: [],
    error: "",
    note: "",
    recap: null,
    moment: null,
    ask: null,
    tab: {
      ...s.tab,
      ...tabState(page, tab),
      ...(level && { [levelKey]: level }),
      [teamKey]: "",
      [personKey]: "",
      [seriesKey]: "",
    },
  }));
  window.scrollTo(0, 0);
};
const visit = (
  player: string | null,
  game: string | null,
  page?: Page,
  tab: Record<string, string> = {},
) => {
  set((s) => ({
    page: page ?? s.page,
    restoring: undefined,
    tab: { ...s.tab, ...tab },
    player,
    game,
    moment: null,
    error: "",
    note: "",
    trail: [
      ...s.trail,
      {
        page: s.page,
        player: s.player,
        game: s.game,
        y: window.scrollY,
        // Following a team from a profile can unmount the list behind it.
        // Carry that list's table state through the profile for the second Back.
        places:
          page || player ? historyPlaces(s.player ? s.trail.at(-1)?.places : undefined) : undefined,
        originId: window.document?.activeElement?.id,
        origin: window.document?.activeElement
          ? new WeakRef(window.document.activeElement)
          : undefined,
        tab: Object.fromEntries(Object.keys(tab).map((k) => [k, s.tab[k]])),
      },
    ].slice(-30),
    ahead: [],
  }));
  window.scrollTo(0, 0);
};
/** Players on tryouts are not part of the career, so there is no page about them. */
const onTryout = (id: string) => {
  if (!isTryout(id)) return false;
  set({ error: "", note: "This player is only on a tryout, to fill the affiliate's lineup." });
  return true;
};
export const openPlayer = (id: string) => {
  if (onTryout(id)) return;
  if (id !== get().player) visit(id, null);
};
export const openPlayerFromButton = (id: string, detail: number) => {
  if (id === get().player || onTryout(id)) return;
  const origin = window.document?.activeElement;
  // Keyboard activation produces a click with zero detail, even after a mouse click.
  visit(id, null);
  focusPlayerBack(id, detail, origin);
};
function focusPlayerBack(id: string, detail: number, origin: Element | null) {
  if (detail === 0)
    window.requestAnimationFrame(() => {
      if (get().player !== id) return;
      if (document.activeElement !== document.body && document.activeElement !== origin) return;
      document.querySelector<HTMLButtonElement>(".fx-playerpage [data-player-back]")?.focus();
    });
}
/** Keep the originating table's order only for this visit, including switches between players. */
export function rememberPlayerOrder(
  id: string,
  playerOrder: string[],
  row: Element,
  select: (id: string) => void,
) {
  const { player, trail } = get();
  const last = trail.at(-1);
  const sheet = row.closest(".fx-sheet");
  if (player !== id || !last || !sheet) return;
  const playerList = {
    from: id,
    select,
    sheet: new WeakRef(sheet),
    top: sheet.scrollTop,
    left: sheet.scrollLeft,
  };
  set({ trail: [...trail.slice(0, -1), { ...last, playerOrder, playerList }] });
}

/** Recheck availability after each action. Unavailable rows remain open for inspection. */
export function nextExtension(l: League, ids: string[], reviewed?: ReadonlySet<string>) {
  return ids.find((id) => {
    const p = l.players[id];
    return !reviewed?.has(id) && p?.clubId === l.user && p.contract && !canTalk(l, p, l.user);
  });
}

/** The signed row may be gone. Prefer the next unreviewed player without wrapping. */
function restorePlayerList(last: Stop) {
  const list = last.playerList;
  if (!list || !last.playerOrder) return false;
  const sheet = list.sheet.deref();
  if (sheet?.isConnected) {
    sheet.scrollTo(list.left, list.top);
    const rows = new Map(
      Array.from(
        sheet.querySelectorAll<HTMLElement>("[data-review-id]"),
        (row) => [row.dataset.reviewId, row] as const,
      ),
    );
    const original = rows.get(list.from);
    const origin = last.origin?.deref();
    if (original && origin && original.contains(origin)) return false;
    const { league, reviewedExtensions } = get();
    const later = last.playerOrder
      .slice(last.playerOrder.indexOf(list.from) + 1)
      .filter((id) => rows.has(id));
    const next =
      last.page === "Contracts" && league
        ? nextExtension(league, later, reviewedExtensions)
        : later[0];
    // At the end, keep keyboard focus in the list even if no further talks are possible.
    const id = original ? list.from : (next ?? later[0] ?? Array.from(rows.keys()).at(-1));
    const target = id && rows.get(id)?.querySelector<HTMLButtonElement>(".fx-name");
    if (id && target) {
      list.select(id);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return true;
    }
  }
  const tab = document.querySelector<HTMLButtonElement>(
    `[role="tablist"][data-tabs="${last.page}"] [aria-selected="true"]`,
  );
  tab?.focus({ preventScroll: true });
  return !!tab;
}
/** Count completed actions only when working from the Extensions table. */
export function markExtensionReviewed(id: string) {
  const { trail, reviewedExtensions } = get();
  const last = trail.at(-1);
  if (last?.page !== "Contracts" || !last.playerOrder?.includes(id) || reviewedExtensions?.has(id))
    return;
  set({ reviewedExtensions: new Set(reviewedExtensions).add(id) });
}
/** Which league the pages show */
export const levelOf = (s = get()): Level => (s.tab[levelKey] === "AHL" ? "AHL" : "NHL");
export const useLevel = () => useFranchise(levelOf);
/** The switch. A game or series belongs to one league, so it closes. */
export function setLevel(level: Level) {
  const { game, tab, trail } = get();
  set({
    tab: { ...tab, [levelKey]: level, [seriesKey]: "" },
    error: "",
    note: "",
    ...(game && { game: null, player: null, trail: [], ahead: [] }),
  });
}
const leagueOf = (id: string) => ({ [levelKey]: isAffiliateGame(id) ? "AHL" : "NHL" });
export const openGame = (id: string) => visit(null, id, undefined, leagueOf(id));
/** Opens a page from another one, such as the inbox. Back returns to where the user was. */
export const openPage = (page: Page, tab?: string, level: Level = "NHL") =>
  visit(null, null, page, {
    ...tabState(page, tab),
    ...(levelled.includes(page) && { [levelKey]: level }),
  });
export const openClub = (id: string, teamLevel?: Level) => {
  const { page, player } = get();
  // Only pages that follow the switch can mean the club's affiliate.
  const level = teamLevel ?? (levelled.includes(page) && !player ? levelOf() : "NHL");
  visit(null, null, "League", { League: "Clubs", [clubKey]: id, [levelKey]: level });
};
export const openSeries = (id: string) =>
  visit(null, null, "League", { League: "Playoffs", [seriesKey]: id, ...leagueOf(id) });
const inLeagues = { ...tabState("League", "Other leagues/Prospect leagues"), [levelKey]: "NHL" };
/** Opens a team in Hockey World. Without its league, the first one that has the team is shown. */
export const openTeam = (team: string, league?: string) =>
  visit(null, null, "League", {
    ...inLeagues,
    [teamKey]: team,
    [personKey]: "",
    [worldSeasonKey]: "",
    ...(league && { [worldKey]: league }),
  });
export const openWorld = (league: string) =>
  visit(null, null, "League", {
    ...inLeagues,
    [teamKey]: "",
    [personKey]: "",
    [worldKey]: league,
    [worldViewKey]: "",
    [worldSeasonKey]: "",
  });
export const openListing = (league: string, team: string, id: string) =>
  visit(null, null, "League", {
    ...inLeagues,
    [worldKey]: league,
    [teamKey]: team,
    [personKey]: id,
  });
/** Start from the willing scouts, even after a previous search for a different role. */
export const openScoutCandidates = () =>
  visit(null, null, "Front office", {
    ...tabState("Front office", "Staff"),
    [filterKey + "Staff"]: JSON.stringify({ role: "Scout", come: "yes" }),
  });
/** Every league, or those of one country */
export const openDirectory = (country?: string) =>
  visit(null, null, "League", {
    ...inLeagues,
    [teamKey]: "",
    [personKey]: "",
    [worldKey]: "",
    ...(country && { [filterKey + "Hockey World"]: JSON.stringify({ country }) }),
  });
export function rememberLeague(id: string) {
  const { recentLeagues } = get();
  if (recentLeagues[0] === id) return;
  const list = [id, ...recentLeagues.filter((x) => x !== id)].slice(0, 6);
  set({ recentLeagues: list });
  try {
    localStorage.setItem(leaguesKey, JSON.stringify(list));
  } catch {
    // Without storage the list lasts until the game closes.
  }
}
/** Something a page has to find again when the user comes back to it */
export const keep = (key: string, value: string) => {
  set((s) => ({ tab: { ...s.tab, [key]: value } }));
  if (key.startsWith(filterKey)) saveFilters();
};
/** Moves to another player without adding a step for Back. */
export const switchPlayer = (id: string, detail: number) => {
  const origin = document.activeElement;
  set({ player: id, error: "", note: "" });
  window.scrollTo(0, 0);
  focusPlayerBack(id, detail, origin);
};
/** Returns to where the user was. A page under a player or game stayed open, so its filters are kept. */
export const back = () => {
  const { trail, tab, page, player, game, ahead } = get(),
    last = trail.at(-1);
  set({
    ...(last && {
      ahead: [
        ...ahead,
        {
          page,
          player,
          game,
          y: window.scrollY,
          tab: Object.fromEntries(Object.keys(last.tab ?? {}).map((k) => [k, tab[k] ?? ""])),
          places: last.places ? historyPlaces() : undefined,
          stop: last,
        },
      ],
    }),
    tab: Object.fromEntries(
      Object.entries({ ...tab, ...last?.tab }).filter((x): x is [string, string] => x[1] != null),
    ),
    page: last?.page ?? get().page,
    restoring: last?.places,
    player: last?.player ?? null,
    game: last?.game ?? null,
    trail: trail.slice(0, -1),
    ...(last && last === get().recap?.origin && { recap: null }),
    error: "",
    note: "",
  });
  // A throttled frame can arrive after another visit or even a second Back.
  // Never let that earlier destination reclaim focus from the current page.
  const destination = get().trail;
  requestAnimationFrame(() => {
    if (get().trail !== destination) return;
    window.scrollTo(0, last?.y ?? 0);
    if (last && restorePlayerList(last)) return;
    let origin = last?.origin?.deref();
    // Opening the viewer unmounts Home. Find the same score again after replay.
    if (!origin?.isConnected && last?.originId)
      origin = document.getElementById(last.originId) ?? undefined;
    if (origin?.isConnected && "focus" in origin && typeof origin.focus === "function")
      origin.focus({ preventScroll: true });
  });
};
/** Undoes Back */
export const forward = () => {
  const { ahead, tab } = get(),
    next = ahead.at(-1);
  if (!next) return;
  set((s) => ({
    page: next.page,
    restoring: next.places,
    player: next.player,
    game: next.game,
    tab: { ...tab, ...next.tab },
    ahead: ahead.slice(0, -1),
    // Tabs may have changed since, and Back has to return to them as they are now.
    trail: [
      ...s.trail,
      {
        ...next.stop,
        places: next.stop.places ? historyPlaces() : undefined,
        y: window.scrollY,
        tab: Object.fromEntries(Object.keys(next.tab).map((k) => [k, tab[k]])),
      },
    ],
    error: "",
    note: "",
  }));
  const destination = get().trail;
  requestAnimationFrame(() => {
    if (get().trail === destination) window.scrollTo(0, next.y);
  });
};
export const freshDeal = (l: League, foe?: string): Deal => ({
  id: "draft",
  date: l.date,
  clubs: [l.user, foe ?? l.clubs.find((c) => c.id !== l.user)!.id],
  players: [[], []],
  picks: [[], []],
});
export const setDraft = (draft: Deal | null) => set({ draft });
/** Opens the trade desk with this player in the proposal, on the right side. */
export function propose(id: string) {
  const { league: l, draft } = get();
  const p = l?.players[id];
  if (!l || !p?.clubId) return;
  const own = p.clubId === l.user;
  // A proposal with the same club keeps what is already in it.
  const d =
    draft && (own || draft.clubs[1] === p.clubId)
      ? structuredClone(draft)
      : freshDeal(l, own ? undefined : p.clubId);
  const side = d.players[own ? 0 : 1];
  if (!side.includes(id)) side.push(id);
  go("Trades", "Trade");
  setDraft(d);
}
export const useTab = <T extends string>(page: string, list: readonly T[]) => {
  const v = useFranchise((s) => s.tab[page]) as T;
  return [
    list.includes(v) ? v : list[0],
    (t: T) => set((s) => ({ tab: { ...s.tab, [page]: t } })),
  ] as const;
};

// A transfer owns the renderer from the first click to the next boot. The
// incoming club is never passed to callbacks mounted for the previous club.
let changing = false;
export async function changeClub(shown: League, id: string) {
  const state = get();
  if (
    changing ||
    state.league !== shown ||
    state.busy ||
    state.open ||
    state.ask ||
    opening ||
    shown.employment?.offer?.id !== id
  )
    return false;
  changing = true;
  set({ busy: "Changing clubs", error: "", note: "" });
  try {
    if ((saving && !(await saving)) || get().saveStatus !== "Saved" || get().league !== shown)
      throw Error("Save this career successfully before changing clubs.");
    await commitInvitation(shown, id);
  } catch (e) {
    changing = false;
    set({
      busy: "",
      error: "The change was cancelled. Your current job is unchanged. " + message(e),
    });
    return false;
  }
  // Deliberately do not unfreeze here. Even if navigation fails, no pending
  // command can reach or overwrite the new appointment.
  set({
    league: null,
    open: null,
    player: null,
    game: null,
    trail: [],
    ahead: [],
    draft: null,
    ask: null,
    alerts: [],
    moment: null,
    recap: null,
    tab: {},
    restoring: undefined,
    reviewedExtensions: undefined,
    busy: "Returning to menu",
  });
  window.location.reload();
  return true;
}

// Saves run one after another, and only the newest waiting one is kept.
let saving: Promise<boolean> | null = null,
  waiting: League | null = null;
const newest = new Map<string, Pick<BackupInfo, "date" | "phase"> | undefined>();
/** Copies the career when a month or a phase begins. A failed copy never stops the game. */
async function keepCopy(l: League) {
  if (!newest.has(l.id)) newest.set(l.id, (await listBackups(l.id))[0]);
  if (!backupDue(newest.get(l.id), l)) return;
  await backUp(l);
  newest.set(l.id, l);
}
function store(l: League) {
  if (changing || get().league !== l) return Promise.resolve(false);
  waiting = l;
  set({ saveStatus: "Saving" });
  saving ??= (async () => {
    let ok = false;
    while (waiting) {
      const next = waiting;
      waiting = null;
      try {
        ok = false;
        if (get().league !== next) continue;
        await saveLeague(next);
        if (get().league !== next) continue;
        ok = true;
        await keepCopy(next).catch((e) => console.warn("No backup was made.", e));
      } catch (e) {
        if (get().league !== next) continue;
        set({
          error:
            "The career could not be saved. Export it from Settings to keep your progress. " +
            message(e),
        });
      }
    }
    saving = null;
    set({ saveStatus: ok ? "Saved" : "Retry save" });
    return ok;
  })();
  return saving;
}
export async function saveNow() {
  const { league, busy } = get();
  if (!league || busy) return;
  const ok = await store(league);
  if (ok && get().league === league) set({ error: "", note: "Career saved." });
}
export function use(l: League) {
  return !get().busy && publish(l);
}
function withCurrentDirectory(l: League) {
  const { background: tables, sports } = useArt.getState();
  return reconcileDepthWatches(l, { tables, sports });
}
// Folder changes can displace a fictional target while the career stays open.
// Never change the league reference under an in-flight advance.
useArt.subscribe((next, previous) => {
  if (next.background === previous.background) return;
  const { league, busy } = get();
  if (!league || busy || changing) return;
  const checked = withCurrentDirectory(league);
  if (checked !== league) publish(checked);
});
function publish(l: League) {
  const current = get().league;
  if (changing || !current || l.level || appointment(l) !== appointment(current)) return false;
  set({ league: l });
  void store(l);
  return true;
}
/** Runs one change to the career. Shows the reason when it is not allowed. */
export function act(edit: (l: League) => League, note = "") {
  const { league, busy } = get();
  if (changing || !league || busy) return false;
  try {
    const n = edit(league);
    if (get().league !== league || !use(n)) return false;
    set({ error: "", note });
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}
/** A change to lines, tactics or ice time of the club a page shows: the user's own or its affiliate */
export const coach = (l: League, edit: (l: League) => League, note = "") =>
  !!get().league &&
  appointment(l) === appointment(get().league!) &&
  act((n) => (l.level ? throughAffiliate(n, edit) : edit(n)), note);
import { openCohorts } from "../franchise/cohorts.mts";
import { seedCollege } from "../franchise/collegeEntry.mts";
export function enter(l: League) {
  if (changing || get().league) return;
  l = withCurrentDirectory(openCohorts(seedCollege(l)));
  set({
    league: l,
    ask: null,
    alerts: [],
    reviewedExtensions: undefined,
    restoring: undefined,
    moment: null,
    page: "Home",
    player: null,
    game: null,
    trail: [],
    ahead: [],
    draft: null,
    recap: null,
    tab: savedFilters(),
    error: "",
    note: "",
    open: null,
  });
  void store(l);
}
export async function leave() {
  if (changing || get().busy) return;
  const shown = get().league;
  await saving;
  if (changing || get().league !== shown) return;
  set({
    league: null,
    ask: null,
    alerts: [],
    reviewedExtensions: undefined,
    restoring: undefined,
    moment: null,
    tab: {},
    player: null,
    game: null,
    trail: [],
    ahead: [],
    draft: null,
    recap: null,
    error: "",
    note: "",
    open: null,
  });
}
/** Goes back to an earlier copy. The career as it was before is kept as a backup too. */
export async function goBackTo(key: string) {
  if (changing || get().busy) return;
  const previous = get().league;
  set({ busy: "Restoring" });
  try {
    if (saving && !(await saving)) throw Error("Save before restoring.");
    const l = await restore(key);
    if (previous && appointment(previous) !== appointment(l)) {
      changing = true;
      window.location.reload();
      return;
    }
    set({ league: null });
    newest.set(l.id, l);
    enter(l);
    set({ note: `Restored from ${longDate(l.date)}.` });
  } catch (e) {
    fail(e);
  } finally {
    if (!changing) set({ busy: "" });
  }
}
export async function remove(id: string) {
  if (changing || get().league) return;
  await saving;
  if (!changing && !get().league) await deleteLeague(id);
}

let stop = false;
export const halt = () => void (stop = true);
export async function moveOn(target: Target) {
  const { league, busy } = get();
  if (!league || busy) return;
  stop = false;
  set({ busy: "Simulating", error: "", note: "", recap: null, alerts: [] });
  const kept: Archive[] = [];
  let shown = 0;
  try {
    const { background: tables, sports } = useArt.getState();
    const observe = backgroundRecorder({ tables, sports });
    const preview = league.previewEngine === undefined ? undefined : await selectedPreview(league);
    const pending: (() => Promise<Archive>)[] = [];
    const r = await advance(
      reconcileDepthWatches(league, { tables, sports }),
      preview?.runner ?? engine(),
      target,
      (l) => {
        observe(l);
        if (performance.now() - shown < 90) return;
        shown = performance.now();
        set({ busy: l.date });
      },
      () => stop,
      (l, game, setup, report) => {
        if (preview) {
          pending.push(() => preview.save(l, game, setup, report));
          return;
        }
        const a = archive(l, game, setup, [], report);
        bindRecording(l, a);
        kept.push(a);
      },
    );
    if (preview)
      for (const a of await Promise.all(pending.map((seal) => seal()))) {
        bindRecording(r.league, a);
        kept.push(a);
      }
    if (changing || get().league !== league || !publish(withCurrentDirectory(r.league))) return;
    set({ note: r.note });
    try {
      for (const a of kept) await saveGame(a);
    } finally {
      recapped(league, r.league);
    }
  } catch (e) {
    fail(e);
  } finally {
    set({ busy: "" });
  }
}
let opening = false;
async function start(make: () => Promise<Open>) {
  if (changing || opening || get().busy) return;
  opening = true;
  set({ busy: "Opening the game", error: "" });
  try {
    get().open?.match.close();
    set({ open: await make() });
    window.scrollTo(0, 0);
  } catch (e) {
    fail(e);
  } finally {
    opening = false;
    set({ busy: "" });
  }
}
export function closeMatch() {
  get().open?.match.close();
  set({ open: null });
}
const titleOf = (l: League, g: Game) =>
  (isExhibition(g) ? "Preseason" : g.series ? "Playoffs" : l.config.name) + ", " + longDate(g.date);
export const watchGame = (game: Game) =>
  start(async () => {
    const main = get().league!,
      l = isAffiliateGame(game.id) ? viewOf(main) : main;
    const side: Side | null = game.home === l.user ? "home" : game.away === l.user ? "away" : null;
    const preview = main.previewEngine === undefined ? undefined : await selectedPreview(main);
    const match = await MatchController.open(
      preview?.runner ?? engine(),
      setupFor(l, game),
      playbackOptions(),
    );
    if (preview) livePreviews.set(match, preview);
    return { match, title: titleOf(l, game), side, game };
  });
/** A game with the league it belongs to: the career, or its affiliates */
export const aboutGame = (l: League, game: Game) => ({
  l: isAffiliateGame(game.id) ? viewOf(l) : l,
  game,
});
export async function finishGame() {
  const { open, league } = get();
  if (!open?.game || !open.match.report || !league) return;
  const { match, game } = open;
  const preview = livePreviews.get(match);
  let recording: Archive;
  try {
    if (isDraw(match.engine) && !preview) throw Error("Missing preview recording context");
    recording = preview
      ? await preview.save(league, game, match.setup, match.report!)
      : archive(league, game, match.setup, match.log, match.report!);
  } catch (error) {
    fail(error);
    return;
  }
  if (preview && (changing || get().open !== open || get().league !== league)) return;
  if (
    !act((l) => {
      const n = recordWatched(l, game.id, match.report!, coached(match.setup, match.log));
      bindRecording(n, recording);
      return n;
    }, "Result recorded.")
  )
    return;
  const { league: next } = get();
  closeMatch();
  try {
    await saveGame(recording);
  } catch (e) {
    set({ error: "The result is saved, but not the replay. " + message(e) });
  } finally {
    if (!changing && get().league === next) recapped(league, next!);
  }
}
/** Runs a stored game again, and refuses to show it unless it is the same game. */
export async function reopen(
  gameId: string,
  options: { mode?: Mode } = {},
): Promise<MatchController> {
  const l = get().league!;
  const a = await loadGame(l.id, gameId);
  if (!a)
    throw Error("This game has no recording. Only your own games and the world juniors keep one.");
  if (a.gameId !== gameId || !matchesRecording(l, a))
    throw Error("Replay unavailable. The recording differs from the saved result.");
  if (isDraw(a.engine)) {
    const v = await (await import("../engine/previewCareer.mts")).previewRecording(a);
    return MatchController.open(v.engine, v.setup, {
      log: v.log,
      ...playbackOptions(),
      ...options,
    });
  }
  if ("lab" in a.setup || "binding" in a) throw Error("Incompatible preview recording");
  return MatchController.open(await verify(a, engineFor), a.setup, {
    log: a.log,
    ...playbackOptions(),
    ...options,
  });
}
export const replayGame = (game: Pick<Game, "id" | "date">) =>
  start(async () => ({
    match: await reopen(game.id),
    title: "Replay, " + longDate(game.date),
    side: null,
  }));
export const demo = (setup: MatchSetup) =>
  start(async () => ({
    match: await MatchController.open(engine(), setup, playbackOptions()),
    title: "Exhibition. Nothing is saved",
    side: "home",
  }));
export function download(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
