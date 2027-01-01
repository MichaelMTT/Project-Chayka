import { worldLeagues } from "./worldClubs.mts";
import { draftWatch } from "./draftWatch.mts";
import { addDays, clubName, clubOf, daysBetween, money, parseMoney } from "./core.mts";
import { regularOpener } from "./preseason.mts";
import { seasonDates } from "./create.mts";
import { trait } from "./form.mts";
import { headlines, type RecordEvent } from "./recordBook.mts";
import { clock, tabulate } from "./records.mts";
import {
  clubReference,
  locateMentions,
  playerReference,
  type SocialMention,
} from "./socialMentions.mts";
import { nameIndex } from "./transactions.mts";
import type { Subject } from "./subjects.mts";
import type { Club, Game, League, Player, Rumor } from "./types.mts";

/*
 * What people say about the league online, by parody accounts. What they talk about is read
 * from the career: a score, a trade, a contract. So nothing is saved, the same career always gives
 * the same posts, and a post never says more than everybody in the league would know. Nobody jokes
 * about an injury, a suspension or a player's life. The jokes are about clubs.
 */
export type Voice = {
  name: string;
  handle: string;
  kind: "Insider" | "Analyst" | "Bait" | "Fan" | "Club" | "League" | "Memes";
  about: string;
  /** A fan or a club's own account */
  clubId?: string;
};
export type Graphic =
  | { kind: "final"; rows: { clubId: string; goals: number; shots: number }[]; finish: string }
  | { kind: "wall"; shots: number; goals: number; clubId: string }
  | { kind: "lead"; clubId: string; peak: number; final: number }
  | { kind: "press"; headline: string; kicker: string }
  | { kind: "table"; rows: [string, number, string][] };
export type Meme =
  /** A poster for something a club lost last night */
  | { kind: "missing"; clubId: string; what: string; seen: string }
  /** Two bars. The numbers are real, the chart is not fair. */
  | { kind: "chart"; head: string; rows: [string, number, SocialMention[]?][]; note: string }
  /** Results as a weather forecast */
  | { kind: "weather"; clubId: string; days: { day: string; won: boolean }[]; next: string }
  /** What a contract costs in all */
  | { kind: "receipt"; clubId: string; rows: [string, string, SocialMention[]?][]; total: string }
  /** The score at two moments of one game */
  | { kind: "panels"; clubId: string; panels: [string, string][] };
export type Reply = { who: Voice; text: string; mentions?: SocialMention[] };
export type Post = {
  id: string;
  date: string;
  who: Voice;
  text: string;
  mentions?: SocialMention[];
  /** Said as a rumour, not as news */
  rumour?: boolean;
  clubs: string[];
  playerId?: string;
  gameId?: string;
  about?: Subject;
  graphic?: Graphic;
  meme?: Meme;
  likes: number;
  shares: number;
  replies: Reply[];
};

/*
 * Parodies of well-known accounts. Each has the format of the original, a name that is plainly a
 * joke, and jokes about how it posts, never about the person's life.
 */
const voice = (name: string, handle: string, kind: Voice["kind"], about: string): Voice => ({
  name,
  handle,
  kind,
  about,
});
const baked = voice(
  "Elliot Bakedman",
  "@33Hunches",
  "Insider",
  "33 hunches, fresh from the oven. Will not say how sure he is.",
);
const burn = voice(
  "Pierre LeBurn",
  "@PierreVLeBurn",
  "Insider",
  "Has it confirmed. Is also told. Is also hearing.",
);
const weekdays = voice(
  "Kevin Weekdays",
  "@KevinWeekdays",
  "Insider",
  "Breaking news, filmed wherever he is standing.",
);
const cereal = voice(
  "Frank Cerealvalli",
  "@FrankCerealvalli",
  "Insider",
  "Part of a balanced breakfast. Has a trade board for everything.",
);
const dredger = voice(
  "Darren Dredger",
  "@DarrenDredger",
  "Insider",
  "Digs deep. Sometimes finds something.",
);
const dump = voice(
  "DumpMyPuck",
  "@DumpMyPucks",
  "Bait",
  "Everything puck. Wrong on purpose, 40 times a day.",
);
const botcher = voice(
  "NHL_Botcher",
  "@NHL_Botcher",
  "Bait",
  "Quotes what somebody else said, minus the important part.",
);
const tictacs = voice(
  "Spittin' Tic Tacs",
  "@SpittinTicTacs",
  "Bait",
  "Four guys, one microphone, no notes.",
);
const stale = voice(
  "JStale",
  "@JStaleHockey",
  "Analyst",
  "Has a card for your favorite player. You will not like it.",
);
const grandpa = voice(
  "Grandpa Slapshot",
  "@NoHelmets1974",
  "Analyst",
  "It was better before. All of it.",
);
const barup = voice("BarUp", "@BarUp", "Memes", "Off the bar and out. Posts it anyway.");
const office = voice("League Office", "@LeagueOffice", "League", "Official news of the league.");
const beat = voice(
  "Nora at the Rail",
  "@RailNotebook",
  "Insider",
  "Game sheets, lineup moves and the last train home.",
);
const radio = voice(
  "The Midnight Change",
  "@MidnightChange",
  "Bait",
  "Local phone lines open until the ice melts.",
);
const sample = voice(
  "Ellis Counts",
  "@EllisCounts",
  "Analyst",
  "Keeps the denominator in the picture.",
);
const crease = voice(
  "Blue Paint Union",
  "@BluePaintUnion",
  "Analyst",
  "A goalie's view from inside the posts.",
);
const scout = voice(
  "Coach Seat 14",
  "@CoachSeat14",
  "Analyst",
  "Watching the affiliate from the cheap seats.",
);
const cap = voice(
  "Terms & Conditions",
  "@TermSheetIce",
  "Analyst",
  "Counts seasons before dollars.",
);
const paper = voice(
  "The Daily Deflection",
  "@DailyDeflection",
  "Memes",
  "Satirical late edition. Printed on discarded lineup cards.",
);
const lucky = voice(
  "Jo, Still Standing",
  "@DontMoveJo",
  "Fan",
  "Won once standing up. Still standing.",
);
const sour = voice("Exit Ramp Ed", "@RampAfterIce", "Fan", "Already in the parking lot.");
const hope = voice("June in October", "@JuneInOctober", "Fan", "Always has a parade route handy.");
const rebuild = voice(
  "Next Year Club",
  "@YearAfterNext",
  "Fan",
  "Collects draft picks and patience.",
);
const chalk = voice(
  "The Spare Magnet",
  "@SpareMagnet",
  "Analyst",
  "Asks where the weak-side winger went.",
);
const archive = voice(
  "The Ticket Drawer",
  "@TicketDrawer",
  "Analyst",
  "Keeps every stub. Remembers the last meeting.",
);
export const originalVoices = [
  beat,
  radio,
  sample,
  crease,
  scout,
  cap,
  paper,
  lucky,
  sour,
  hope,
  rebuild,
  chalk,
  archive,
];
export const regulars = [
  ...originalVoices,
  baked,
  burn,
  weekdays,
  dump,
  stale,
  barup,
  cereal,
  dredger,
  botcher,
  tictacs,
  grandpa,
  office,
];
/** Where the news is filmed today */
const places = [
  "a car wash",
  "the shoulder of the highway, hazard lights on",
  "a hotel closet",
  "the barber's chair",
  "aisle 7, next to the soup",
  "an escalator, going the wrong way",
  "my dentist's waiting room",
  "a stranger's wedding",
];

const nick = (c: Club) => c.nickname || c.city;
const the = (c: Club) => "the " + nick(c);
// Local addresses distinguish clubs in the same city and avoid posing as their real feeds.
const handleOf = (c: Club, tag: string) => `@${c.short}.${tag}`;
export const clubVoice = (c: Club): Voice => ({
  name: clubName(c),
  handle: handleOf(c, "club"),
  kind: "Club",
  about: `The account of ${the(c)}.`,
  clubId: c.id,
});
const fanNames: ((c: Club) => string)[] = [
  (c) => `Dave from ${c.city}`,
  (c) => `Tired ${nick(c)} Fan`,
  (c) => `Section 312, ${c.city}`,
  (c) => `${nick(c)} Mom`,
  (c) => `${nick(c)} After Dark`,
  (c) => `Marg in ${c.city}`,
  (c) => `${nick(c)} Copium`,
  (c) => `Fire Everyone ${c.city}`,
  (c) => `${nick(c)} Szn`,
  (c) => `Bob, ${nick(c)} since birth`,
];
export const fanVoice = (c: Club, n: number): Voice => {
  const name = fanNames[n % fanNames.length](c);
  return {
    name,
    handle: handleOf(c, "fan" + ((n % fanNames.length) + 1)),
    kind: "Fan",
    about: `Lives and dies with ${the(c)}.`,
    clubId: c.id,
  };
};

