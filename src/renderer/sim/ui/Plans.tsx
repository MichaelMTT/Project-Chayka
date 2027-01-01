import { positionSummary, milestones } from "../franchise/familiarity.mts";
import { useEffect, useRef, useState } from "react";
import { JUDGED } from "../franchise/growth.mts";
import { fit } from "../franchise/lines.mts";
import { ageOf, shortDate, overallAs } from "../franchise/core.mts";
import { leadership } from "../franchise/leaders.mts";
import { assignedMentor, mentorSkill, mentorSkillNames } from "../franchise/mentors.mts";
import {
  canPlan,
  endPlan,
  learningChoices,
  mentorChoices,
  recommendedMentor,
  mentorText,
  nextPlanReview,
  planEdits,
  planLeague,
  planMinutes,
  planOf,
  planProgress,
  planStarts,
  planText,
  reviewText,
  savePlan,
  suggestedTarget,
  suggestPlan,
  type PlanLeague,
} from "../franchise/plans.mts";
import { listedPositions } from "../franchise/positions.mts";
import {
  focuses,
  type Focus,
  type League,
  type Player,
  type Position,
} from "../franchise/types.mts";
import { basicCols, nameCol } from "./bits";
import { Panel } from "./Layout";
import { Pick } from "./parts";
import { act } from "./store";
import { byAge, byPlace, byPosition } from "../franchise/filters.mts";
import { FilterTable, nameOfRow } from "./Filters";

const skaterFocus = focuses.filter((f) => f !== "Goaltending");
const leagues = ["club", "minors"] as const;

