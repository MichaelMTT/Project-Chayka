import { questions, seasonEntries, type Question } from "./agenda.mts";
import { addDays, quality } from "./core.mts";
import { regularOpener } from "./preseason.mts";
import { seasonDates } from "./create.mts";
import { canTalk, payroll, restricted, rightsUntil } from "./market.mts";
import { lastDay } from "./promises.mts";
import { isRestricted, walkAway } from "./restricted.mts";
import { expiringStaff } from "./staffMarket.mts";
import type { Subject } from "./subjects.mts";
import type { League, Player } from "./types.mts";
import { unsignedPicks } from "./unsignedPicks.mts";

export type BriefingItem = { id: string; until: string; reason: string; playerId?: string } & (
  { question: Question } | { name: string; about: Subject; button: string }
);
type Ranked = BriefingItem & { lost: boolean; value: number };

const page = (page: string, tab: string): Subject => ({ kind: "page", page, tab });
const strength = (p?: Player) => (p && p.status !== "pool" ? quality(p) : 0);
const byStrength = (a: Player, b: Player) => strength(b) - strength(a) || a.id.localeCompare(b.id);
const names = (players: Player[]) =>
  players
    .slice(0, 2)
    .map((p) => p.name)
    .join(", ") + (players.length > 2 ? ` and ${players.length - 2} more` : "");

/** Advisory only. Keep the March reminder visible until the last day to extend. */
export function staffAdvisory(l: League) {
  const { market } = seasonDates(l.season);
  const ending = l.date >= `${l.season + 1}-03-01` && l.date < market ? expiringStaff(l) : [];
  return {
    scouts: l.staff.filter((s) => s.clubId === l.user && s.role === "Scout"),
    ending,
    scoutsEnding: ending.filter((s) => s.role === "Scout").length,
    lastDay: addDays(market, -1),
  };
}