const glad = [
  "PLAN THE PARADE",
  "I have never doubted this group. Please do not look at my old posts.",
  "Best front office in hockey and I will not be taking questions",
  "Called my boss. Not coming in tomorrow.",
  "I would run through a wall for this team",
  "We are so back",
  "Framing this post",
  "Is it too early to talk about a statue",
  "I told my cat and even the cat was impressed",
  "Somebody check on me, I am too happy",
  "Printing the shirts as we speak",
  "My neighbor knocked. I hugged him.",
];
const upset = [
  "My remote is in the lake now",
  "Why do I do this to myself. Every year. Voluntarily.",
  "It is so over",
  "Cancel the rest of the season. Out of respect.",
  "I aged four years reading this",
  "Can I return a team tattoo",
  "This is a character-building franchise. I have enough character.",
  "Turning my phone off until October",
  "My kids are learning new words tonight",
  "Selling my jersey. Barely used. Many tears.",
  "Fine. Everything is fine. I took up gardening.",
  "Trust the process, they said. What process. WHERE",
];
const rival = [
  "Laughing from over here",
  "I would send flowers but I am laughing too hard",
  "Could not happen to a nicer fan base",
  "Screenshotted for later",
  "Oh no. Anyway.",
  "Popcorn is ready",
  "Never delete this account",
];
const shrug = [
  "Source: trust me",
  "So you know nothing. Got it.",
  "My barber said this last week",
  "Big if true",
  "He said the same thing in October",
  "I refreshed 400 times for this",
];

function playerReply(who: Voice, text: string, p: Player): Reply {
  return { who, text, mentions: locateMentions(text, [playerReference(p)]) };
}

type Draft = Omit<Post, "likes" | "shares" | "replies"> & {
  thread?: Reply[];
  weight: number;
  mood?: [Club, "glad" | "upset" | "rival"][];
};
/** Same day, same text. The next one of the day gets the next text, so a busy night has no echo. */
type Turn = <T>(name: string, list: readonly T[]) => T;

const daysBack = 45,
  perDay = 7,
  most = 70;
const marks = [5, 8, 10, 13, 16, 20];

export function feed(l: League): Post[] {
  const since = addDays(l.date, -daysBack);
  const drafts: Draft[] = [];
  const count = new Map<string, number>();
  const turnOn =
    (date: string): Turn =>
    (name, list) => {
      const key = date + name;
      const n = count.get(key) ?? 0;
      count.set(key, n + 1);
      // One step more after every round, or the same day of every round would sound the same.
      const day = daysBetween("2020-01-01", date);
      return list[(day + Math.floor(day / list.length) + n) % list.length];
    };
  const add = (d: Draft) => {
    if (d.date > l.date || d.date < since) return;
    // The user's own club is talked about first, as their own timeline would.
    const player = d.playerId ? l.players[d.playerId] : undefined;
    const mentions =
      d.mentions ?? (player ? locateMentions(d.text, [playerReference(player)]) : []);
    drafts.push({
      ...d,
      ...(mentions.length ? { mentions } : {}),
      weight: d.weight + (d.clubs.includes(l.user) ? 4 : 0),
    });
  };
  games(l, since, turnOn, add);
  if (!l.level) {
    const leagueFirsts = new Map<string, Draft>();
    milestones(l, since, turnOn, leagueFirsts, add);
    recordPosts(l, since, leagueFirsts, add);
    for (const first of leagueFirsts.values()) add(first);
  }
  const story = l.prospectSpotlight;
  if (story && story.draftYear === l.season + 1 && story.asOf <= l.date) {
    const p = l.players[story.playerId];
    const [last, now] = story.evidence;
    const competition = (id: string) => worldLeagues.find((c) => c.id === id)?.name ?? id;
    if (p && !p.real)
      add({
        id: "prospect-watch-" + story.draftYear + "-" + p.id,
        who: scout,
        clubs: [],
        date: story.asOf,
        weight: 15,
        playerId: p.id,
        about: { kind: "player", id: p.id, label: p.name },
        text:
          "Prospect Watch: " +
          p.name +
          " scored " +
          last.points +
          " points in " +
          last.games +
          " games in the " +
          competition(last.league) +
          " last season. This year? " +
          now.points +
          " in " +
          now.games +
          (now.league === last.league ? "" : " in the " + competition(now.league)) +
          ". No. " +
          story.publicRank +
          " on the public production board. Two seasons like that invite generational talk. How much will translate?",
      });
  }
  // A selection has to be on the public record first. No lottery or draft spoilers.
  const draftDate = seasonDates(l.season).draft;
  if (draftDate >= since && draftDate <= l.date)
    for (const p of Object.values(l.players)) {
      if (story?.playerId === p.id && story.draftYear === l.season + 1) continue;
      const text = draftWatch(l, p, draftDate);
      if (text && p.drafted)
        add({
          id: "draft-watch-" + p.drafted.year + "-" + p.id,
          who: scout,
          clubs: [p.drafted.clubId],
          date: draftDate,
          weight: 9,
          playerId: p.id,
          about: { kind: "player", id: p.id, label: p.name },
          text,
        });
    }
  moves(l, since, turnOn, add);
  talk(l, since, turnOn, add);

  const byDay = new Map<string, Draft[]>();
  const recent = new Set<string>();
  const replied = new Set<string>();
  for (const d of drafts) byDay.set(d.date, [...(byDay.get(d.date) ?? []), d]);
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .flatMap(([, list]) =>
      mix(
        list.sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1)),
        recent,
      ),
    )
    .slice(0, most)
    .map((d) => {
      const post = finish(d);
      post.replies = post.replies.filter((r) => {
        if (replied.has(r.text)) return false;
        replied.add(r.text);
        return true;
      });
      return post;
    });
}
/** No account talks all day, and a joke is told once a day. */
function mix(list: Draft[], recent: Set<string>) {
  const said = new Map<string, number>();
  const selected: Draft[] = [];
  for (const d of list) {
    if (d.who === radio && said.has(radio.handle)) continue;
    const format = d.graphic?.kind ?? d.meme?.kind;
    const keys = [d.who.handle, ...(d.gameId ? ["game:" + d.gameId] : [])];
    if ((format && said.has(format)) || keys.some((k) => (said.get(k) ?? 0) >= 2)) continue;
    // Keep the newest copy of a caption. Protect distinct official notices.
    const key = d.who.kind === "League" ? d.id : d.text;
    if (recent.has(key)) continue;
    recent.add(key);
    if (format) said.set(format, 1);
    for (const k of keys) said.set(k, (said.get(k) ?? 0) + 1);
    selected.push(d);
    if (selected.length === perDay) break;
  }
  return selected;
}
function finish({ weight, thread, mood = [], ...d }: Draft): Post {
  const reach = { Insider: 9, League: 5, Memes: 7, Bait: 8, Analyst: 3, Club: 4, Fan: 1 }[
    d.who.kind
  ];
  const likes = Math.round((40 + 900 * trait(d.id, 301)) * reach * (0.4 + weight / 6));
  const replies: Reply[] =
    thread ??
    mood.map(([c, how], i) => ({
      who: fanVoice(c, Math.floor(trait(d.id, 310 + i) * fanNames.length)),
      text: pickBy({ glad, upset, rival }[how], how + i + d.id, 320),
    }));
  if (d.rumour && replies.length < 2 && d.clubs[0])
    replies.push({
      who: voice("Rink Side Rick", "@RinkSideRick", "Fan", ""),
      text: pickBy(shrug, d.id, 330),
    });
  return { ...d, likes, shares: Math.round(likes * (0.08 + 0.2 * trait(d.id, 302))), replies };
}
const pickBy = <T,>(list: readonly T[], id: string, salt: number) =>
  list[Math.floor(trait(id, salt) * list.length)];

