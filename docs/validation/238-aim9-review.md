# Aim9 independent planning note, no model change

Keep ac8049e10cd79ccdbe43a3e16ebf92a30b2714c3 parked. All 18 means inside,
but the three failed 95% intervals exclude zero as well as extending outside
their allowed margins. Width alone cannot safely explain the result. This was
a whole-candidate vs stock test. Do not assign the entire scoring change to
the miss gate. Additional arm required to isolate it from profiled span8.

| Endpoint                             | Difference | Equivalence limit | Remaining room | Approximate clusters |
| ------------------------------------ | ---------: | ----------------: | -------------: | -------------------: |
| Goals per game                       |  -0.292969 |             0.300 |       0.007031 |               485315 |
| Snap goals per shot on net           |  -0.021433 |             0.030 |       0.008567 |                  649 |
| Rebound excess goals per shot on net |  -0.065195 |             0.080 |       0.014805 |                 1073 |

Sensitivity calculation only. Infer effective paired SD from the 256-league
pilot interval half-width times 16 / 1.97. At unchanged effect and variance,
ceil((2.802 SD / remaining room)^2) approximates 80% power to clear the
nearer bound for a single endpoint. Highly sensitive to a near-boundary
point estimate. No claim of joint power or calibrated player skills.

Conditional confirmation protocol, unrun: freeze aim9-6065f3cd0c0f96f9 and
span8-533291db50f32d0c, leagues 14000001 through 14524288 inclusive,
four opening games per league. Pair stock, unknown, neutral, profile and
a same-profile span8 control on each setup. Apply the original stock-profile
18 limits and both ordering gates, neutral vs missing exact, no seed
replacement, no interim decisions. Stream paired cluster totals, including
ratio denominators, and use two-sided 95% intervals with the same paired
finite league-level differences and standard errors as panel.mjs. Report profile vs span8 separately.
At 524288 leagues this would exceed ten million simulations. Do not run this
on the shared machine without separate resource review. A small rerun
would not be an adequately powered confirmation under the pilot difference.
