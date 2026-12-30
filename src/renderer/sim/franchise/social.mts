import { addDays, clubName, clubOf, daysBetween, money, overall, parseMoney } from "./core.mts";
import { seasonDates } from "./create.mts";
import { trait } from "./form.mts";
import { tabulate } from "./records.mts";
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
export type Meme =
  /** A poster for something a club lost last night */
  | { kind: "missing"; clubId: string; what: string; seen: string }
  /** Two bars. The numbers are real, the chart is not fair. */
  | { kind: "chart"; head: string; rows: [string, number][]; note: string }
  /** Results as a weather forecast */
  | { kind: "weather"; clubId: string; days: { day: string; won: boolean }[]; next: string }
  /** What a contract costs in all */
  | { kind: "receipt"; clubId: string; rows: [string, string][]; total: string }
  /** The score at two moments of one game */
  | { kind: "panels"; clubId: string; panels: [string, string][] };
export type Reply = { who: Voice; text: string };
export type Post = {
  id: string;
  date: string;
  who: Voice;
  text: string;
  /** Said as a rumour, not as news */
  rumour?: boolean;
  clubs: string[];
  playerId?: string;
  gameId?: string;
  about?: Subject;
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
export const regulars = [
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
const handleOf = (text: string) => "@" + text.normalize("NFD").replace(/[^A-Za-z0-9]/g, "");
export const clubVoice = (c: Club): Voice => ({
  name: clubName(c),
  handle: handleOf(clubName(c)),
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
    handle: handleOf(name),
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

type Draft = Omit<Post, "likes" | "shares" | "replies"> & {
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
    // The user's own club is talked about first, as their own timeline would.
    drafts.push({ ...d, weight: d.weight + (d.clubs.includes(l.user) ? 4 : 0) });
  };
  games(l, since, turnOn, add);
  moves(l, since, turnOn, add);
  talk(l, since, turnOn, add);

  const byDay = new Map<string, Draft[]>();
  for (const d of drafts) byDay.set(d.date, [...(byDay.get(d.date) ?? []), d]);
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .flatMap(([, list]) =>
      mix(list.sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1))).slice(0, perDay),
    )
    .slice(0, most)
    .map((d) => finish(d));
}
/** No account talks all day, and a joke is told once a day. */
function mix(list: Draft[]) {
  const said = new Map<string, number>();
  const room = (key: string, n: number) => {
    const now = said.get(key) ?? 0;
    said.set(key, now + 1);
    return now < n;
  };
  return list.filter((d) => (!d.meme || room(d.meme.kind, 1)) && room(d.who.handle, 3));
}
function finish({ weight, mood = [], ...d }: Draft): Post {
  const reach = { Insider: 9, League: 5, Memes: 7, Bait: 8, Analyst: 3, Club: 4, Fan: 1 }[
    d.who.kind
  ];
  const likes = Math.round((40 + 900 * trait(d.id, 301)) * reach * (0.4 + weight / 6));
  const replies: Reply[] = mood.map(([c, how], i) => ({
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
  const runs = new Map<string, number[]>();
  const played = l.schedule
    .filter((g) => g.result)
    .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
  for (const g of played) {
    const [home, away] = g.result!.score;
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
            [star.name, n!],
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
  } else if (lo === 0 && r.goalies) {
    const goalie = l.players[r.goalies[w]];
    if (goalie)
      add({
        ...base,
        id: "zero-" + g.id,
        who: clubVoice(won),
        weight: 3,
        playerId: goalie.id,
        text: turn("7", [
          `Nothing gets by ${goalie.name}. ${score}, and a shutout to go with it.`,
          `🧱 ${goalie.name}. That is the post.`,
          `${goalie.name} saw ${r.shots[1 - w]} shots and liked none of them. ${score}.`,
          `Closed: the net. Open: never. Thank you, ${goalie.name}.`,
          `Shots against ${goalie.name}: ${r.shots[1 - w]}. Goals: we checked twice. None.`,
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
  const names = new Map<string, Player | null>();
  for (const p of Object.values(l.players)) names.set(p.name, names.has(p.name) ? null : p);
  const same = new Map<string, number>();
  // The oldest first, so a move made later today does not change what was said this morning.
  for (const m of l.moves.filter((m) => m.date >= since).reverse()) {
    const clubs = m.clubs.filter((id) => clubOf(l, id));
    const c = clubs[0] ? clubOf(l, clubs[0]) : undefined;
    if (!c) continue;
    const key = `${m.kind}-${m.date}-${m.text}`,
      again = same.get(key) ?? 0;
    same.set(key, again + 1);
    const base = { id: again ? key + again : key, date: m.date, clubs },
      turn = turnOn(m.date);
    if (m.kind === "Trade" && clubs[1]) {
      const to = clubOf(l, clubs[1]);
      const [sent = "", back = ""] = m.text.replace(/^.+? send /, "").split(` for `);
      const big = [...names]
        .filter(([name, p]) => p && m.text.includes(name))
        .map(([, p]) => p!)
        .sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1))[0];
      const size = big ? Math.max(0, (overall(big) - 74) / 3) : 0;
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
      add({
        ...base,
        who,
        weight: 3 + size,
        playerId: big?.id,
        about: { kind: "page", page: "Trades", tab: "Log" },
        text,
        mood: big
          ? [
              [big.clubId === to.id ? to : c, "glad"],
              [big.clubId === to.id ? c : to, "upset"],
            ]
          : [],
      });
    } else if (m.kind === "Signing" || m.kind === "Extension") {
      const [, name, years, price] = m.text.match(contract) ?? [];
      const p = name ? names.get(name) : undefined,
        salary = price ? parseMoney(price.replace("$", "")) : null;
      if (!name || !salary || salary < 2_000_000) continue;
      const stays = m.kind === "Extension",
        n = Number(years);
      const term = `${n} year${n > 1 ? "s" : ""}`;
      if (salary >= 9_000_000)
        add({
          ...base,
          who: barup,
          weight: 5 + salary / 3_000_000,
          playerId: p?.id,
          text: turn("14", [
            "Keep your receipt. Returns are not accepted.",
            "Would you like a bag for that?",
            "The card machine needed a minute.",
          ]),
          meme: {
            kind: "receipt",
            clubId: c.id,
            rows: [
              [name, price],
              ["Seasons", "× " + n],
            ],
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
        add({
          ...base,
          who,
          weight: 1 + salary / 2_000_000,
          playerId: p?.id,
          text,
          mood: [[c, "glad"]],
        });
      }
    } else if (m.kind === "Waiver claim") {
      const name = m.text.split(" claimed by ")[0],
        to = clubOf(l, clubs.at(-1)!);
      add({
        ...base,
        who: baked,
        weight: 1,
        playerId: names.get(name)?.id,
        text: turn("claim", [
          `${name} is claimed on waivers by ${clubName(to)}. Do not sleep on a waiver claim. I did once, and I slept very badly.`,
          `${clubName(to)} claim ${name}. Small move. Or is it? It is. But is it?`,
          `${name} to ${clubName(to)} on waivers. Hunch number 21, and nobody believed me. Nobody asked, either.`,
        ]),
      });
    } else if (m.kind === "Suspension")
      // Only what happened. Nobody jokes about it.
      add({
        ...base,
        who: office,
        weight: 1.5,
        playerId: names.get(m.text.split(", ")[0])?.id,
        text: `Suspension: ${m.text}.`,
      });
    else if (m.kind === "Staff" && / hired as head coach$/.test(m.text))
      add({
        ...base,
        who: dredger,
        weight: 6,
        about: { kind: "page", page: "League", tab: "Clubs" },
        text: `🚨 ${clubName(c)} have a new head coach: ${m.text.replace(/ hired.+$/, "")}. The whiteboard has been ordered.`,
        mood: [[c, "glad"]],
      });
    else if (m.kind === "Draft") {
      const [, at, name] = m.text.match(/^(\d+)\. .+ select (.+)$/) ?? [];
      if (!name) continue;
      const first = Number(at) === 1;
      add({
        ...base,
        who: Number(at) <= 3 ? weekdays : clubVoice(c),
        weight: first ? 12 : Math.max(2, 9 - Number(at) / 4),
        playerId: names.get(name)?.id,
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
    const p = l.players[r.playerId],
      c = clubOf(l, r.clubId);
    if (!p || !c) continue;
    const base = { clubs: [c.id], playerId: p.id },
      id = `${r.playerId}-${r.date}`;
    if (r.date >= since)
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
    if (echo >= since && echo <= l.date)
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
    if (!r.end || r.end.date < since || r.end.how === "over") continue;
    const to = r.end.to ? clubOf(l, r.end.to) : undefined;
    add({
      ...base,
      clubs: to ? [to.id, c.id] : [c.id],
      id: "told-" + id,
      date: r.end.date,
      who: teller(r),
      weight: 9,
      text: to
        ? `About ${p.name}, now with ${clubName(to)}: ${daysBetween(r.date, r.end.date)} days ago some of you told me to log off. I did not log off.`
        : `There it is. ${p.name} has asked ${the(c)} for a trade. You read it here ${daysBetween(r.date, r.end.date)} days ago, between two ads for my podcast.`,
      mood: to ? [[to, "glad"]] : [[c, "upset"]],
    });
  }
  // Requests of the best players are league news. The others stay between the player and the club.
  for (const n of l.news) {
    if (n.date < since || !n.playerId || !/ asks .+ for a trade$/.test(n.title)) continue;
    const p = l.players[n.playerId],
      c = l.clubs.find((x) => n.title.includes(` asks ${x.short} `));
    if (!p || !c || l.rumors?.some((r) => r.playerId === p.id && r.end?.how === "asked")) continue;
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
  const monday = lastMonday(l.date);
  const regular = l.phase === "Regular season";
  // The trade block is public. One player on it is talked about, and only once a month.
  const month = firstMonday(l.date);
  for (const id of l.block.slice(0, 1)) {
    const p = l.players[id];
    if (!p || p.clubId !== l.user || !["Regular season", "Free agency", "Draft"].includes(l.phase))
      continue;
    const c = clubOf(l, l.user);
    add({
      id: `block-${id}-${month}`,
      date: month,
      who: baked,
      weight: 5,
      rumour: true,
      clubs: [c.id],
      playerId: id,
      text: turnOn(month)("18", [
        `${nick(c)} are listening on ${p.name}. Listening is not talking. Talking is not dealing. But it is listening.`,
        `Teams have called ${the(c)} about ${p.name}. Or texted. Somebody used a phone.`,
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
      const top = rows.slice(0, 5).map((r, i) => `${i + 1}. ${nick(clubOf(l, r.clubId))}`);
      const end = clubOf(l, rows.at(-1)!.clubId);
      add({
        id: "rank-" + day,
        date: day,
        who: stale,
        weight: 4,
        clubs: [rows[0].clubId],
        about: { kind: "page", page: "League", tab: "Standings" },
        text: `Monday rankings. ${top.join("  ")}. Last: ${nick(end)}, but with excellent vibes per 60 minutes.`,
        mood: [
          [clubOf(l, rows[0].clubId), "glad"],
          [end, "upset"],
        ],
      });
    }
  const days: [string, Voice, string, Subject][] = [
    [
      dates.open,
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
  type Take = Pick<Draft, "text" | "clubs" | "mood">;
  const takes: Take[] = [
    {
      text: `Building the WORST possible franchise right now 👀 Offense: ${nick(attack)}. Defense: ${nick(defense)}. Goalies: ${nick(goalies)}. Standings: ${nick(last)}. Who says no?`,
      clubs: [last.id],
      mood: [[last, "upset"]],
    },
    {
      text: `${nick(first)} are first and I have never been less impressed. FRAUDS. Watch the playoffs. 🗣️`,
      clubs: [first.id],
      mood: [
        [first, "upset"],
        [second, "rival"],
      ],
    },
    {
      text: `Name a more iconic duo than ${the(last)} and last place. I'll wait.`,
      clubs: [last.id],
      mood: [[last, "upset"]],
    },
    {
      text: `Trade ${the(first)}'s whole roster for ${the(last)}'s whole roster. ${nick(first)} still finish last. Who says no?`,
      clubs: [first.id, last.id],
      mood: [[first, "upset"]],
    },
    {
      text: `If you still cheer for ${the(last)} you deserve a statue. Or a nap. Tag a fan.`,
      clubs: [last.id],
      mood: [[last, "upset"]],
    },
    ...(a?.p && b?.p
      ? [
          {
            text: `${a.p.name}: ${a.n} goals. ${b.p.name}: ${b.n} goals. One of them is OVERRATED and you know which one. Like for the first, share for the second.`,
            clubs: [],
          },
        ]
      : []),
    {
      text: `Unpopular opinion: ${the(second)} are a better team than ${the(first)}. Not reading the replies.`,
      clubs: [second.id, first.id],
      mood: [
        [second, "glad"],
        [first, "upset"],
      ],
    },
  ];
  // In turn, whatever else was posted that day
  const take = takes[nth % takes.length];
  add({
    ...take,
    id: "bait-" + date,
    date,
    who: dump,
    weight: 6,
    about: { kind: "page", page: "League", tab: "Standings" },
  });
}
/** The last first Monday of a month, on or before a day */
const firstMonday = (date: string) => {
  const of = (month: string) => lastMonday(month + "-07"),
    now = of(date.slice(0, 7));
  return now <= date ? now : of(addDays(date.slice(0, 7) + "-01", -1).slice(0, 7));
};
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