/* Last nights */
function games(l: League, since: string, turnOn: (d: string) => Turn, add: (d: Draft) => void) {
  const meetings = new Map<string, Game>();
  const runs = new Map<string, number[]>();
  const played = l.schedule
    .filter((g) => g.result && g.date <= l.date)
    .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
  for (const g of played) {
    const debut = g.result!.debut;
    if (debut && g.date >= since) {
      const p = l.players[debut.playerId];
      if (p && debut.seconds >= 60 && debut.points >= 2 && [g.home, g.away].includes(debut.clubId))
        add({
          id: "debut-" + g.id,
          who: office,
          clubs: [debut.clubId],
          date: g.date,
          weight: 9,
          playerId: p.id,
          about: { kind: "player", id: p.id, label: p.name },
          text:
            "Prospect Watch: " +
            p.name +
            " put up " +
            debut.points +
            " points in " +
            clock(debut.seconds) +
            " for " +
            clubOf(l, debut.clubId).short +
            " in his league debut at 18.",
        });
    }
    const [home, away] = g.result!.score;
    if (home === away && !g.series) {
      runs.delete(g.home);
      runs.delete(g.away);
    }
    const key = [g.home, g.away].sort().join("/");
    if (g.date >= since && home !== away) desk(l, g, meetings.get(key), turnOn(g.date), add);
    meetings.set(key, g);
    if (home !== away && !g.series)
      for (const [id, won] of [
        [g.home, home > away],
        [g.away, away > home],
      ] as [string, boolean][]) {
        const run = runs.get(id) ?? [];
        if (run.length && run[0] > 0 !== won) run.length = 0;
        run.push(won ? 1 : -1);
        runs.set(id, run);
        if (g.date >= since && marks.includes(run.length))
          streakPost(l, clubOf(l, id), g, won, run.length, turnOn(g.date), add);
      }
    if (g.date >= since) gamePost(l, g, turnOn(g.date), add);
  }
}
/** Two teams level at the end leave nobody to laugh at. */
function gamePost(l: League, g: Game, turn: Turn, add: (d: Draft) => void) {
  const r = g.result!,
    [home, away] = r.score;
  if (home === away) return;
  const won = clubOf(l, home > away ? g.home : g.away),
    lost = clubOf(l, home > away ? g.away : g.home);
  const hi = Math.max(home, away),
    lo = Math.min(home, away),
    score = `${hi}–${lo}`;
  const base = { date: g.date, clubs: [won.id, lost.id], gameId: g.id };
  const both: Draft["mood"] = [
    [won, "glad"],
    [lost, "upset"],
  ];

  const series = g.series ? l.series.find((s) => s.id === g.series) : undefined;
  const last = series && l.schedule.filter((x) => x.series === series.id && x.result).at(-1);
  if (series?.winner && last === g)
    add({
      ...base,
      id: "series-" + series.id,
      who: burn,
      weight: 9,
      text: turn("1", [
        `🚨 ${clubName(won)} win the series in ${series.wins[0] + series.wins[1]}. ${clubName(lost)} are done.`,
        `🚨 It is over. ${clubName(won)} go through, ${score} tonight. Handshakes now.`,
      ]),
      mood: both,
    });

  const goals = new Map<string, number>();
  for (const x of r.goals) goals.set(x.player, (goals.get(x.player) ?? 0) + 1);
  const [scorer, n] = [...goals].sort((a, b) => b[1] - a[1])[0] ?? [];
  const star = scorer && n! >= 3 ? l.players[scorer] : undefined;
  const side = scorer && r.goals.find((x) => x.player === scorer)?.clubId;
  if (star && side) {
    const c = clubOf(l, side),
      foe = c === won ? lost : won,
      theirs = r.score[c.id === g.home ? 1 : 0];
    if (n! > theirs && theirs > 0)
      add({
        ...base,
        id: "hat-" + g.id,
        who: barup,
        weight: 6 + n!,
        playerId: star.id,
        text: turn("2", [
          "I made a chart. It took all night.",
          "Peer reviewed by nobody.",
          "Going to hang this one in my living room.",
          "The math is simple. The math is also rude.",
          "I went to school for this.",
        ]),
        meme: {
          kind: "chart",
          head: "Goals tonight",
          rows: [
            [star.name, n!, locateMentions(star.name, [playerReference(star)])],
            [`Everybody on ${the(foe)}`, theirs],
          ],
          note: "Source: I watched it",
        },
        mood: [[foe, "upset"]],
      });
    else
      add({
        ...base,
        id: "hat-" + g.id,
        who: clubVoice(c),
        weight: 5 + n!,
        playerId: star.id,
        text: turn("3", [
          `🧢🧢🧢 ${star.name} with ${n} goals against ${the(foe)}. Yes, you get your hat back. No, we do not know when.`,
          `${n} goals for ${star.name}. The ice crew asks for your patience and maybe a rake.`,
          `${star.name}. ${n} goals. Hats everywhere. Final score ${score}.`,
        ]),
        mood: [[c, "glad"]],
      });
  }

  const blow = (): [Voice, string] =>
    turn<[Voice, string]>("blowout", [
      [dump, `${nick(lost)} fans have been VERY quiet since this ${score} happened 🤫`],
      [
        grandpa,
        `${score}. In my day you apologized after a game like that. In person. On a train.`,
      ],
      [
        tictacs,
        `${score}?! ${nick(lost)}, boys, what are we doing out there. Beauty of a bus ride home.`,
      ],
      [dump, `${score}. Send ${the(lost)} to the minors. ALL of them. The mascot too.`],
      [
        grandpa,
        `Lost ${lo}–${hi}, and ${the(lost)} will tell you the ice was bad. We PLAYED on bad ice. We liked it.`,
      ],
    ]);
  // The worst moment of the winner
  let at = [0, 0],
    worst = [0, 0];
  const w = won.id === g.home ? 0 : 1;
  for (const x of r.goals) {
    at = x.clubId === g.home ? [at[0] + 1, at[1]] : [at[0], at[1] + 1];
    if (at[1 - w] - at[w] > worst[1 - w] - worst[w]) worst = at;
  }
  const down = worst[1 - w] - worst[w];
  if (down >= 3)
    add({
      ...base,
      id: "back-" + g.id,
      who: barup,
      weight: 5 + down,
      text: turn("4", [
        `${nick(lost)} fans who left early to celebrate, a short story.`,
        `Never leave early. Never go to bed. Never trust a ${worst[1 - w]}–${worst[w]} lead.`,
        `This is why we do not post the final score in the second period.`,
      ]),
      meme: {
        kind: "panels",
        clubId: lost.id,
        panels: [
          ["How it started", `${worst[1 - w]}–${worst[w]}`],
          ["How it ended", `${lo}–${hi}`],
        ],
      },
      mood: both,
    });
  else if (hi - lo >= 6)
    add({
      ...base,
      id: "lost-" + g.id,
      who: barup,
      weight: 3 + hi - lo,
      text: turn("5", [
        "Please share. The family is worried.",
        "If found, do not approach. It will only back up and screen the goalie.",
        "Reward: one used roll of hockey tape.",
        "Answers to its name, but not to a pass across the middle.",
        "Check your garage. Check your neighbor's garage.",
      ]),
      meme: {
        kind: "missing",
        clubId: lost.id,
        what: `The defense of ${the(lost)}`,
        seen: `Last seen before a ${score} night against ${the(won)}`,
      },
      mood: both,
    });
  else if (hi - lo >= 5) {
    const blowout = blow();
    add({
      ...base,
      id: "big-" + g.id,
      who: blowout[0],
      weight: hi - lo,
      text: blowout[1],
      mood: [[lost, "upset"]],
    });
  } else if (lo === 0 && r.goalies && r.finish !== "SO") {
    const goalie = l.players[r.goalies[w]];
    if (goalie)
      add({
        ...base,
        id: "zero-" + g.id,
        who: clubVoice(won),
        weight: 3,
        playerId: goalie.id,
        text: turn("7", [
          `${goalie.name} gets the decision. ${score}, a team shutout.`,
          `🧱 ${goalie.name}. That is the post.`,
          `${goalie.name} gets the win. ${r.shots[1 - w]} shots against the club. ${score}.`,
          `Closed: the net. Open: never. Thank you, ${goalie.name}.`,
          `Shots against ${the(won)}: ${r.shots[1 - w]}. Goals: we checked twice. None.`,
        ]),
        mood: [[won, "glad"]],
      });
  }
  // The user's own game is always talked about.
  if (base.clubs.includes(l.user)) {
    const mine = clubOf(l, l.user),
      foe = mine === won ? lost : won,
      n = Math.floor(trait(g.id, 340) * fanNames.length);
    add({
      ...base,
      id: "own-" + g.id,
      who: fanVoice(mine, n),
      weight: 2,
      text:
        mine === won
          ? turn("8", [
              `${score} over ${the(foe)}. I will be unbearable at work tomorrow.`,
              `WIN. ${score}. That is it. That is the post.`,
              `Beat ${the(foe)} ${score}. Same seat, same socks, same sandwich next game. Do not touch anything.`,
              r.finish === "REG"
                ? `${score}. Never in doubt. (It was in doubt.)`
                : `${score}, and it needed extra time. My watch called an ambulance.`,
              `Another win. ${score}. The GM may sleep tonight.`,
            ])
          : turn("9", [
              `Lost ${lo}–${hi} to ${the(foe)}. I turned it off. I turned it on again. Still lost.`,
              `${lo}–${hi}. Somebody tell the GM the phone works in both directions.`,
              r.finish === "REG"
                ? `${lo}–${hi} against ${the(foe)}. I pay for this. With money.`
                : `Lost ${lo}–${hi} after regulation. The scenic route to the same place.`,
              `My dog left the room in the second period. ${lo}–${hi}. Good judge of hockey, that dog.`,
              `${the(foe).replace("the", "The")} again. ${lo}–${hi}. I am not angry, I am just going to stand in the garage.`,
            ]),
      mood: mine === won ? [[foe, "upset"]] : [[foe, "rival"]],
    });
  }
}
function streakPost(
  l: League,
  c: Club,
  g: Game,
  won: boolean,
  n: number,
  turn: Turn,
  add: (d: Draft) => void,
) {
  const base = { date: g.date, clubs: [c.id], id: `run-${c.id}-${g.id}` };
  const last = l.schedule
    .filter((x) => x.result && !x.series && [x.home, x.away].includes(c.id) && x.date <= g.date)
    .slice(-5);
  const about: Subject = { kind: "page", page: "League", tab: "Standings" };
  if (won && n < 8)
    add({
      ...base,
      about,
      who: stale,
      weight: 3 + n / 2,
      text: turn("10", [
        `${n} in a row for ${the(c)}. My model gave this a small chance. My model is in its room, thinking.`,
        `${nick(c)}: ${n} straight wins. Regression is coming. It is always coming. It has my address.`,
        `${n} wins in a row for ${the(c)}. The spreadsheet has turned green and I cannot turn it back.`,
      ]),
      mood: [[c, "glad"]],
    });
  else
    add({
      ...base,
      about,
      who: barup,
      weight: 3 + n / 2,
      text: won
        ? turn("11", [
            `${n} in a row. Sunscreen is recommended in ${c.city}.`,
            `Forecast for ${c.city}: ${n} wins and no clouds.`,
          ])
        : turn("12", [
            `Bring an umbrella to ${c.city}. And maybe a second goalie.`,
            `${n} losses in a row for ${the(c)}. Experts expect weather.`,
            `If you live in ${c.city}, stay inside. If you play there, that seems to be the plan already.`,
          ]),
      meme: {
        kind: "weather",
        clubId: c.id,
        days: last.map((x) => {
          const [h, a] = x.result!.score;
          return { day: weekday(x.date), won: h > a === (x.home === c.id) };
        }),
        next: won ? "More of the same" : "Help is not expected",
      },
      mood: [[c, won ? "glad" : "upset"]],
    });
}
const weekday = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

