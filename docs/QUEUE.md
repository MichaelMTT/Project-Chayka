# Development queue

Run `node scripts/queue.mjs` after fetching origin. It reads GitHub via gh and local commit subjects. Candidates still require a branch and ownership check. Dependencies require closed issues. Confirm the prerequisite actually landed before starting. For a blocked task record the missing evidence and continue with independent work.

Start with Saves. Run the durability baseline early and repeat before release. Treat each batch as a review boundary. Keep unrelated fixes separate. Hold requires a design decision. See [team plan](TEAM_PLAN.md) and [acceptance criteria](SESSION_CRITERIA.md).

| Issue | Batch | Requires | Focus |
| --- | --- | --- | --- |
| [#141](https://github.com/MichaelMTT/Project-Chayka/issues/141) | Saves | - | Integration · Reconcile tester market saves with M33 |
| [#142](https://github.com/MichaelMTT/Project-Chayka/issues/142) | Saves | 141 | M33 · Finish opening contracts and correct Home expirations |
| [#143](https://github.com/MichaelMTT/Project-Chayka/issues/143) | Season | - | M53 · Keep the owner review consistent with the new staff budget |
| [#144](https://github.com/MichaelMTT/Project-Chayka/issues/144) | Season | - | M54 · Stop rapid CPU retrades |
| [#145](https://github.com/MichaelMTT/Project-Chayka/issues/145) | Data | - | M51 · Verify opening pick owners and conditions |
| [#146](https://github.com/MichaelMTT/Project-Chayka/issues/146) | Data | - | M24 · Validate real minor-league rosters |
| [#147](https://github.com/MichaelMTT/Project-Chayka/issues/147) | Planning | - | M37 · Plan rosters and payroll across seasons |
| [#148](https://github.com/MichaelMTT/Project-Chayka/issues/148) | Planning | 147 | M38 · Give CPU clubs a competitive direction |
| [#149](https://github.com/MichaelMTT/Project-Chayka/issues/149) | Scouting | 148 | M39 · Make pro scouting affect decisions |
| [#150](https://github.com/MichaelMTT/Project-Chayka/issues/150) | Scouting | 147, 148, 149 | J32 · Connect existing draft boards to club needs |
| [#151](https://github.com/MichaelMTT/Project-Chayka/issues/151) | Affiliate | 141, 146 | M25 · Complete affiliate season and management |
| [#152](https://github.com/MichaelMTT/Project-Chayka/issues/152) | Medical | - | M47 · Support medical decisions and playing hurt |
| [#153](https://github.com/MichaelMTT/Project-Chayka/issues/153) | Promises | - | J28 · Verify promises across negotiations and roster moves |
| [#154](https://github.com/MichaelMTT/Project-Chayka/issues/154) | Coaching | - | M10 · Make coaches adapt during games |
| [#155](https://github.com/MichaelMTT/Project-Chayka/issues/155) | Coaching | 154 | M40 · Delegate management decisions within authority |
| [#156](https://github.com/MichaelMTT/Project-Chayka/issues/156) | Careers | 155 | M41 · Allow GM job changes |
| [#157](https://github.com/MichaelMTT/Project-Chayka/issues/157) | Careers | 156 | J30 · Carry relationships and history between jobs |
| [#158](https://github.com/MichaelMTT/Project-Chayka/issues/158) | Durability | - | M13 · Measure and bound long-career slowdown |
| [#159](https://github.com/MichaelMTT/Project-Chayka/issues/159) | Wording | - | M28 · Finish hockey wording |
| [#160](https://github.com/MichaelMTT/Project-Chayka/issues/160) | Engine | - | M9 · Make individual abilities visible on ice |
| [#161](https://github.com/MichaelMTT/Project-Chayka/issues/161) | Leagues | 146, 151, 158 | M14 · Define and add foreign professional leagues |
| [#162](https://github.com/MichaelMTT/Project-Chayka/issues/162) | Leagues | 161 | M15 · Support moves abroad and returns |
| [#163](https://github.com/MichaelMTT/Project-Chayka/issues/163) | Hold | - | M48 · Hold alternate timelines for design |
| [#164](https://github.com/MichaelMTT/Project-Chayka/issues/164) | Realism | - | Realism · Build a repeatable league realism report |
| [#165](https://github.com/MichaelMTT/Project-Chayka/issues/165) | Durability | - | Recovery · Exercise failed saves and backup restoration |
| [#166](https://github.com/MichaelMTT/Project-Chayka/issues/166) | Updates | - | Updates · Verify Windows install and update recovery |
| [#167](https://github.com/MichaelMTT/Project-Chayka/issues/167) | Distribution | - | Signing · Validate Windows signing before public distribution |
| [#168](https://github.com/MichaelMTT/Project-Chayka/issues/168) | Distribution | - | Assets · Review artwork and roster provenance |
| [#169](https://github.com/MichaelMTT/Project-Chayka/issues/169) | Viewer | - | Viewer · Check live coaching and replay edge cases |
| [#170](https://github.com/MichaelMTT/Project-Chayka/issues/170) | Playtest | - | Playtest · Run a full tester season and offseason |
| [#171](https://github.com/MichaelMTT/Project-Chayka/issues/171) | Design | - | Finance · Decide scope for CPU club finances |
| [#172](https://github.com/MichaelMTT/Project-Chayka/issues/172) | Export | - | Exports · Check roster export contract fidelity |
| [#1](https://github.com/MichaelMTT/Project-Chayka/issues/1) | Realism | - | BL-001 · Validate ratings and long-term player supply |
| [#176](https://github.com/MichaelMTT/Project-Chayka/issues/176) | Viewer | - | Playoffs · Show the series outcome and next step |
| [#177](https://github.com/MichaelMTT/Project-Chayka/issues/177) | Playtest | - | UI · [Audit screens and seasonal transitions](validation/ui-review.md) |