export type Ahead = Extract<BriefingItem, { name: string }>;
/** What has to be done after this week, the first date first. Nothing that briefing() already lists. */
export function ahead(l: League): Ahead[] {
  const listed = briefing(l);
  const shown = new Set([...listed.items, ...listed.overflow].map((item) => item.id));
  const dates = seasonDates(l.season),
    // The new season starts at camp.
    camp = l.phase === "Training camp" ? null : dates.camp,
    open = l.phase === "Training camp" ? regularOpener(l) : seasonDates(l.season + 1).open;
  const own = Object.values(l.players).filter((p) => p.clubId === l.user);
  const list: Ahead[] = [];
  const add = (item: Ahead) => {
    // Rights that last for years are not news.
    if (item.until >= l.date && item.until <= addDays(l.date, 200) && !shown.has(item.id))
      list.push(item);
  };

  const ending = own
    .filter((p) => p.contract?.years === 1 && !canTalk(l, p, l.user))
    .sort(byStrength);
  if (ending.length && l.phase !== "Training camp" && l.phase !== "Free agency")
    add({
      id: "contracts",
      name: `${ending.length} expiring ${ending.length === 1 ? "contract" : "contracts"}`,
      until: addDays(dates.market, -1),
      reason: `Extend ${names(ending)} before free agency opens.`,
      playerId: ending[0].id,
      about: page("Contracts", "Extensions"),
      button: "Open extensions",
    });
  const rights = own.filter((p) => isRestricted(l, p)).sort(byStrength);
  if (rights.length)
    add({
      id: "restricted",
      name: `${rights.length} restricted free ${rights.length === 1 ? "agent" : "agents"} to sign`,
      until: addDays(rightsUntil(l, rights[0]), -1),
      reason: `Sign ${names(rights)} before camp, or lose their rights.`,
      playerId: rights[0].id,
      about: page("Contracts", "Restricted"),
      button: "Open restricted",
    });
  const picks = unsignedPicks(l);
  const due = [...picks.own, ...picks.acquired, ...picks.other]
    .map(({ p, deadline }) => ({ p, until: addDays(deadline, -1) }))
    .sort((a, b) => a.until.localeCompare(b.until) || byStrength(a.p, b.p));
  const first = due.filter((x) => x.until === due[0].until).map((x) => x.p);
  if (first.length)
    add({
      id: "rights",
      name: `Rights ending for ${first.length} unsigned ${first.length === 1 ? "pick" : "picks"}`,
      until: due[0].until,
      reason: `Sign ${names(first)} to keep their rights.`,
      playerId: first[0].id,
      about: page("Contracts", "Unsigned picks"),
      button: "Open unsigned picks",
    });
  if (!l.staff.some((s) => s.clubId === l.user && s.role === "Head coach"))
    add({
      id: "coach",
      name: "No head coach",
      // Games are lost to it during a season, so then it is due today.
      until:
        l.phase === "Free agency" && camp
          ? addDays(camp, -1)
          : l.phase === "Training camp"
            ? addDays(open, -1)
            : l.date,
      reason: "Young skaters grow less and morale suffers without one.",
      about: page("Front office", "Staff"),
      button: "Hire a coach",
    });
  // Until camp a club may be short, so an open place only counts when players can be signed.
  if (l.phase === "Free agency" || l.phase === "Training camp") {
    const { count } = payroll(l, l.user),
      left = l.config.roster - count;
    if (left)
      add({
        id: "places",
        name:
          left > 0
            ? `${left} open roster ${left === 1 ? "place" : "places"}`
            : `${-left} too many on the roster`,
        until: addDays(open, -1),
        reason: `You have ${count} of ${l.config.roster} players.`,
        about: left > 0 ? page("Free agents", "Available") : page("Roster", "Players"),
        button: left > 0 ? "Open free agents" : "Open roster",
      });
  }
  if (l.config.tradeDeadline && l.phase === "Regular season" && dates.deadline > l.date)
    add({
      id: "deadline",
      name: "Trade deadline",
      until: dates.deadline,
      reason: "After it you can only sign free agents and claim players on waivers.",
      about: page("Trades", "Trade"),
      button: "Open trades",
    });
  return list.sort((a, b) => a.until.localeCompare(b.until));
}