/* Trades, contracts and what the league does */
const contract = /^(.+), (\d+) years? at (\$\S+)$/;
function moves(l: League, since: string, turnOn: (d: string) => Turn, add: (d: Draft) => void) {
  // A name two players share is left without a player, since the text does not say who.
  const names = nameIndex(l);
  const same = new Map<string, number>();
  // The oldest first, so a move made later today does not change what was said this morning.
  for (const m of l.moves.filter((m) => m.date >= since && m.date <= l.date).reverse()) {
    const clubs = m.clubs.filter((id) => clubOf(l, id));
    const c = clubs[0] ? clubOf(l, clubs[0]) : undefined;
    if (!c) continue;
    const key = `${m.kind}-${m.date}-${m.text}`,
      again = same.get(key) ?? 0;
    same.set(key, again + 1);
    const base = { id: again ? key + again : key, date: m.date, clubs },
      turn = turnOn(m.date);
    const references = m.participants?.map(playerReference);
    const recorded = m.participants?.[0];
    const playerId = (name: string) => recorded?.id ?? names.get(name)?.id;
    const addMove = (post: Draft) =>
      add({ ...post, mentions: references ? locateMentions(post.text, references) : [] });
    if (m.kind === "Recall" && m.text.endsWith(" recalled")) {
      const name = m.text.slice(0, -9);
      addMove({
        ...base,
        who: beat,
        weight: 3,
        playerId: playerId(name),
        text: turn("recall", [
          `Roster note from ${c.city}. ${name} recalled.`,
          `${clubName(c)} recall ${name}. Watch the warmup lines.`,
          `On the wire today, ${name} up for ${the(c)}.`,
          `One more stall to set up in ${c.city}. ${name} recalled.`,
          `${name} gets the call from ${the(c)}. No line guesses from me.`,
        ]),
        thread: [
          {
            who: scout,
            text: turn("scout", [
              "Give the new arrival a shift with the puck.",
              "I want to see the first change on the fly.",
              "A call-up is a chance. Ice time is the next question.",
              "Do they get a look on special teams?",
              "I’ll be watching the first shift after a mistake.",
            ]),
          },
        ],
      });
    } else if (m.kind === "Trade" && clubs[1]) {
      const to = clubOf(l, clubs[1]);
      const [sent = "", back = ""] = m.text.replace(/^.+? send /, "").split(` for `);
      const big = [...names]
        .filter(([name, p]) => p && m.text.includes(name))
        .map(([, p]) => p!)
        .sort((a, b) => m.text.indexOf(a.name) - m.text.indexOf(b.name))[0];
      const size = big ? 2 : 0;
      const goes = sent.replace(/ to \S+$/, "");
      const for_ = back ? ` for ${back}` : "";
      const [who, text] = turn<[Voice, string]>("trade", [
        [
          weekdays,
          `Breaking News 🚨📰 I'm told ${the(to)} get ${goes} from ${the(c)}${for_}. Coming to you live from ${turn("place", places)}.`,
        ],
        [
          burn,
          `Trade: ${goes} to ${clubName(to)}. ${back ? `${back} to ${clubName(c)}. ` : ""}Confirmed. Also confirmed by the person I confirmed it with.`,
        ],
        [
          cereal,
          `Sources: ${clubName(to)} acquire ${goes}${for_}. Was number 4 on my trade board. The board had 90 names.`,
        ],
        [
          baked,
          `${goes} to ${the(to)}${for_}. I thought there was a chance of this. I also thought there was a chance of not this.`,
        ],
        [
          dredger,
          `Hearing ${nick(c)} and ${nick(to)} have a deal. Out: ${goes}. ${back ? `In: ${back}. ` : ""}Stay tuned. For what, I cannot say.`,
        ],
        [
          tictacs,
          `BOYS. ${goes} to ${the(to)}${for_}. We have to record again. We just finished recording.`,
        ],
      ]);
      addMove({
        ...base,
        who,
        weight: 3 + size,
        thread:
          big &&
          sent.includes(big.name) &&
          big.career.some((line) => line.clubId === to.id && line.season < l.season && line.gp > 0)
            ? [
                {
                  who: archive,
                  text: `Welcome back, ${big.name}. I still have the old ${to.short} sweater.`,
                },
              ]
            : undefined,
        playerId: recorded?.id ?? big?.id,
        about: { kind: "page", page: "Trades", tab: "Log" },
        text,
        mood: big
          ? [
              [sent.includes(big.name) ? to : c, "glad"],
              [sent.includes(big.name) ? c : to, "upset"],
            ]
          : [],
      });
    } else if (m.kind === "Signing" || m.kind === "Extension") {
      const [, name, years, price] = m.text.match(contract) ?? [];
      const subject = name ? playerId(name) : undefined,
        salary = price ? parseMoney(price.replace("$", "")) : null;
      if (!name || !salary || salary < 2_000_000) continue;
      const stays = m.kind === "Extension",
        n = Number(years);
      const term = `${n} year${n > 1 ? "s" : ""}`;
      const receiptName = references ? locateMentions(name, references) : undefined;
      const thread = [
        {
          who: cap,
          text: turn("cap", [
            `${price} per season. I’m looking at year ${n}.`,
            `Budget for ${price} each year. Which slot gets squeezed?`,
            `My question for ${c.city} is what the next renewal costs.`,
            `Put ${money(salary * n)} on the ledger over ${term} at that rate.`,
            `Fine with the annual number. Would you give them ${term}?`,
          ]),
        },
      ];
      if (salary >= 9_000_000)
        add({
          ...base,
          who: barup,
          weight: 5 + salary / 3_000_000,
          playerId: subject,
          thread,
          text: turn("14", [
            "Keep your receipt. Returns are not accepted.",
            "Would you like a bag for that?",
            "The card machine needed a minute.",
          ]),
          meme: {
            kind: "receipt",
            clubId: c.id,
            rows: [receiptName ? [name, price, receiptName] : [name, price], ["Seasons", "× " + n]],
            total: money(salary * n),
          },
          mood: [[c, "glad"]],
        });
      else {
        const [who, text] = turn<[Voice, string]>("deal", [
          [
            burn,
            `${name} ${stays ? "stays with" : "signs with"} ${clubName(c)}. ${term}, ${price} AAV. Pending the usual pen.`,
          ],
          [
            cereal,
            `${clubName(c)} and ${name}: ${term} x ${price}. My model had it within a few million.`,
          ],
          [
            baked,
            `So ${name} ${stays ? "is staying put" : "has a new home"}. ${clubName(c)}, ${term} at ${price}. I think both sides are happy. I think.`,
          ],
          [
            stale,
            `${name} at ${price} for ${term}. I ran the numbers. The numbers asked me to leave them alone.`,
          ],
          [
            weekdays,
            `Breaking News 🚨📰 I'm told ${name} ${stays ? "stays with" : "is off to"} ${the(c)}, ${term} at ${price}. Filmed in ${turn("place", places)}.`,
          ],
          [
            dredger,
            `${name}, ${clubName(c)}, ${term} at ${price}. This has been in the works since it started.`,
          ],
        ]);
        addMove({
          ...base,
          who,
          weight: 1 + salary / 2_000_000,
          playerId: subject,
          thread,
          text,
          mood: [[c, "glad"]],
        });
      }
    } else if (m.kind === "Waiver claim") {
      const name = m.text.split(" claimed by ")[0],
        to = clubOf(l, clubs.at(-1)!);
      addMove({
        ...base,
        who: baked,
        weight: 1,
        playerId: playerId(name),
        text: turn("claim", [
          `${name} is claimed on waivers by ${clubName(to)}. Do not sleep on a waiver claim. I did once, and I slept very badly.`,
          `${clubName(to)} claim ${name}. Small move. Or is it? It is. But is it?`,
          `${name} to ${clubName(to)} on waivers. Hunch number 21, and nobody believed me. Nobody asked, either.`,
        ]),
      });
    } else if (m.kind === "Suspension")
      // Only what happened. Nobody jokes about it.
      addMove({
        ...base,
        who: office,
        weight: 1.5,
        playerId: playerId(m.text.split(", ")[0]),
        text: `Suspension: ${m.text}.`,
      });
    else if (m.kind === "Staff" && m.text.endsWith(" hired as head coach")) {
      const name = m.text.replace(/ hired as head coach$/, "");
      const coach = l.staff.find(
        (s) => s.clubId === c.id && s.role === "Head coach" && s.name === name,
      );
      const former = coach?.playerId ? l.players[coach.playerId] : undefined;
      const text = `🚨 ${clubName(c)} have a new head coach: ${name}. The whiteboard has been ordered.`;
      const reference = former
        ? playerReference({ id: former.id, name })
        : clubReference(c.id, name);
      add({
        ...base,
        who: dredger,
        weight: 6,
        about: { kind: "page", page: "League", tab: "Clubs" },
        text,
        mentions: locateMentions(text, [reference]),
        mood: [[c, "glad"]],
      });
    } else if (m.kind === "Draft") {
      const [, at, name] = m.text.match(/^(\d+)\. .+ select (.+)$/) ?? [];
      if (!name) continue;
      const first = Number(at) === 1;
      addMove({
        ...base,
        who: Number(at) <= 3 ? weekdays : clubVoice(c),
        weight: first ? 12 : Math.max(2, 9 - Number(at) / 4),
        playerId: playerId(name),
        about: { kind: "page", page: "Draft" },
        text: first
          ? `Breaking News 🚨📰 ${name} goes FIRST to ${clubName(c)}. A new sweater, a big hat and no sleep.`
          : turn("pick", [
              `With pick ${at}, ${clubName(c)} select ${name}. Welcome!`,
              `Pick ${at}: ${name} to ${the(c)}. Mom is crying. Dad is crying. The scout is crying.`,
              `${name} pulls on the sweater. Pick ${at}, ${clubName(c)}.`,
              `Number ${at}, ${name}, ${clubName(c)}. Somewhere a scout says he had this kid first.`,
            ]),
        mood: [[c, "glad"]],
      });
    }
  }
}