function PlanEditor({ l, p, close }: { l: League; p: Player; close: () => void }) {
  const saved = planOf(l, p);
  const [draft] = useState(() => saved ?? suggestPlan(l, p));
  const [where, setWhere] = useState(draft.where);
  const [target, setTarget] = useState(() => String(draft.target ?? suggestedTarget(l, p)));
  const [focus, setFocus] = useState<Focus>(p.focus === "Goaltending" ? "Balanced" : p.focus);
  const [learning, setLearning] = useState<Position | "">();
  const currentMentor = assignedMentor(l, saved?.mentor);
  const [mentor, setMentor] = useState<string>();
  const slots = learningChoices(p);
  const positionTarget = learning ?? saved?.learning?.slot ?? "";
  const candidates = mentorChoices(l, p);
  const advice = recommendedMentor(l, p);
  const held = currentMentor && !candidates.some(({ player }) => player.id === currentMentor.id);
  const choices = held
    ? [{ player: currentMentor, leadership: leadership(l, currentMentor) }, ...candidates]
    : candidates;
  const league = useRef<HTMLSelectElement>(null);
  useEffect(() => league.current?.focus(), []);
  const goalie = p.position === "G";
  const [min, max] = planMinutes(p);
  return (
    <form
      className="fx-actions"
      aria-label={`Development plan for ${p.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        const terms = where === "club" ? { where, target: Number(target) } : { where };
        if (
          act(
            (n) =>
              savePlan(
                n,
                p.id,
                terms,
                goalie ? undefined : focus,
                planEdits(n.players[p.id] ?? p, {
                  learning: learning === "" ? null : learning,
                  mentor: mentor === "" ? null : mentor,
                }),
              ),
            "Development plan saved.",
          )
        )
          close();
      }}
    >
      <label className="fx-pick">
        <span>League</span>
        <select ref={league} value={where} onChange={(e) => setWhere(e.target.value as PlanLeague)}>
          {leagues.map((v) => (
            <option key={v} value={v}>
              {planLeague[v]}
            </option>
          ))}
        </select>
      </label>
      {where === "club" &&
        (goalie ? (
          <label className="fx-pick">
            <span>Share of starts</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {planStarts.map((v) => (
                <option key={v} value={v}>
                  {Math.round(v * 100)}%
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="fx-pick">
            <span>Minutes per game</span>
            <input
              type="number"
              value={target}
              min={min}
              max={max}
              step={1}
              required
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        ))}
      {!goalie && <Pick label="Skill focus" value={focus} list={skaterFocus} onChange={setFocus} />}
      {slots.length > 0 && (
        <div className="fx-planoption">
          <label className="fx-pick">
            <span>Second position</span>
            <select
              value={positionTarget}
              onChange={(e) => setLearning(e.target.value as Position | "")}
            >
              <option value="">None</option>
              {slots.map((slot) => (
                <option key={slot}>{slot}</option>
              ))}
            </select>
          </label>
          <small className="fx-muted">
            {positionTarget && (
              <>
                <b>
                  {positionTarget} OVR {fit(p, positionTarget)} now ·{" "}
                  {overallAs(p.ratings, positionTarget)} as an alternate at today's ratings.
                </b>{" "}
              </>
            )}
            Keep the even-strength slot for at least half the game and record ice time. Only
            main-club regular-season games count. Learning starts at {milestones.learning} games,
            practised at {milestones.practised} and alternate at {milestones.alternate}. Choose None
            to stop training. Changing or clearing the target resets progress. A plan does not move
            the player. Set the slot in Lines &amp; Systems and lock it to keep it.
          </small>
        </div>
      )}
      <div className="fx-planoption">
        {choices.length > 0 ? (
          <>
            <label className="fx-pick">
              <span>Mentor</span>
              <select
                value={mentor ?? currentMentor?.id ?? ""}
                onChange={(e) => setMentor(e.target.value)}
              >
                <option value="">None</option>
                {choices.map(({ player, leadership: { word } }) => {
                  const skill = mentorSkill(p, player);
                  return (
                    <option key={player.id} value={player.id}>
                      {player.name} · {ageOf(l, player)} · {listedPositions(player)} · {word}
                      {skill ? ` · ${mentorSkillNames[skill]}` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            {advice && (
              <button type="button" onClick={() => setMentor(advice.player.id)}>
                Try {advice.player.name} · Suggested by {advice.coach}
              </button>
            )}
            <small className="fx-muted">
              {goalie
                ? "Goalies get a morale lift and a close friend."
                : "Shared games can shift development toward the mentor's best skill without adding extra growth."}
            </small>
          </>
        ) : (
          <small className="fx-muted">
            {p.status !== "club"
              ? "Call the player up to choose a mentor."
              : "No available teammate of the same kind aged 28 or older with Good or Strong leadership."}
          </small>
        )}
      </div>
      <button type="submit" className="primary">
        Save plan
      </button>
      <button type="button" onClick={close}>
        Cancel
      </button>
      {saved && (
        <div className="fx-planoption">
          <button
            type="button"
            onClick={() => {
              if (act((n) => endPlan(n, p.id), "Development plan ended.")) close();
            }}
          >
            End plan
          </button>
          {saved.learning && (
            <small className="fx-muted">Ending the plan ends position learning.</small>
          )}
        </div>
      )}
    </form>
  );
}

function PlanNotes({ l, p }: { l: League; p: Player }) {
  const plan = planOf(l, p);
  if (!plan) return null;
  const next = nextPlanReview(l, p, plan);
  const position = positionSummary(l, p);
  const mentoring = mentorText(l, p, plan);
  return (
    <>
      <p>
        {planText(p, plan)}. {planProgress(p, plan)}.{" "}
        {next ? `Next review expected ${shortDate(next)}.` : "No review expected this season."}
      </p>
      {position.progress && (
        <p>
          <b>{position.progress}</b>
          <br />
          {position.grade}. {p.status === "minors" && "Training pauses in the affiliate. "}
          {plan.learning?.slot === "C" && "Faceoff skill stays separate."}
        </p>
      )}
      {mentoring && <p>{mentoring}</p>}
      {plan.last && (
        <p className="fx-muted">
          <b>{shortDate(plan.last.date)}</b> {reviewText(p, plan.last)}
        </p>
      )}
    </>
  );
}

export function PlayerPlan({ l, p }: { l: League; p: Player }) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const plan = planOf(l, p);
  if (!plan && !canPlan(l, p)) return null;
  return (
    <section className="fx-ownplan">
      <h2>Development plan</h2>
      <PlanNotes l={l} p={p} />
      <button ref={button} onClick={() => setEditing(true)} aria-expanded={editing}>
        {plan ? "Change plan" : "Set a plan"}
      </button>
      {editing && (
        <PlanEditor
          l={l}
          p={p}
          close={() => {
            setEditing(false);
            button.current?.focus();
          }}
        />
      )}
    </section>
  );
}

type Row = { p: Player; plan: ReturnType<typeof planOf>; next: string | undefined };
export function Plans({ l }: { l: League }) {
  const [editing, setEditing] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const rows: Row[] = Object.values(l.players).flatMap((p) => {
    const plan = planOf(l, p);
    return plan || canPlan(l, p) ? [{ p, plan, next: plan && nextPlanReview(l, p, plan) }] : [];
  });
  const selected = rows.find((r) => r.p.id === editing);
  return (
    <>
      <p className="fx-muted">
        Set a plan for players aged {JUDGED} or younger. Skaters without an alternate can train a
        second position. Staff review usage every ten games.
      </p>
      {selected && (
        <Panel title={selected.p.name} className="fx-planform">
          <PlanNotes l={l} p={selected.p} />
          <PlanEditor
            key={editing}
            l={l}
            p={selected.p}
            close={() => {
              setEditing("");
              button.current?.focus();
            }}
          />
        </Panel>
      )}
      <FilterTable<Row>
        wide
        kit={{
          search: nameOfRow,
          facets: [byPosition(), byAge(l), byPlace()],
          quick: [
            {
              key: "none",
              name: "No plan yet",
              title: "Players you have not set a plan for",
              fits: (r) => !r.plan,
            },
          ],
        }}
        label="Development plans"
        empty="No players can have a development plan."
        rows={rows}
        id={(r) => r.p.id}
        selected={(r) => r.p.id === editing}
        sort={{ key: "name", dir: 1 }}
        cols={[
          nameCol(l),
          ...basicCols<Row>(l).map((c) => ({
            ...c,
            label: c.key === "ovr" ? "Overall" : c.key === "pos" ? "Position" : c.label,
          })),
          {
            key: "status",
            label: "Status",
            text: true,
            value: ({ p }) => (p.status === "club" ? "Main club" : "Affiliate"),
          },
          {
            key: "plan",
            label: "Plan",
            text: true,
            value: ({ p, plan }) => (plan ? planText(p, plan).replace(" per game", "") : "No plan"),
          },
          {
            key: "progress",
            label: "Actual so far",
            text: true,
            value: ({ p, plan }) => (plan ? planProgress(p, plan) : null),
            show: ({ p, plan }) => {
              if (!plan) return "—";
              const mentoring = mentorText(l, p, plan, true);
              return (
                <>
                  {planProgress(p, plan)}
                  {plan.learning && (
                    <div className="fx-muted">{positionSummary(l, p).progress}</div>
                  )}
                  {mentoring && <div className="fx-muted">{mentoring}</div>}
                </>
              );
            },
          },
          {
            key: "verdict",
            label: "Last verdict",
            text: true,
            value: ({ plan }) => plan?.last?.verdict ?? null,
          },
          {
            key: "next",
            label: "Next review",
            text: true,
            value: ({ next }) => next ?? null,
            show: ({ next, plan }) => (next ? shortDate(next) : plan ? "None this season" : "—"),
          },
          {
            key: "edit",
            label: "Action",
            value: () => null,
            show: ({ p, plan }) => (
              <button
                aria-label={`${plan ? "Change plan" : "Set a plan"} for ${p.name}`}
                aria-expanded={editing === p.id}
                onClick={(e) => {
                  button.current = e.currentTarget;
                  setEditing(p.id);
                }}
              >
                {plan ? "Change plan" : "Set a plan"}
              </button>
            ),
          },
        ]}
      />
    </>
  );
}

export function PositionTraining({ l, p }: { l: League; p: Player }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  if (p.position === "G" || p.clubId !== l.user || p.status !== "club") return null;
  const eligible = canPlan(l, p) || !!planOf(l, p);
  function close() {
    dialog.current?.close();
    setOpen(false);
  }
  return (
    <>
      <button aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Position training
      </button>
      {open && (
        <dialog
          className="lineup-presets"
          ref={dialog}
          aria-labelledby="training-title"
          onKeyDown={(e) => e.stopPropagation()}
          onCancel={close}
          style={{ width: "min(42rem,94vw)" }}
        >
          <header>
            <h2 id="training-title">{p.name} · Position training</h2>
            <button onClick={close}>Close</button>
          </header>
          <div style={{ overflow: "auto", padding: "1rem" }}>
            <p>{positionSummary(l, p).listed}</p>
            {p.alternate ? (
              <p>This skater already has a second position. Only one alternate is supported.</p>
            ) : !eligible ? (
              <p>
                New development plans are available through age {JUDGED}. This player is{" "}
                {ageOf(l, p)}.
              </p>
            ) : (
              <>
                <PlanNotes l={l} p={p} />
                <PlanEditor l={l} p={p} close={close} />
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
