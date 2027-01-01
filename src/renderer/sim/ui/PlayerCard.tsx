import { AttributeEstimates } from "./AttributeEstimates";
import { viewerKnowledge, byVisibleOverall } from "../franchise/viewerKnowledge.mts";
import { draftLabel } from "../franchise/draftEligibility.mts";
import { fit as slotOverall } from "../franchise/lines.mts";
import { positionSummary } from "../franchise/familiarity.mts";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { sizeOf, sizeText } from "../franchise/size.mts";
import {
  ageOf,
  clubName,
  clubOf,
  endsIn,
  healthy,
  hit,
  money,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { projections } from "../franchise/projections.mts";
import { entryDeal, payroll, talksWith } from "../franchise/market.mts";
import { agentFor } from "../franchise/agents.mts";
import { clauseText } from "../franchise/clauses.mts";
import { JUDGED, kinds, outlooks, trend } from "../franchise/growth.mts";
import { listedPositions } from "../franchise/positions.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import { wantsOf, wantText } from "../franchise/wants.mts";
import { moodText, moraleOf } from "../franchise/morale.mts";
import { placeOf, seasonOf } from "../franchise/preview.mts";
import {
  clock,
  gaa,
  num,
  percent,
  points,
  recordText,
  savePct,
  standings,
  threes,
} from "../franchise/records.mts";
import { isRestricted } from "../franchise/restricted.mts";
import { bands } from "../franchise/scale.mts";
import { report } from "../franchise/scouting.mts";
import { WorldClubs } from "./WorldProgress";
import { worldLines } from "../franchise/world.mts";
import { backText, medical, windowText } from "../franchise/medical.mts";
import type { League, Player } from "../franchise/types.mts";
import { Crest, Empty, Face, Flag, Rating } from "./parts";
import { corners, skillNames, skillsOf } from "./skills";
import { Fit } from "./Fit";
import { mainOf } from "../franchise/affiliate.mts";
import { levelKey, topicOf, type Topic } from "./pages.mts";
import { openClub, openGame, openPlayer, openPlayerFromButton, useFranchise } from "./store";

export const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
const band = (v: number) => bands.filter((b) => v >= b).length;
const range = ([a, b]: [number, number]) => (a === b ? String(a) : `${a}–${b}`);

/** Where a player is, in a few words. Empty when they play for their club. */
export const placeText = (l: League, p: Player) =>
  ({
    club: "",
    minors: "Affiliate",
    affiliate: "AHL contract",
    rights: isRestricted(l, p) ? "Restricted free agent" : "Unsigned pick",
    free: "Free agent",
    pool: draftLabel(l, p, " prospect"),
    retired: "Retired",
  })[p.status];
/** The photo or drawn face, or a generic silhouette when no image is available */
export function Portrait({ l, p, size }: { l: League; p: Player; size: number }) {
  return <Face l={l} p={p} size={size} />;
}
/** Overall and potential as the user may know them. A prospect only has what the scouts think. */
export function known(l: League, p: Player) {
  const rights = viewerKnowledge(l, p);
  if (rights)
    return {
      rights,
      seen: null,
      now: rights.label,
      ceiling: rights.peak,
      peak: null,
      confidence: rights.confidence,
    };
  const seen = p.status === "pool" ? report(l, p) : null;
  const view = seen ?? projections(l)(p);
  const peak = "range" in view ? view.range : view.ceiling;
  return {
    rights: null,
    seen,
    now: seen ? range(seen.now) : String(overall(p)),
    ceiling: range(peak),
    peak,
    confidence: view.confidence,
  };
}
export function Radar({ p }: { p: Player }) {
  if (p.position === "G") {
    const rating = p.ratings.goaltending;
    return Number.isFinite(rating) ? (
      <label className="fx-goalie-grade">
        Goaltending <b>{rating}</b>{" "}
        <meter aria-label="Goaltending" min={0} max={99} value={rating} />
      </label>
    ) : (
      <p>Goaltending rating unavailable</p>
    );
  }
  if (!corners.every((k) => Number.isFinite(p.ratings[k]))) return <p>Skill chart unavailable</p>;
  const at = (i: number, r: number) => [
    180 + Math.sin((i * Math.PI) / 3) * r,
    143 - Math.cos((i * Math.PI) / 3) * r,
  ];
  // The middle is 30, because nobody in the league is near nothing.
  const reach = (v: number) => (101 * Math.max(0, v - 30)) / 69;
  return (
    <div
      className="fx-radar"
      role="img"
      aria-label={corners.map((k) => `${skillNames[k]} ${p.ratings[k]}`).join(", ")}
    >
      <div className="radar-map" aria-hidden="true">
        <svg viewBox="89 40 182 206">
          {[1, 0.8, 0.6, 0.4, 0.2].map((n) => (
            <polygon
              key={n}
              points={corners.map((_, i) => at(i, n * 101)).join(" ")}
              fill="#ffffff08"
              stroke="#ffffff40"
            />
          ))}
          <polygon
            points={corners.map((k, i) => at(i, reach(p.ratings[k]))).join(" ")}
            fill="var(--spot, #81caff)"
            fillOpacity=".45"
            stroke="#fff"
            strokeWidth="2"
          />
        </svg>
        {corners.map((k) => (
          <span
            key={k}
            className="radar-caption"
            data-pole={k === "skating" || k === "puck" || undefined}
            style={{ gridArea: k }}
          >
            {skillNames[k]}
            <b className="radar-number">{p.ratings[k]}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
/** The overall in a ring that fills up to 99 */
export function Ring({
  value,
  text,
  label = "Overall",
}: {
  value: number;
  text: string;
  label?: string;
}) {
  return (
    <div className="fx-ring" role="img" aria-label={`${label} ${text}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" />
        <circle
          cx="60"
          cy="60"
          r="52"
          pathLength="99"
          strokeDasharray={`${value} 99`}
          data-band={band(value)}
        />
      </svg>
      <b data-long={text.length > 2 || undefined}>{text}</b>
      <small>{label}</small>
    </div>
  );
}
export function Skills({ p }: { p: Player }) {
  return (
    <div className="fx-skills">
      {skillsOf(p).map((k) => (
        <div key={k}>
          <span>{skillNames[k]}</span>
          <i>
            <i data-band={band(p.ratings[k])} style={{ width: p.ratings[k] + "%" }} />
          </i>
          <Rating v={p.ratings[k]} />
        </div>
      ))}
    </div>
  );
}
type Fact = [string, ReactNode];
/** This season in numbers. For a prospect, the league they play in. */
function season(l: League, p: Player): { list: Fact[]; about: string } {
  const goalie = p.position === "G";
  const now = seasonOf(l, p);
  if (now) {
    const { s } = now,
      place = placeOf(l, p);
    return {
      list: goalie
        ? [
            ["GP", s.gp],
            ["Record", recordText(s)],
            ["SV%", threes(savePct(s))],
            ["GAA", num(gaa(s), 2)],
          ]
        : [
            ["GP", s.gp],
            ["Goals", s.g],
            ["Assists", s.a],
            ["Points", points(s)],
            ...(s.gp && Number.isFinite(s.plusMinus)
              ? [["+/−", s.plusMinus > 0 ? "+" + s.plusMinus : String(s.plusMinus)] as Fact]
              : []),
          ],
      about:
        (now.affiliate ? "With the affiliate" : s.playoffs ? "Playoffs" : "This season") +
        (place && place <= 100
          ? `, ${nth(place)} in ${goalie ? "save percentage" : "points"}`
          : ""),
    };
  }
  const w = p.status === "pool" || p.status === "rights" ? worldLines(l, p)[0] : undefined;
  if (w?.gp)
    return {
      list: goalie
        ? [
            ["GP", w.gp],
            ["Wins", w.w ?? 0],
            ["SV%", threes(savePct({ sa: w.sa ?? 0, ga: w.ga ?? 0 }))],
          ]
        : [
            ["GP", w.gp],
            ["Goals", w.g],
            ["Assists", w.a],
            ["Points", w.g + w.a],
          ],
      about: `${w.season === l.season ? "This season" : "Last season"}, ${w.team}`,
    };
  const last = p.career.at(-1);
  if (last?.gp)
    return {
      list: goalie
        ? [
            ["GP", last.gp],
            ["Record", recordText(last)],
            ["SV%", threes(savePct(last))],
            ["GAA", num(gaa(last), 2)],
          ]
        : [
            ["GP", last.gp],
            ["Goals", last.g],
            ["Assists", last.a],
            ["Points", points(last)],
          ],
      about: `Last played ${last.season}–${String(last.season + 1).slice(2)}`,
    };
  return { list: [], about: "No games played yet." };
}
const short: Record<string, string> = { Goals: "G", Assists: "A", Points: "PTS" };
const years = (n: number) => `${n} year${n > 1 ? "s" : ""}`;
/** The numbers in the tiles and the lines under them, for the question of the page */
function answers(
  l: League,
  p: Player,
  topic: Topic,
): { list: Fact[]; about: string; facts: Fact[] } {
  const now = season(l, p),
    c = p.contract,
    line = now.list.map(([k, v]) => `${v} ${short[k] ?? k}`),
    form: Fact = ["Season", line.length ? line.join(", ") : null],
    signed = p.status === "club" || p.status === "minors",
    role = !viewerKnowledge(l, p) && p.status !== "retired" && roleAt(l, p, l.user).text;
  const view = known(l, p);
  const basic: Fact[] = [
    ["Age", ageOf(l, p)],
    ["Potential", view.ceiling],
    [p.position === "G" ? "Catches" : "Shoots", p.shoots === "L" ? "Left" : "Right"],
    ["Size", sizeText(sizeOf(l, p))],
  ];
  const deal: Fact = ["Contract", c ? `${money(hit(p))}, ${years(c.years)}` : "None"];
  if (view.rights)
    return {
      list: [
        ["Potential", view.ceiling],
        ["Report", view.rights.date ?? (view.rights.label === "?" ? "None" : "Public stats")],
        ["Confidence", view.confidence],
      ] as Fact[],
      about: now.about,
      facts: [form, ...basic.filter(([k]) => k !== "Potential"), deal],
    };
  if (view.seen)
    return {
      list: [
        ["Potential", view.ceiling],
        ["Scouted", `${view.seen.known}%`],
        ["Confidence", view.confidence],
      ],
      about: now.about,
      facts: [form, ...basic.filter(([k]) => k !== "Potential")],
    };
  if (topic === "contract") {
    // Only where the user can talk to the player does the price mean something.
    const talks = p.status === "free" || p.clubId === l.user;
    const ask = talks && !c?.next ? talksWith(l, p).demand : null;
    const ends = c && endsIn(l, p);
    return {
      list: [
        ...(c
          ? ([
              ["Cap hit", money(hit(p))],
              ["Ends", ends],
            ] as Fact[])
          : []),
        ...(ask
          ? ([
              ["Asks", money(ask.salary)],
              ["For", years(ask.years)],
            ] as Fact[])
          : c?.next
            ? ([
                ["Then", money(c.next.salary)],
                ["For", years(c.next.years)],
              ] as Fact[])
            : []),
      ],
      about: "",
      facts: [
        ["Role with you", role],
        !entryDeal(p, l) && talks
          ? [
              "Looks for",
              wantsOf(l, p)
                .slice(0, 2)
                .map((w) => wantText[w.want].toLowerCase())
                .join(", "),
            ]
          : ["Looks for", null],
        ["Clause", clauseText(l, p)],
        [
          "Agent",
          talks &&
            !entryDeal(p, l) &&
            `${agentFor(l, p).name}, ${agentFor(l, p).style.toLowerCase()}`,
        ],
        form,
        ["Morale", signed && moodText(moraleOf(p))],
        ...basic.slice(0, 2),
      ],
    };
  }
  if (topic === "trade")
    return {
      list: [
        ["Role with you", role],
        ["Cap hit", c ? money(hit(p)) : "None"],
        ["Years", c?.years ?? "—"],
        ["Potential", view.ceiling],
      ],
      about: "",
      facts: [
        form,
        ["Clause", clauseText(l, p)],
        ["Then", c && (ageOf(l, p) + endsIn(l, p) - l.season < 27 ? "Restricted" : "Unrestricted")],
        ["Morale", signed && p.clubId === l.user && moodText(moraleOf(p))],
        ...basic.filter(([k]) => k !== "Potential"),
      ],
    };
  if (topic === "growth") {
    const project = projections(l),
      reasons =
        signed || p.status === "rights"
          ? outlooks(l, (q) => {
              const { learns, middle } = project(q);
              return { learns, peak: middle };
            })(p)
          : [];
    const young = ageOf(l, p) <= JUDGED;
    return {
      list: [
        ["Age", ageOf(l, p)],
        ["Potential", view.ceiling],
        ...(young && reasons.length ? ([["Outlook", trend(p, reasons)]] as Fact[]) : []),
      ],
      about: "",
      facts: [
        ["Type", kinds(l)(p)],
        ["Confidence", view.confidence],
        ...(young
          ? reasons.map((r): Fact => [r.text, r.by > 0 ? "Helps" : "Holds back"]).slice(0, 4)
          : []),
        form,
        ["Role with you", role],
      ],
    };
  }
  const out = !healthy(l, p) && medical(l, p);
  if (topic === "health" && out)
    return {
      list: [
        ["Expected back", backText(l, p)],
        ["Looks", out.term],
      ],
      about: "",
      facts: [
        ["Injury", out.conditions.join(", ")],
        ["Next check", shortDate(out.next)],
        ["Trainer", windowText(out.main.window)],
        ["Doctor", out.doctor && windowText(out.doctor.window)],
        ["Role with you", role],
        form,
      ],
    };
  if (topic === "coaching") {
    const s = seasonOf(l, p)?.s;
    return {
      list: [
        basic[0],
        basic[1],
        ...(p.position === "G"
          ? now.list.slice(0, 2)
          : ([
              ["Points", s ? points(s) : 0],
              [
                "+/−",
                s?.gp && Number.isFinite(s.plusMinus)
                  ? s.plusMinus > 0
                    ? "+" + s.plusMinus
                    : s.plusMinus
                  : "—",
              ],
              ["Ice time", s?.gp ? clock(s.toi / s.gp) : "-"],
            ] as Fact[])),
      ],
      about: now.about,
      facts: [
        ["Plays", listedPositions(p)],
        ["Type", kinds(l)(p)],
        basic[2],
        ["Morale", signed && moodText(moraleOf(p))],
        ["Role by rating", role],
        ...(p.position === "G" ? now.list.slice(2) : [form]),
      ],
    };
  }
  if (topic === "numbers") {
    const s = seasonOf(l, p)?.s;
    const deep: Fact[] = !s
      ? []
      : p.position === "G"
        ? [
            ["Shots faced", s.sa],
            ["Shutouts", s.so],
            ["Saved above expected", s.xga !== null ? num(s.xga - s.ga, 1) : null],
          ]
        : [
            ["Shots", s.sog],
            ["Shooting", s.sog ? percent(s.g / s.sog) : null],
            ["Expected goals", s.xg !== null ? num(s.xg, 1) : null],
            ["Ice time", s.gp ? clock(s.toi / s.gp) : null],
          ];
    return { ...now, facts: [...deep, ["Age", ageOf(l, p)], deal] };
  }
  return {
    ...now,
    facts: [
      ...basic,
      ["Confidence", view.confidence],
      ["Morale", signed && moodText(moraleOf(p))],
      deal,
    ],
  };
}
/**
 * The card beside a list or in a message. It answers the question of the page it is on, shows only
 * what fits whole, and has the way to the rest.
 */
export function Spotlight({
  l: shown,
  p: person,
  topic: given,
  slot,
  children,
}: {
  l: League;
  p: Player;
  /** Instead of the page's own question, such as in a message about a contract */
  topic?: Topic;
  slot?: Player["position"];
  /** More buttons, such as a trade */
  children?: ReactNode;
}) {
  // The card is about the player, not about the league a page shows. Only tryouts live in the view.
  const main = mainOf(shown),
    own = main.players[person.id],
    l = own ? main : shown,
    p = own ?? person;
  const page = useFranchise((s) => topicOf(s.page, s.tab[s.page], s.tab[levelKey]));
  const topic = given ?? page;
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  const { seen, now, rights } = known(l, p);
  const position = positionSummary(l, p);
  const t = useMemo(() => answers(l, p, topic), [l, p, topic]);
  // What stops the player from playing or staying comes first on every page.
  const urgent: Fact[] = [
    [
      "Injury",
      topic !== "health" && !healthy(l, p) && `${p.injury!.description}, back ${backText(l, p)}`,
    ],
    ["Suspended", p.suspension && `${p.suspension.games} more games`],
    ["Trade request", p.request?.reason],
  ];
  const facts = [...urgent, ...t.facts].filter(([, v]) => v || v === 0);
  const skills = !rights && !seen && p.position !== "G" && <Skills p={p} />;
  return (
    <aside
      className="fx-spot"
      data-topic={topic}
      aria-label={`Card of ${p.name}`}
      style={{ "--spot": club?.field ?? "#34343a" } as CSSProperties}
    >
      <div key={p.id} className="fx-spot-in fx-preview-flow">
        <div className="fx-spot-hero">
          {club && <Crest club={club} size={220} />}
          <Portrait l={l} p={p} size={150} />
          <div>
            <span>
              {club ? (
                <button className="fx-name spot-team" onClick={() => openClub(club.id)}>
                  {clubName(club)}
                </button>
              ) : (
                placeText(l, p)
              )}
            </span>
            <h2 data-long={p.name.split(" ").some((w) => w.length > 8) || undefined}>
              <button
                className="fx-name"
                title={"Open profile of " + p.name}
                onClick={(e) => openPlayerFromButton(p.id, e.detail)}
              >
                {p.name}
              </button>
            </h2>
            <p title={p.alternate ? position.listed : undefined}>
              <Flag nation={p.nation} size={20} />
              {listedPositions(p)}
              {club && ` #${p.number}`}
              {club && placeText(l, p) && `, ${placeText(l, p).toLowerCase()}`}
            </p>
            {!rights && position.progress && (
              <p title={position.grade ?? undefined}>{position.progress}</p>
            )}
          </div>
          <strong aria-label={rights || seen ? "Overall, estimated" : "Overall"}>{now}</strong>
        </div>
        {t.list.length > 0 && (
          <dl className="fx-spot-tiles" data-long={topic !== "player" || undefined}>
            {t.list.map(([k, v]) => (
              <div key={k}>
                <dt>{t.list.length === 5 ? (short[k] ?? k) : k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="fx-actions">
          <button className="primary" onClick={() => openPlayer(p.id)}>
            Full profile
          </button>
          {!rights && !seen && !!p.abilities?.length && (
            <span className="fx-muted">
              {p.abilities.length} {p.abilities.length === 1 ? "ability" : "abilities"}
            </span>
          )}
          {children}
        </div>
        <WorldClubs l={l} p={p} />
        {slot && !rights && !seen && (
          <span className="fx-preview-role">
            {slot} · {slotOverall(p, slot)} OVR · {p.position === "G" ? "Catches" : "Shoots"}{" "}
            {p.shoots}
            {!healthy(l, p) ? " · Injured" : p.suspension ? " · Suspended" : ""}
          </span>
        )}
        {rights ? (
          <AttributeEstimates l={l} p={p} />
        ) : seen ? (
          <p>Skill chart unavailable until scouted ratings are confirmed.</p>
        ) : (
          <Radar p={p} />
        )}
        {t.about && <p className="fx-spot-about">{t.about}</p>}
        {/* On the bench the skills decide. Where money is spent they come after it. */}
        {(topic === "coaching" || topic === "player") && skills}
        <dl className="fx-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {topic !== "coaching" && topic !== "player" && skills}
      </div>
    </aside>
  );
}
/** The same card for a club */
export function ClubSpotlight({ l, id }: { l: League; id: string }) {
  const club = clubOf(l, id),
    table = standings(l),
    row = table.find((r) => r.clubId === id)!,
    cap = payroll(l, id);
  const best = roster(l, id)
    .sort((a, b) => byVisibleOverall(l, a, b))
    .slice(0, 8);
  return (
    <aside
      className="fx-spot"
      aria-label={`Card of ${clubName(club)}`}
      style={{ "--spot": club.field } as CSSProperties}
    >
      <Fit className="fx-spot-in" parts=":scope > .fx-minis > li, :scope > .fx-facts > div">
        <div className="fx-spot-hero" data-club>
          <Crest club={club} size={220} />
          <div>
            <span>{club.city}</span>
            <h2>
              <button
                className="fx-name"
                aria-label={"Open " + clubName(club)}
                onClick={() => openClub(id, l.level)}
              >
                {club.nickname}
              </button>
            </h2>
            <p>{club.division}</p>
          </div>
        </div>
        <dl className="fx-spot-tiles">
          {(
            [
              ["Record", recordText(row)],
              ["Points", row.pts],
              ["GF", row.gf],
              ["GA", row.ga],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="fx-spot-about">
          {nth(table.indexOf(row) + 1)} in the league
          <Form l={l} id={id} list={row.form} />
        </p>
        <div className="fx-actions">
          <button className="primary" onClick={() => openClub(id, l.level)}>
            Open team
          </button>
        </div>
        {/* The cap and the plan belong to the parent club. */}
        {!l.level && (
          <dl className="fx-facts">
            <div>
              <dt>Cap space</dt>
              <dd data-bad={cap.space < 0 || undefined}>{money(cap.space)}</dd>
            </div>
            <div>
              <dt>Plan</dt>
              <dd>{club.plan}</dd>
            </div>
          </dl>
        )}
        <PlayerList l={l} list={best} />
      </Fit>
    </aside>
  );
}
/** The last five results. Each opens its report. */
export function Form({ l, id, list }: { l: League; id: string; list: string[] }) {
  // The list has regular season games in the order they were played.
  const games = l.schedule.filter((g) => g.result && !g.series && [g.home, g.away].includes(id));
  const last = list.slice(-5);
  const known = games.length === list.length ? games.slice(-5) : [];
  return (
    <span className="form-pips">
      {last.map((f, k) => {
        const g = known[k];
        if (!g)
          return (
            <i key={k} data-outcome={f}>
              {f}
            </i>
          );
        const [us, them] = g.home === id ? g.result!.score : [...g.result!.score].reverse();
        const text = `${f} ${us}–${them} ${g.home === id ? "against" : "at"} ${clubOf(l, g.home === id ? g.away : g.home).short}, ${shortDate(g.date)}`;
        return (
          <button
            key={k}
            data-outcome={f}
            title={text}
            aria-label={text + ". Open the report"}
            onClick={() => openGame(g.id)}
          >
            {f}
          </button>
        );
      })}
    </span>
  );
}
/** Small cards in a list. Each opens its player. */
export function PlayerList({
  l,
  list,
  note,
  about,
  spread,
  fit,
}: {
  l: League;
  list: Player[];
  /** Show only the rows that fit. The box offers the way to the rest. */
  fit?: boolean;
  note?: (p: Player) => ReactNode;
  /** The line under the name, instead of position and club */
  about?: (p: Player) => ReactNode;
  /** Fill the box it is in */
  spread?: boolean;
}) {
  if (!list.length) return <Empty>Nobody.</Empty>;
  const Tag = fit ? Fit : "ul";
  return (
    <Tag {...(fit && { as: "ul" })} className={spread ? "fx-minis fx-spread" : "fx-minis"}>
      {list.map((p) => (
        <li key={p.id}>
          <button onClick={() => openPlayer(p.id)}>
            <Badge l={l} p={p} />
            <span>
              <strong>{p.name}</strong>
              <small>
                {about?.(p) ??
                  [p.position, p.clubId ? clubOf(l, p.clubId).short : placeText(l, p)].join(", ")}
              </small>
            </span>
            <b>{note?.(p) ?? known(l, p).now}</b>
          </button>
        </li>
      ))}
    </Tag>
  );
}
/** The round picture in lists: the photo or drawn face, or the club's crest */
export function Badge({ l, p, size }: { l: League; p: Player; size?: "big" | "small" }) {
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  return (
    <span
      className="fx-badge"
      data-big={size === "big" || undefined}
      data-small={size === "small" || undefined}
      style={{ "--spot": club?.field ?? "#34343a" } as CSSProperties}
    >
      <Face l={l} p={p} size={64}>
        {club ? <Crest club={club} size={40} /> : p.position}
      </Face>
    </span>
  );
}