/** Who heard it first. The same insider comes back to it later. */
const teller = (r: Rumor) =>
  r.kind === "unhappy" ? baked : pickBy([burn, cereal, dredger], r.playerId + r.date, 350);
/* Rumours, rankings and the days everybody waits for */
function talk(l: League, since: string, turnOn: (d: string) => Turn, add: (d: Draft) => void) {
  for (const r of l.rumors ?? []) {
    if (r.date > l.date) continue;
    const p = l.players[r.playerId],
      c = clubOf(l, r.clubId);
    if (!p || !c) continue;
    const base = { clubs: [c.id], playerId: p.id },
      id = `${r.playerId}-${r.date}`;
    if (r.date >= since && r.date <= l.date)
      add({
        ...base,
        id: "whisper-" + id,
        date: r.date,
        who: teller(r),
        weight: 11,
        rumour: true,
        text:
          r.kind === "shopped"
            ? turnOn(r.date)("shopped", [
                `Hearing ${clubName(c)} are quietly taking calls about ${p.name}. Nobody will say it out loud. ${r.why}.`,
                `Keep an eye on this one. ${p.name} is not on the block in ${c.city}, but teams have been told to call. ${r.why}.`,
              ])
            : turnOn(r.date)("unhappy", [
                `Okay. I want to be careful here. The word I get is that ${p.name} ${r.why}. No trade request. Not yet. I did not like how "not yet" was said to me.`,
                `File this one away: ${p.name} ${r.why}. ${clubName(c)} know. Now you know. Please act surprised.`,
              ]),
        mood: [[c, "upset"]],
      });
    // A day later somebody else has the quote, without the careful part.
    const echo = addDays(r.date, 1);
    if (echo >= since && echo <= l.date && (!r.end || echo < r.end.date))
      add({
        ...base,
        id: "echo-" + id,
        date: echo,
        who: botcher,
        weight: 7,
        rumour: true,
        text:
          r.kind === "shopped"
            ? `${teller(r).name} on ${p.name}: “taking calls”`
            : `${teller(r).name} on ${p.name}: “trade request”. (He said there is no trade request. We ran out of room.)`,
        mood: [[c, "upset"]],
      });
    if (!r.end || r.end.date > l.date || r.end.date < since || r.end.how === "over") continue;
    const to = r.end.to ? clubOf(l, r.end.to) : undefined;
    add({
      ...base,
      clubs: to ? [to.id, c.id] : [c.id],
      id: "told-" + id,
      date: r.end.date,
      who: teller(r),
      weight: 9,
      text: to
        ? `About ${p.name}, traded to ${clubName(to)}: ${daysBetween(r.date, r.end.date)} days ago some of you told me to log off. I did not log off.`
        : `There it is. ${p.name} has asked ${the(c)} for a trade. You read it here ${daysBetween(r.date, r.end.date)} days ago, between two ads for my podcast.`,
      mood: to ? [[to, "glad"]] : [[c, "upset"]],
    });
  }
  // Requests of the best players are league news. The others stay between the player and the club.
  for (const n of l.news) {
    if (
      n.kind !== "Trade" ||
      n.date < since ||
      n.date > l.date ||
      !n.playerId ||
      !/ asks .+ for a trade$/.test(n.title)
    )
      continue;
    const p = l.players[n.playerId],
      c = p && l.clubs.find((x) => n.title === `${p.name} asks ${x.short} for a trade`);
    if (
      !p ||
      !c ||
      l.rumors?.some((r) => r.playerId === p.id && r.end?.how === "asked" && r.end.date <= l.date)
    )
      continue;
    add({
      id: `asks-${p.id}-${n.date}`,
      date: n.date,
      who: burn,
      weight: 9,
      clubs: [c.id],
      playerId: p.id,
      text: `🚨 ${p.name} has asked ${clubName(c)} for a trade. Confirmed. Every phone I own is ringing, including the toy one.`,
      mood: [[c, "upset"]],
    });
  }
  for (const n of l.news) {
    if (n.title === "The playoffs are set" && n.kind === "League") {
      const series = l.series.find((s) => s.round === 1 && s.clubs.includes(l.user));
      if (series) {
        const [a, b] = series.clubs.map((id) => clubOf(l, id));
        add({
          id: "bracket-" + n.date,
          who: beat,
          clubs: [...series.clubs],
          date: n.date,
          weight: 9,
          text: `Playoff field confirmed. ${clubName(a)} and ${clubName(b)} meet in round one.`,
          about: { kind: "page", page: "League", tab: "Playoffs" },
          thread: [{ who: hope, text: "I’ve cleared the calendar." }],
        });
      }
    }
    if (
      n.title === "Draft day" &&
      n.kind === "Scouting" &&
      l.draft?.order[0] &&
      n.date === seasonDates(l.season).draft
    ) {
      const club = clubOf(l, l.draft.order[0]);
      add({
        id: "draw-" + n.date,
        who: office,
        clubs: [club.id],
        date: n.date,
        weight: 9,
        text: `Lottery results are in. The first slot belongs to the original ${club.short} pick. Check the draft order for its current owner.`,
        about: { kind: "page", page: "Draft" },
        thread: [{ who: rebuild, text: "Finally, a reason to put the mock drafts side by side." }],
      });
    }
  }
  // Publish only the filed scoring line. Never copy a private scouting message.
  for (const g of l.cup?.games ?? []) {
    const line = g.standout;
    if (
      !g.score ||
      !line ||
      ![line.goals, line.assists].every((n) => Number.isInteger(n) && n >= 0) ||
      line.goals + line.assists < 4
    )
      continue;
    const p = l.players[line.playerId];
    if (!p || ![g.home, g.away].includes(p.nation) || !l.cup?.teams[p.nation]?.includes(p.id))
      continue;
    add({
      id: "wjc-" + g.id + "-" + p.id,
      about: p.status === "pool" ? { kind: "player", id: p.id, label: p.name } : undefined,
      who: office,
      weight: 9,
      clubs: [],
      date: g.date,
      playerId: p.id,
      text: `World Juniors · ${g.stage}: ${p.name} recorded ${line.goals} G and ${line.assists} A for ${p.nation} against ${p.nation === g.home ? g.away : g.home}.`,
    });
  }
  const monday = lastMonday(l.date);
  const regular = l.phase === "Regular season";
  // The public block has no timestamp. Show only a current snapshot.
  const snapshot = l.date;
  for (const id of l.block.slice(0, 1)) {
    const p = l.players[id];
    if (!p || p.clubId !== l.user || !["Regular season", "Free agency", "Draft"].includes(l.phase))
      continue;
    const c = clubOf(l, l.user);
    add({
      id: `block-${id}-${snapshot}`,
      date: snapshot,
      who: baked,
      weight: 5,
      rumour: true,
      clubs: [c.id],
      playerId: id,
      text: turnOn(snapshot)("18", [
        `${nick(c)} are listening on ${p.name}. Listening is not talking. Talking is not dealing. But it is listening.`,
        `${p.name} is on the public block in ${c.city}. Who should call?`,
        `Hunch number 7: ${p.name} is in play. ${nick(c)} have not hung up on anybody yet.`,
      ]),
      mood: [[c, "upset"]],
    });
  }
  const dates = seasonDates(l.season);
  if (regular)
    for (const day of [monday, addDays(monday, -7), addDays(monday, -14)]) {
      const before = l.schedule.filter((g) => g.result && !g.series && g.date < day);
      if (before.length < l.clubs.length * 5) continue;
      const rows = tabulate(
        l,
        before.map((g) => ({
          home: g.home,
          away: g.away,
          score: g.result!.score,
          finish: g.result!.finish,
        })),
      );
      const week = Math.floor(daysBetween("2020-01-06", day) / 7);
      [2, 5].forEach((later, i) => bait(l, addDays(day, later), week * 2 + i, rows, before, add));
      const top = rows.slice(0, 5).map((r, i) => `${i + 1}. ${clubName(clubOf(l, r.clubId))}`);
      const end = clubOf(l, rows.at(-1)!.clubId);
      add({
        id: "rank-" + day,
        graphic: {
          kind: "table",
          rows: rows.slice(0, 4).map((r) => [clubOf(l, r.clubId).short, r.pts, r.clubId]),
        },
        date: day,
        who: stale,
        weight: 4,
        clubs: [rows[0].clubId],
        about: { kind: "page", page: "League", tab: "Standings" },
        text: `Monday rankings. ${top.join("  ")}. ${clubName(end)} sit last with ${rows.at(-1)!.pts} points.`,
        mood: [
          [clubOf(l, rows[0].clubId), "glad"],
          [end, "upset"],
        ],
      });
    }
  const days: [string, Voice, string, Subject][] = [
    [
      regularOpener(l),
      grandpa,
      "Opening night. Hockey is back. I have been ready since April and dressed since noon.",
      { kind: "page", page: "Calendar" },
    ],
    [
      addDays(dates.deadline, -7),
      baked,
      "One week to the trade deadline. I have not slept. I have four phones. One of them is a calculator.",
      { kind: "page", page: "Trades", tab: "Trade" },
    ],
    [
      dates.deadline,
      burn,
      "🚨 Deadline day. 🚨 That is all I have so far. 🚨",
      { kind: "page", page: "Trades", tab: "Trade" },
    ],
    [
      dates.playoffs,
      grandpa,
      "The playoffs. Nobody shaves, nobody sleeps, nobody is hurt, just ask them. Best time of the year.",
      { kind: "page", page: "League", tab: "Playoffs" },
    ],
    [
      addDays(dates.draft, -3),
      baked,
      "Three days to the draft. Everybody tells me they love their pick. Everybody. That cannot be right.",
      { kind: "page", page: "Draft" },
    ],
    [
      dates.market,
      burn,
      "🚨 Free agency is open. Follow me, turn on alerts, cancel your plans. 🚨",
      { kind: "page", page: "Free agents", tab: "Available" },
    ],
  ];
  for (const [date, who, text, about] of days)
    if (date >= since && date <= l.date)
      add({ id: "day-" + date, date, who, weight: 7, clubs: [], about, text });
  for (const n of l.news) {
    if (n.date < since || n.kind !== "League") continue;
    const champion = l.clubs.find((c) => n.title === `${clubName(c)} are champions`);
    if (champion)
      add({
        id: "cup-" + n.date,
        date: n.date,
        who: clubVoice(champion),
        weight: 14,
        clubs: [champion.id],
        about: { kind: "page", page: "League", tab: "History" },
        text: `WE ARE THE CHAMPIONS. ${n.body} See you at the parade, ${champion.city}. 🏆`,
        mood: [[champion, "glad"]],
      });
    else if (n.title === "New salary cap" || n.title === "Retirements")
      add({
        id: `news-${n.title}-${n.date}`,
        date: n.date,
        who: office,
        weight: 5,
        clubs: [],
        about:
          n.title === "Retirements"
            ? { kind: "page", page: "Statistics", tab: "Leaders" }
            : { kind: "page", page: "Contracts", tab: "League caps" },
        text: n.title === "Retirements" ? `Thank you for the hockey. Retired: ${n.body}` : n.body,
      });
  }
}
/** Twice a week a post made to start a fight. The numbers behind it are right, the conclusion is not. */
function bait(
  l: League,
  date: string,
  nth: number,
  rows: ReturnType<typeof tabulate>,
  before: Game[],
  add: (d: Draft) => void,
) {
  if (date > l.date) return;
  const club = (r: (typeof rows)[number]) => clubOf(l, r.clubId);
  const by = (key: (r: (typeof rows)[number]) => number) =>
    club([...rows].sort((a, b) => key(b) - key(a) || (a.clubId < b.clubId ? -1 : 1))[0]);
  const shots = new Map<string, number>();
  for (const g of before)
    [g.home, g.away].forEach((id, i) =>
      shots.set(id, (shots.get(id) ?? 0) + g.result!.shots[1 - i]),
    );
  const attack = by((r) => -r.gf / r.gp),
    defense = by((r) => (shots.get(r.clubId) ?? 0) / r.gp),
    goalies = by((r) => r.ga / Math.max(1, shots.get(r.clubId) ?? 0)),
    first = club(rows[0]),
    second = club(rows[1]),
    last = club(rows.at(-1)!);
  const goals = new Map<string, number>();
  for (const g of before)
    for (const x of g.result!.goals) goals.set(x.player, (goals.get(x.player) ?? 0) + 1);
  const [a, b] = [...goals]
    .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
    .slice(0, 2)
    .map(([id, n]) => ({ p: l.players[id], n }));
  type Take = Pick<
    Draft,
    "text" | "mentions" | "clubs" | "mood" | "thread" | "gameId" | "playerId"
  >;
  const takes: Take[] = [
    {
      text: `Give me a league-minimum goalie over another big-ticket signing for ${the(defense)}. Spend that money on a shutdown pair. Look at how many shots they give up.`,
      clubs: [defense.id],
      mood: [[defense, "upset"]],
    },
    {
      text: `First place is fooling everyone. I have ${the(first)} going out in round one. Give me ${the(second)} in a seven-game series.`,
      clubs: [first.id, second.id],
      mood: [
        [first, "upset"],
        [second, "rival"],
      ],
    },
    {
      text: `Last place and still waiting for a turnaround? I’d shop every pending free agent on ${the(last)} today.`,
      clubs: [last.id],
      mood: [[last, "upset"]],
    },
    {
      text: `I’d trade a first-rounder for a finisher if I ran ${the(attack)}. Nobody scores fewer goals per game. Waiting for the draft won’t fix this season.`,
      clubs: [attack.id],
      mood: [[attack, "upset"]],
    },
    {
      text: `If ${the(goalies)} are keeping both goalies, they’re betting the season on a bounce-back. I’d make a change before the next puck drop.`,
      clubs: [goalies.id],
      mood: [[goalies, "upset"]],
    },
    ...(a?.p && b?.p ? [scorerDebate(a, b)] : []),
    {
      text: `I’d take ${the(second)} over ${the(first)} even on the road. Nobody’s handing out playoff wins for finishing first.`,
      clubs: [second.id, first.id],
      mood: [
        [second, "glad"],
        [first, "upset"],
      ],
    },
  ];
  const eventTakes: Take[] = [];
  // Give the game-based arguments the same deadline as the standings snapshot.
  const monday = addDays(date, nth % 2 === 0 ? -2 : -5);
  for (const game of before) {
    if (game.date < addDays(monday, -7)) continue;
    const r = game.result!;
    const [h, a] = r.score;
    if (h === a) continue;
    const win = h > a ? 0 : 1;
    const ids = [game.home, game.away],
      winner = clubOf(l, ids[win]),
      loser = clubOf(l, ids[1 - win]);
    const deficit = r.shots[1 - win] - r.shots[win];
    const score = `${r.score[win]}–${r.score[1 - win]}`;
    const event = { clubs: [winner.id, loser.id], gameId: game.id };
    if (deficit >= 6 && r.score[1 - win] <= 2)
      eventTakes.push({
        ...event,
        text: `${clubName(winner)} win ${score} while giving up ${deficit} more shots than they take. I'd change the next game's breakout before treating that as a winning formula.`,
        thread: [
          {
            who: crease,
            text: `I'd want to see where those ${r.shots[1 - win]} shots came from. A clear look from the point is cheap compared with a pass across the crease.`,
          },
        ],
      });
    if (r.finish === "OT")
      eventTakes.push({
        ...event,
        text: `${clubName(loser)} took ${clubName(winner)} to overtime and lost ${score}. I'd set up for one clean chance in extra time even if it means circling back out of the zone.`,
        thread: [
          {
            who: chalk,
            text: "Once your third skater commits below the puck, the next turnover can be the last thing you see.",
          },
        ],
      });
    const counts = new Map<string, number>();
    for (const goal of r.goals)
      if (goal.clubId === winner.id) counts.set(goal.player, (counts.get(goal.player) ?? 0) + 1);
    const scorer = [...counts].find(([id, n]) => n >= 2 && l.players[id]);
    if (scorer) {
      const [id, n] = scorer,
        player = l.players[id];
      eventTakes.push({
        ...event,
        playerId: id,
        text:
          `${player.name} scored ${n} of ${r.score[win]} for ${clubName(winner)} in the ${score} win. ` +
          [
            "Give that line the first shift next game.",
            "I'd keep that line together through the next road trip.",
            "I'd put that stick on the first power-play unit.",
            "Give that line the offensive-zone draw when it's tied late.",
            "I'd leave that line out after the next icing. Make the tired pair defend one more shift.",
          ][Math.floor(nth / 2) % 5],
        thread: [
          playerReply(
            chalk,
            [
              "Then see what the line does against a fresh top pair. First shift is a different assignment.",
              "I'd try it. Keep an eye on who gets the puck back after the first shot.",
              `Give ${player.name} a second option off the puck. The penalty kill will take away the obvious pass.`,
              "I'd start that trio after a whistle. That's where you can actually pick your matchup.",
              "If their defense clears it off the draw, you've burned the advantage. Use whoever wins the faceoff.",
            ][Math.floor(nth / 2) % 5],
            player,
          ),
        ],
      });
    }
  }

  // One standings debate and one recent game discussion per week when the evidence supports both.
  const candidates = nth % 2 && eventTakes.length ? eventTakes : takes;
  const take = candidates[Math.floor(trait(date + String(l.config.seed), 413) * candidates.length)];
  add({
    ...take,
    id: "bait-" + date,
    date,
    who: [dump, botcher, tictacs][nth % 3],
    weight: 6,
    about: { kind: "page", page: "League", tab: "Standings" },
  });
}

