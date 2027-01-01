// Research definitions only. A passing gate permits a performance diagnostic, never a rating.
export const version = "1.0.0";
const rows = [];
function section(scope, category, specs) {
  for (const [key, source, units, minimum, sample, mechanism, evidence = "unsupported"] of specs) {
    rows.push(
      Object.freeze({
        id: scope + "." + key,
        scope,
        category,
        source,
        units,
        minimum,
        sample,
        mechanism,
        evidence,
        missing: "unknown",
        uncertainty:
          evidence === "unsupported"
            ? "abstain"
            : evidence === "direct"
              ? "sampling interval"
              : "held-out prediction interval",
      }),
    );
  }
}
section("skater", "Offense", [
  ...["wrist", "snap", "slap"].flatMap((type) => [
    [
      type + "Accuracy",
      type + " labelled unblocked attempts with lane and location",
      "on target %",
      100,
      "attempts",
      type + " placement spread",
    ],
    [
      type + "Power",
      type + " labelled release tracking",
      "km/h",
      50,
      "tracked releases",
      type + " initial puck velocity",
    ],
  ]),
  [
    "shotVolume",
    "MoneyPuck.com 5v5 SOG and ice time",
    "SOG/60",
    300,
    "minutes",
    "shot selection given an opportunity",
    "context",
  ],
  [
    "primaryDistribution",
    "MoneyPuck.com 5v5 primary assists and ice time",
    "A1/60",
    300,
    "minutes",
    "choice of final pass given a lane",
    "context",
  ],
  [
    "passing",
    "tracked passes adjusted for pressure and distance",
    "completion %",
    300,
    "passes",
    "pass placement error",
  ],
  [
    "puckControl",
    "tracked challenged carries",
    "retained %",
    150,
    "carries",
    "loss risk under stick pressure",
  ],
  [
    "faceoffs",
    "draw log with credited winner and taker",
    "won %",
    200,
    "draws",
    "draw resolution against opponent",
    "direct",
  ],
  [
    "offensiveAwareness",
    "coded open lanes and off-puck support with role adjustment",
    "support choices %",
    200,
    "possessions",
    "off-puck route choice",
  ],
]);
section("skater", "Defense", [
  [
    "gapControl",
    "matched rush defence video",
    "entries denied %",
    100,
    "rushes",
    "defender closing distance",
  ],
  [
    "stickChecking",
    "coded poke attempts",
    "clean disruptions %",
    100,
    "pokes",
    "stick contact success",
  ],
  [
    "interception",
    "tracked reachable passes",
    "intercepted %",
    150,
    "passes",
    "passing lane interception",
  ],
  ["blocking", "tracked reachable shot lanes", "blocked %", 100, "lanes", "block timing"],
  ["netFront", "matched crease battles", "box-outs %", 100, "battles", "crease positioning"],
  [
    "defensiveAwareness",
    "coded switches and recoveries adjusted for system",
    "coverage maintained %",
    200,
    "sequences",
    "weak-side assignment choice",
  ],
]);
section("skater", "Physicals", [
  ["speed", "timed open-ice sprint tracking", "m/s", 30, "sprints", "maximum stride speed"],
  ["acceleration", "timed starts from rest", "m/s²", 30, "starts", "time to reach stride speed"],
  ["agility", "speed-matched changes of direction", "degrees/s", 60, "turns", "turn rate at speed"],
  [
    "endurance",
    "matched early and late shift tracking",
    "speed decay %",
    150,
    "paired shifts",
    "fatigue accrual",
  ],
  ["strength", "controlled force testing", "newtons", 5, "sessions", "contact resistance"],
  ["balance", "matched off-axis contacts", "upright %", 80, "contacts", "recovery from contact"],
]);
section("goalie", "Offense", [
  [
    "outlet",
    "coded breakout attempts under pressure",
    "completed %",
    100,
    "outlets",
    "outlet pass placement",
  ],
  [
    "puckHandling",
    "tracked dump-ins reached",
    "controlled %",
    100,
    "retrievals",
    "control behind net",
  ],
]);
section("goalie", "Defense", [
  [
    "stopping",
    "MoneyPuck.com 5v5 shots on goal and goals allowed",
    "save %",
    300,
    "shots faced",
    "overall save benchmark for validating component model only",
    "direct",
  ],
  ["glove", "tracked catchable glove-side shots", "caught %", 120, "shots", "glove interception"],
  [
    "blocker",
    "tracked blocker-side attempts on goal",
    "stopped %",
    120,
    "shots",
    "blocker reach timing",
  ],
  ["lowCoverage", "tracked low shots on goal", "stopped %", 200, "shots", "pad seal"],
  [
    "reboundControl",
    "tracked first saves and rebound destinations",
    "safe rebounds %",
    200,
    "saves",
    "deflection direction",
  ],
  [
    "positioning",
    "tracking relative to shot cone",
    "angle error degrees",
    200,
    "shots",
    "depth and angle before release",
  ],
  [
    "tracking",
    "matched screened shots",
    "puck located %",
    100,
    "screens",
    "response delay through traffic",
  ],
]);
section("goalie", "Physicals", [
  ["lateralSpeed", "timed crease pushes", "m/s", 80, "pushes", "lateral traversal time"],
  ["recovery", "timed resets after butterfly", "ms", 100, "resets", "time to regain stance"],
  [
    "endurance",
    "matched early and late lateral movement",
    "speed decay %",
    30,
    "paired games",
    "fatigue accrual",
  ],
]);
for (const scope of ["skater", "goalie"])
  section(scope, "Intangibles", [
    [
      "composure",
      "matched pressure and routine sequences",
      "error difference pp",
      100,
      "paired sequences",
      "temporary pressure response",
    ],
    [
      "learning",
      "dated fictional coaching outcomes",
      "retained adjustments %",
      12,
      "reviews",
      "response to coaching in development",
    ],
    [
      "leadership",
      "dated fictional mentorship outcomes",
      "supported goals met %",
      12,
      "reviews",
      "existing bounded morale response",
    ],
  ]);
export const catalogue = Object.freeze({ version, entries: Object.freeze(rows) });

// Closed version. Reject unknown keys, swapped scopes and silent changes to evidence requirements.
const index = new Map(rows.map((row) => [row.id, row]));
if (index.size !== rows.length) throw new Error("Duplicate catalogue ID");
export function validateCatalogue(value) {
  if (
    value?.version !== version ||
    Object.keys(value).length !== 2 ||
    !Array.isArray(value.entries) ||
    value.entries.length !== rows.length
  )
    return false;
  const seen = new Set();
  for (const row of value.entries) {
    const expected = index.get(row?.id);
    if (
      !expected ||
      seen.has(row.id) ||
      Object.keys(row).length !== Object.keys(expected).length ||
      !Object.keys(expected).every((k) => Object.hasOwn(row, k) && row[k] === expected[k])
    )
      return false;
    seen.add(row.id);
  }
  return true;
}

// Validate metadata only. Identity matching, permissions, dates, event quality and
// calibration are additional gates. This API cannot output a grade or a player.
export function reviewSample(input) {
  const row = index.get(input?.id);
  if (
    !row ||
    input.version !== version ||
    input.scope !== row.scope ||
    input.source !== row.source ||
    input.units !== row.units ||
    input.sample !== row.sample ||
    !Number.isSafeInteger(input.count) ||
    input.count < row.minimum ||
    row.evidence === "unsupported"
  )
    return null;
  return { evidence: row.evidence, uncertainty: row.uncertainty };
}
