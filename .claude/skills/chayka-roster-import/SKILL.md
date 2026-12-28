---
name: chayka-roster-import
description: Use for roster files, CSV and offline opening contract or extension audits.
---

# Roster import

- `src/renderer/sim/franchise/importer.mts` reads roster files (format id `blue-line-roster`). Files of version 1 are converted to the ratings used since 0.2.0.
- Nothing is guessed. Unknown values stay out and a note says so. A bad record is reported with its name and the reason.
- Tests: `tests/js/franchise.test.cjs`, `ratingScale.test.cjs`.

## Audit the supplied opening roster

1. Choose a cutoff. Compare each active cap hit and remaining term separately from future deals. A later expiry is a lead only. Check affiliates and signing announcements too. Record missing matches, cash and two-way rates as gaps.
2. For a signed extension, keep the dated PuckPedia record and NHL or club announcement in openingExtensions2026.mts. Match the original local id and birth before birthday corrections, then verify the club. Stop on a conflicting term, post-cutoff date or duplicate. Do not overwrite the running deal.
3. Run node --test tests/js/m33Extensions.test.cjs tests/js/openingPayroll.test.cjs with synthetic identities. Check that an intentionally late date fails the evidence test in an isolated tree. Restore the true record and rerun. Check current and future cap charges, negotiation, buyout, reload and July 1 activation.
4. With the supplied data folder run node scripts/m33lab.mjs and node scripts/m26lab.mjs --supplied. The 89-row baseline is specific to December 2026, seed 26. For a new snapshot capture a fresh baseline before changing the rules.