function scorerDebate(a: { p: Player; n: number }, b: { p: Player; n: number }) {
  const text = `Through Sunday, ${a.p.name} has ${a.n} goals and ${b.p.name} has ${b.n}. Tie game, a minute left? Give me ${b.p.name} over ${a.p.name}.`;
  return {
    text,
    clubs: [],
    mentions: locateMentions(text, [a.p, b.p, b.p, a.p].map(playerReference)),
  };
}

/** The Monday on or before a day */
export const lastMonday = (date: string) =>
  addDays(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7));

/** What most of the last week's posts are about, the most liked first */
export function trending(l: League, posts: Post[], n = 6) {
  const since = addDays(l.date, -7),
    score = new Map<string, { likes: number; posts: number }>();
  for (const p of posts) {
    if (p.date < since) continue;
    for (const id of p.clubs) {
      const x = score.get(id) ?? { likes: 0, posts: 0 };
      score.set(id, { likes: x.likes + p.likes, posts: x.posts + 1 });
    }
  }
  return [...score]
    .sort((a, b) => b[1].likes - a[1].likes || (a[0] < b[0] ? -1 : 1))
    .slice(0, n)
    .map(([clubId, x]) => ({ clubId, ...x }));
}
/** 940, 12.4K */
export const countText = (n: number) =>
  n < 1000 ? String(n) : (n / 1000).toFixed(n < 99_950 ? 1 : 0).replace(/\.0$/, "") + "K";