export function briefing(l: League) {
  const end = addDays(l.date, 7);
  const inWeek = (date: string) => date >= l.date && date <= end;
  const dates = seasonDates(l.season);
  const season = seasonEntries(l);
  const next = season.sort((a, b) => a.date.localeCompare(b.date)).find((e) => e.date > l.date);
  const ranked: Ranked[] = [];
  const add = (item: BriefingItem, lost: boolean, value = 0) => {
    if (inWeek(item.until)) ranked.push({ ...item, lost, value });
  };

  const pendingRights = new Set<string>();
  for (const q of questions(l)) {
    if (q.kind !== "offer") for (const id of q.players) pendingRights.add(id);
    const canWalk = q.kind === "award" && q.hearing.award!.salary >= walkAway(l);
    const reason =
      q.kind === "sheet"
        ? "Match the offer sheet to keep the player."
        : q.kind === "offer"
          ? "The offer expires after this day."
          : canWalk
            ? "Walk away before the award becomes final."
            : "The player signs automatically if you wait.";
    const ids = q.kind === "offer" ? q.deal.players.flat() : q.players;
    add(
      { id: `${q.kind}-${q.id}`, until: q.until, question: q, reason },
      q.kind !== "award" || canWalk,
      Math.max(0, ...ids.map((id) => strength(l.players[id]))),
    );
  }

  const own = Object.values(l.players).filter((p) => p.clubId === l.user);
  for (const p of own) {
    const vow = p.promise;
    if (!vow?.warned) continue;
    add(
      {
        id: `promise-${p.id}`,
        name: `Promise to ${p.name}`,
        until: addDays(lastDay(vow), -1),
        reason: "Breaking the promise hurts trust.",
        playerId: p.id,
        about: page("Coaching", vow.kind === "minutes" ? "Ice time" : "Lines"),
        button: vow.kind === "minutes" ? "Set ice time" : "Set lines",
      },
      false,
      strength(p),
    );
  }
  for (const bid of l.bids ?? []) {
    const p = l.players[bid.playerId];
    const talk = l.talks[bid.playerId];
    const until = addDays(bid.until, -1);
    if (bid.clubId === l.user || p?.status !== "free" || !talk?.on || talk.until > until) continue;
    add(
      {
        id: `bid-${p.id}`,
        name: `Another offer for ${p.name}`,
        until,
        reason: "Beat the other offer before the player decides.",
        playerId: p.id,
        about: { kind: "player", id: p.id, label: p.name },
        button: "Open player",
      },
      true,
      strength(p),
    );
  }

  // Free agency and camp take effect as the career moves to that day.
  const extensionDay = addDays(dates.market, -1);
  if (inWeek(extensionDay)) {
    const closing = { ...l, date: extensionDay };
    const list = own
      .filter((p) => p.contract?.years === 1 && !canTalk(closing, p, l.user))
      .sort(byStrength);
    const opening = { ...l, date: dates.market };
    if (list.length)
      add(
        {
          id: "contracts",
          name: `${list.length} expiring ${list.length === 1 ? "contract" : "contracts"}`,
          until: extensionDay,
          reason: `Extend ${names(list)} before free agency opens.`,
          playerId: list[0].id,
          about: page("Contracts", "Extensions"),
          button: "Open extensions",
        },
        list.some((p) => !restricted(opening, p)),
        strength(list[0]),
      );
  }
  const restrictedDue = own
    .filter((p) => isRestricted(l, p) && !pendingRights.has(p.id))
    .sort(byStrength);
  if (restrictedDue.length) {
    const count = restrictedDue.length;
    add(
      {
        id: "restricted",
        name: `${count} restricted free ${count === 1 ? "agent" : "agents"} to sign`,
        until: addDays(rightsUntil(l, restrictedDue[0]), -1),
        reason: `Sign ${names(restrictedDue)} before camp, or lose their rights.`,
        playerId: restrictedDue[0].id,
        about: page("Contracts", "Restricted"),
        button: "Open restricted",
      },
      true,
      strength(restrictedDue[0]),
    );
  }
  const picks = unsignedPicks(l);
  const due = [...picks.own, ...picks.acquired, ...picks.other]
    .map(({ p, deadline }) => ({ p, until: addDays(deadline, -1) }))
    .filter(({ p, until }) => !pendingRights.has(p.id) && inWeek(until))
    .sort((a, b) => a.until.localeCompare(b.until));
  if (due.length) {
    const list = due.map(({ p }) => p).sort(byStrength);
    const label = list.every((p) => p.drafted) ? "pick" : "player";
    add(
      {
        id: "rights",
        name: `Rights ending for ${list.length} unsigned ${label}${list.length === 1 ? "" : "s"}`,
        until: due[0].until,
        reason: `Sign ${names(list)} to keep their rights.`,
        playerId: list[0].id,
        about: page("Contracts", "Unsigned picks"),
        button: "Open unsigned picks",
      },
      true,
      strength(list[0]),
    );
  }
  if (l.config.tradeDeadline && l.phase === "Regular season")
    add(
      {
        id: "deadline",
        name: "Last day for trades",
        until: dates.deadline,
        reason: "Trades close at the end of the day.",
        about: page("Trades", "Trade"),
        button: "Open trades",
      },
      false,
    );

  const ordered = ranked
    .sort(
      (a, b) =>
        a.until.localeCompare(b.until) ||
        Number(b.lost) - Number(a.lost) ||
        b.value - a.value ||
        a.id.localeCompare(b.id),
    )
    .map(({ lost, value, ...item }): BriefingItem => item);
  return {
    items: ordered.slice(0, 3),
    more: Math.max(0, ordered.length - 3),
    next,
    overflow: ordered.slice(3),
  };
}
