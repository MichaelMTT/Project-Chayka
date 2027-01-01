# Neutral skating sensitivity, laboratory only

Run `node --test tests/js/neutralStride238.test.cjs` with Node 24.
Use the 0.35.0 push with the upstream top speed, grip and fatigue inputs intact.
A missing or neutral probe returns stock. Reject mixed or unknown channels even at
zero. The neutral path through a complete 8089 command tape retains its fingerprint.

One normalized axis at a time on open ice. Test endpoints are fictional sensitivity
limits. They do not infer athlete grades or replace the skating engine.

| Controlled condition | Lower | Stock | Higher |
| --- | ---: | ---: | ---: |
| Straight speed in ft/s | 24.7 | 26.0 | 27.3 |
| Time to 14 ft/s in seconds | 0.9 | 0.8 | 0.7 |
| Heading change in degrees on one turn | 4.72 | 5.28 | 5.84 |

The turn keeps stock exit speed (16.99 ft/s). Speed only affects straight strides
near the cap. Acceleration only affects straight strides below 85% of the cap.
A turn rotates velocity without adding speed. The very narrow alignment condition
limits applicability to live routes. These probes establish isolated directionality
and exact neutral fallback. They do not test nonzero match balance or skating around
obstacles, model skating grades from evidence, or validate full-season outcomes.
Both X3 approaches stay outside this experiment.