// The two sides of a result. Only the last completed meeting is available to the writer.
function desk(l: League, g: Game, previous: Game | undefined, turn: Turn, add: (d: Draft) => void) {
  const r = g.result!,
    w = r.score[0] > r.score[1] ? 0 : 1;
  const clubs = w ? [g.away, g.home] : [g.home, g.away];
  const [win, loss] = clubs.map((id) => clubOf(l, id));
  const a = nick(win),
    b = nick(loss),
    hi = r.score[w],
    lo = r.score[1 - w],
    score = `${hi}–${lo}`;
  const shots = r.shots[1 - w],
    own = r.shots[w],
    finish = r.finish === "REG" ? "Final" : r.finish === "SO" ? "Shootout" : "Overtime";
  const base = { date: g.date, clubs, gameId: g.id };
  const post = (kind: string, body: Omit<Draft, "date" | "clubs" | "gameId" | "id">) =>
    add({ ...base, id: kind + "-" + g.id, ...body });
  const style = trait(g.id + l.config.seed, 401);
  // Count goals in the log. A shootout decision isn't a shot or a goal against.
  const against = r.goals.filter((x) => x.clubId === loss.id).length;
  if (shots >= 40 && lo <= 2 && against === lo && shots > own) {
    post("crease", {
      who: crease,
      weight: shots >= 50 ? 10 : 6,
      text: turn("crease", [
        `${shots} on target for ${b}. ${a} win ${score}. I need a lie down and I was only counting.`,
        `Final, ${a} ${score}. Someone get the crease crew a chair. ${shots} shots against.`,
        `${b} put ${shots} on goal. ${a} leave with the win. Send the game puck to the blue paint.`,
        `How to win while outshot by ${shots - own}? Start with the net. ${a}, ${score}.`,
        `${own} shots for ${a}, ${shots} for ${b}. Volume alone won’t do it. ${a} win ${score}.`,
      ]),
      graphic: { kind: "wall", shots, goals: against, clubId: win.id },
      thread: [
        {
          who: sample,
          text: `${shots - against} stops on ${shots} shots for ${win.short}. That’s ${(((shots - against) * 100) / shots).toFixed(1)}% tonight. One game, folks.`,
        },
      ],
    });
    return;
  }
  let lead = 0,
    peak = 0;
  for (const x of r.goals) {
    lead += x.clubId === loss.id ? 1 : -1;
    peak = Math.max(lead, peak);
  }
  if (peak === 2 && (style < 0.55 || clubs.includes(l.user))) {
    post("lead", {
      who: paper,
      weight: 5,
      text: turn("lead", [
        `${b} discover a two-goal lead does not come with a warranty.`,
        `Lost property in ${loss.city}. Two goals of breathing room.`,
        `${b} put a lead in storage. Forgot which locker.`,
        `A comfortable evening for ${b}, until the rest of the evening.`,
        `${a} read the score. Asked for a second opinion.`,
      ]),
      graphic: { kind: "lead", clubId: loss.id, peak, final: lo - hi },
      thread: [
        {
          who: chalk,
          text:
            `${a} win ${score}. ` +
            turn("protect", [
              "Up two, would you still send two in on the forecheck?",
              "Is this where you shorten the bench?",
              "Protect the middle or pressure the point?",
              "I’d keep a forward high with a lead like that.",
              "When do you switch to a safer breakout?",
            ]),
        },
      ],
    });
    return;
  }
  if (r.finish !== "REG" || style < 0.29) {
    post("final", {
      who: clubVoice(win),
      weight: r.finish === "REG" ? 2.1 : 4,
      text:
        r.finish === "REG"
          ? turn("final", [
              `That’s the horn! ${a} take it ${score} over ${b}.`,
              `In the books. ${score} against ${the(loss)}. Take a bow, ${win.city}.`,
              `Final against ${the(loss)}. ${score} for the good guys.`,
              `${a} ${hi}, ${b} ${lo}. Save this one for the fridge.`,
              `That’ll do it. ${score} over ${the(loss)}. Thanks for riding with us.`,
            ])
          : turn("extra", [
              `${finish}! ${a} win ${score}. You can breathe now.`,
              `Needed a little longer. Got it done. ${score} over ${b}!`,
              `${finish} belongs to ${win.city}. ${score}!`,
              `Past regulation and worth the wait. ${a} take it ${score}.`,
              `${finish}. One goal between us and ${the(loss)}. That goal is ours.`,
            ]),
      graphic: {
        kind: "final",
        finish,
        rows: [win, loss].map((c, i) => ({
          clubId: c.id,
          goals: i ? lo : hi,
          shots: i ? shots : own,
        })),
      },
      thread:
        r.finish === "REG"
          ? [
              {
                who: lucky,
                text: turn("luck", [
                  "Nobody wash that jersey.",
                  "We scored while I was making tea. I live in the kitchen now.",
                  "Same chair next game. I’ve put a note on it.",
                  "Keeping these socks in the rotation.",
                  "I missed the puck drop. Apparently that's my job now.",
                ]),
              },
            ]
          : [
              {
                who: fanVoice(loss, 1),
                text: turn("rivals", [
                  "Can we go back to when the clock said zero?",
                  "Extra hockey sounded better an hour ago.",
                  "I stayed up for THAT ending?",
                  "I had a perfectly good victory post saved.",
                  "The part after regulation was a mistake.",
                ]),
              },
            ],
    });
    return;
  }
  if (previous && previous.date < g.date && style < 0.58) {
    const old = previous.result!,
      i = previous.home === win.id ? 0 : 1;
    post("stub", {
      who: archive,
      weight: 3.4,
      text:
        `${a} beat ${b} ${score}. Last meeting, ${previous.date.slice(5).replace("-", "/")}, from ${win.short}’s side: ${old.score[i]}–${old.score[1 - i]}. ` +
        turn("stub", [
          "Found the ticket in my coat.",
          "Same two names on the stub.",
          "Both going in the binder.",
          "Kept the program for this.",
          "Filing these two together.",
        ]),
      thread: [
        {
          who: sample,
          text: `${hi + old.score[i]} to ${lo + old.score[1 - i]} on the scoreboard over those two games. Small sample.`,
        },
      ],
    });
    return;
  }
  if (style > 0.93) {
    post("press", {
      who: paper,
      weight: 2.6,
      text: `Late edition • ${a} beat ${b} ${score}.`,
      graphic: {
        kind: "press",
        headline: turn("press", [
          `${b} demand recount of good intentions`,
          `${a} retain exclusive rights to last laugh`,
          `${b} launch search for alternate ending`,
          `${a} declare tomorrow a great day to wear a jersey`,
          `${b} petition for best of three evenings`,
        ]),
        kicker: `${loss.city} • Sports satire`,
      },
      thread: [{ who: sour, text: `Already halfway home. Still ${score}?` }],
    });
    return;
  }
  if (style > 0.78) {
    const who = fanVoice(loss, 1);
    post("ride", {
      who,
      weight: 2.2,
      text: turn("ride", [
        `${b} lose ${lo}–${hi}. I’ve spent the walk home arguing with a perfectly innocent mailbox.`,
        `Checked the score again on the bus. Still ${lo}–${hi} for ${b}. I admire my optimism.`,
        `${a} win ${score}. I’m putting the ${loss.short} mug at the back of the cupboard for a bit.`,
        `${b} lose ${lo}–${hi}. The dog brought me the leash at the final horn. Good read.`,
        `${lo}–${hi}. Excellent night to take the long route home from the ${b} game.`,
      ]),
      thread: [
        {
          who: fanVoice(win, 2),
          text: turn("away", [
            "Want my spare ticket for the rematch?",
            "I was hoping for a longer postgame show.",
            "Saving this one for the next group chat.",
            "You can borrow my scarf if you want.",
            "Same time next meeting?",
          ]),
        },
      ],
    });
    return;
  }
  post("desk", {
    who: radio,
    weight: 2.3,
    text:
      `${a} win ${score}. Shots: ${win.short} ${own}, ${loss.short} ${shots}. ` +
      turn("lines", [
        "Phone lines open. How do you get inside on that defense?",
        "Would you trade a point shot for another pass?",
        "Who gets the next offensive-zone start?",
        "Where would you put the extra attacker?",
        "Do you chase the hit or cut off the outlet?",
      ]),
    thread: [
      {
        who: chalk,
        text: turn("board", [
          "Start by getting a stick to the back post.",
          "One forward high, please. Give the defense an outlet.",
          "I want a screen before the shot.",
          "Try a low cycle and make them turn.",
          "Win the wall first. Then find the middle.",
        ]),
      },
    ],
  });
}

