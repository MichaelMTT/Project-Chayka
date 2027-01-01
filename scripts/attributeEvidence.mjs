// Offline contract for a single dated, previously authorized regular-season snapshot.
// All IDs are opaque local tokens. Neither names nor private grades are inputs.
const day = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const token = (s) => typeof s === "string" && !!s && s === s.trim();
const group = (p) => (["C", "L", "R"].includes(p) ? "F" : p === "D" || p === "G" ? p : null);
const unavailable = (reason) => ({ status: "unavailable", reason, grade: null });
const item = (kind, value, denominator, supported) => ({
  kind,
  value,
  denominator,
  support: supported ? "descriptive" : "sparse",
  grade: null,
});

// A source row can resolve to only one person and vice versa. Multiple matching
// rows might be team splits or revised totals. Never sum or choose between them.
export function attributeEvidence(snapshot, subject, asOf) {
  if (
    !token(subject?.id) ||
    !token(subject.sourceId) ||
    !group(subject.position) ||
    subject.verified !== true
  )
    return unavailable("identity");
  if (
    !day(asOf) ||
    !day(snapshot?.through) ||
    snapshot.through > asOf ||
    !Number.isInteger(snapshot.year) ||
    snapshot.year < 1900 ||
    snapshot.year > 9998 ||
    snapshot.through < snapshot.year + "-07-01" ||
    snapshot.through > snapshot.year + 1 + "-06-30" ||
    snapshot.league !== "NHL" ||
    snapshot.stage !== "regular" ||
    snapshot.strength !== "5on5" ||
    !token(snapshot.source) ||
    !Array.isArray(snapshot.rows)
  )
    return unavailable("scope");
  const matches = snapshot.rows.filter(
    (r) => r && (r.id === subject.id || r.sourceId === subject.sourceId),
  );
  const r = matches[0];
  if (
    matches.length !== 1 ||
    r.id !== subject.id ||
    r.sourceId !== subject.sourceId ||
    r.position !== subject.position
  )
    return unavailable("link");
  const scope = {
    year: snapshot.year,
    season: snapshot.year,
    through: snapshot.through,
    league: snapshot.league,
    stage: snapshot.stage,
    playoffs: false,
    strength: snapshot.strength,
    situation: snapshot.strength,
    source: snapshot.source,
  };
  if (Object.entries(scope).some(([field, value]) => field in r && r[field] !== value))
    return unavailable("scope");
  if (!count(r.seconds) || r.seconds === 0 || !count(r.shots)) return unavailable("workload");
  const goalie = r.position === "G";
  const support = goalie ? r.shots >= 300 : r.seconds >= 18000;
  const observations = { iceSeconds: item("recorded", r.seconds, "season", support) };
  if (goalie) {
    if (!count(r.goals) || r.goals > r.shots || r.shots === 0) return unavailable("workload");
    observations.shotsFaced = item("recorded", r.shots, "season", support);
    observations.saveFraction = item(
      "observed rate",
      (r.shots - r.goals) / r.shots,
      r.shots,
      support,
    );
    // The modeled opportunity universe includes misses. Never equate it to SOG.
    observations.goalsSavedVsExpectedPer100 =
      token(r.model) &&
      count(r.modeledAttempts) &&
      r.modeledAttempts >= r.shots &&
      Number.isFinite(r.xGoals) &&
      r.xGoals >= 0 &&
      r.xGoals <= r.modeledAttempts
        ? {
            ...item("contextual model", ((r.xGoals - r.goals) * 100) / r.shots, r.shots, support),
            model: r.model,
          }
        : unavailable("expected goals");
  } else {
    if (
      ![r.attempts, r.missed, r.blocked].every(count) ||
      r.shots + r.missed + r.blocked !== r.attempts
    )
      return unavailable("attempt breakdown");
    observations.attemptsPer60 = item(
      "observed rate",
      (3600 * r.attempts) / r.seconds,
      r.seconds,
      support,
    );
  }
  return {
    status: "observed",
    source: snapshot.source,
    through: snapshot.through,
    year: snapshot.year,
    positionGroup: group(r.position),
    observations,
    grade: null,
  };
}