const recordWeight = (e: RecordEvent) =>
  e.kind === "milestone"
    ? 12
    : e.scope === "league"
      ? e.kind === "broken"
        ? 13
        : 11
      : e.kind === "broken"
        ? 9
        : 7;

/** The record book supplies the facts. Only final games visible in this feed can receive a post. */
function recordPosts(
  l: League,
  since: string,
  leagueFirsts: Map<string, Draft>,
  add: (d: Draft) => void,
) {
  if (!l.recordBook?.events.length) return;
  const finals = new Map(
    l.schedule.filter((g) => g.result && g.date >= since && g.date <= l.date).map((g) => [g.id, g]),
  );
  const clubs = new Map(l.clubs.map((c) => [c.id, c]));
  const grouped = new Map<string, RecordEvent[]>();
  const seen = new Set<string>();
  for (const e of l.recordBook.events) {
    const game = finals.get(e.gameId);
    if (
      !game ||
      e.date !== game.date ||
      e.playoffs !== !!game.series ||
      !clubs.has(e.clubId) ||
      (game.home !== e.clubId && game.away !== e.clubId) ||
      seen.has(e.id)
    )
      continue;
    seen.add(e.id);
    const events = grouped.get(game.id) ?? [];
    events.push(e);
    grouped.set(game.id, events);
  }
  for (const [gameId, events] of grouped) {
    events.sort((a, b) => recordWeight(b) - recordWeight(a) || a.id.localeCompare(b.id));
    const headlinesByText = new Map<string, Set<string>>();
    for (const e of headlines(events)) {
      const ids = headlinesByText.get(e.text) ?? new Set<string>();
      ids.add(e.playerId);
      headlinesByText.set(e.text, ids);
    }
    const lines = [...headlinesByText];
    const first = events[0];
    const seasonFirst = leagueFirsts.get(gameId);
    leagueFirsts.delete(gameId);
    const teams = [...new Set([...events.map((e) => e.clubId), ...(seasonFirst?.clubs ?? [])])];
    const league = teams.length > 1 || events.some((e) => e.scope === "league");
    const id = "records-" + gameId;
    const shown = lines.slice(0, 3);
    const text =
      shown.map(([line]) => line).join(" ") +
      (lines.length > 3
        ? " Find " + (lines.length - 3) + " more highlights in the record book."
        : "") +
      (seasonFirst ? " " + seasonFirst.text : "");
    const mentions: SocialMention[] = [];
    let offset = 0;
    for (const [line, ids] of shown) {
      const [id] = ids;
      const name =
        /^(.+?) \([^)]+\) (?:reached|tied|broke) /.exec(line)?.[1] ?? l.players[id]?.name;
      if (ids.size === 1 && name)
        mentions.push(
          ...locateMentions(line, [playerReference({ id, name })]).map((m) => ({
            ...m,
            start: m.start + offset,
          })),
        );
      offset += line.length + 1;
    }
    const seasonPlayer = seasonFirst?.playerId ? l.players[seasonFirst.playerId] : undefined;
    if (seasonFirst && seasonPlayer)
      mentions.push(
        ...locateMentions(seasonFirst.text, [playerReference(seasonPlayer)]).map((m) => ({
          ...m,
          start: m.start + text.length - seasonFirst.text.length,
        })),
      );
    add({
      id,
      gameId,
      date: first.date,
      clubs: teams,
      playerId: first.playerId,
      who: league ? office : clubVoice(clubs.get(first.clubId)!),
      weight: recordWeight(first),
      text,
      mentions,
      thread: [
        {
          who: archive,
          text: pickBy(
            [
              "Saving that ticket with the box score.",
              "I kept the ticket. Now I know what to write on the back.",
              "A good night to have a seat in the building.",
            ],
            id,
            381,
          ),
        },
        ...(seasonFirst?.thread?.slice(0, 1) ?? []),
      ],
    });
  }
}

// Season firsts only. Imported players may have played before this career began.
function milestones(
  l: League,
  since: string,
  turnOn: (date: string) => Turn,
  leagueFirsts: Map<string, Draft>,
  add: (d: Draft) => void,
) {
  for (const [level, schedule] of [
    ["League", l.schedule],
    ["AHL", l.affiliate.schedule],
  ] as const) {
    const scored = new Set<string>();
    for (const g of schedule
      .filter((g) => g.result && !g.series && g.date <= l.date)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
      let posted = false;
      for (const goal of g.result!.goals) {
        if (scored.has(goal.player)) continue;
        scored.add(goal.player);
        const p = l.players[goal.player];
        if (
          posted ||
          !p ||
          g.date < since ||
          goal.clubId !== l.user ||
          (p.drafted ? p.drafted.year < l.season - 3 : l.season - Number(p.birth.slice(0, 4)) > 21)
        )
          continue;
        const c = clubOf(l, goal.clubId),
          where = level === "AHL" ? "AHL" : "league";
        const first: Draft = {
          id: `first${level}-${g.id}-${p.id}`,
          date: g.date,
          clubs: [c.id],
          playerId: p.id,
          gameId: g.id,
          weight: 4.4,
          who: level === "AHL" ? scout : clubVoice(c),
          text:
            `${c.short} • First ${where} goal of the season for ${p.name}. ` +
            turnOn(g.date)("first", [
              "Keep that puck.",
              "A good night to call home.",
              "Get the tape and a marker.",
              "One for the scrapbook.",
              "Here’s to the next one.",
            ]),
          thread: [
            playerReply(hope, `Putting ${p.name} on my watch list.`, p),
            {
              who: rebuild,
              text: p.drafted
                ? `Remember the ${p.drafted.year} draft? This is why I keep those notes.`
                : `Let the kids play. I can wait for the standings.`,
            },
          ],
        };
        if (level === "League") leagueFirsts.set(g.id, first);
        else add(first);
        posted = true;
      }
    }
  }
}
