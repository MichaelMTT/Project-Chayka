# AHL employment in new and existing careers

## How to use it

Choose AHL, Roster, then AHL contracts. The panel separates NHL assignments, AHL-only employment, known annual pay, undisclosed salaries and available depth spots. Signing an eligible depth player puts the player on the affiliate immediately. The roster's NHL offer action opens normal contract negotiations. A rejected or blocked offer leaves the AHL deal in place. An accepted offer replaces it, reserves the NHL contract and applies normal payroll, roster, assignment and waiver checks.

The [league FAQ](https://theahl.com/faq) describes AHL standard contracts, professional tryouts and amateur tryouts. [Toronto's announcement for Alex Nylander](https://www.nhl.com/mapleleafs/news/maple-leafs-sign-alex-nylander-to-a-one-year-contract) illustrates separate AHL and NHL signings. An AHL standard contract alone grants no NHL recall or reserve rights. Existing temporary lineup fillers remain generic tryouts. The game does not model separate PTO or ATO terms, loans between AHL organizations, individual release clauses or a separate AHL bargaining process.

## Evidence and game assumptions

- [Opening data review](opening-dec30.md) lists the sources for two Providence, two Belleville, three Texas, seven Hamilton and eleven Hershey signings. The complete 2026 folder identity check must pass before these records are used. All 25 salaries are undisclosed. [Hamilton confirmed Matthew Highmore for two seasons](https://www.hamiltonhammers.com/news/detail/hamilton-hammers-sign-matthew-highmore-as-first-player-in-franchise-history). The remaining rows carry no imported end date. The simulation releases unconfirmed terms at the next summer market. The supplied roster is a December snapshot played on the new September calendar, not a historical September roster.
- Existing careers keep all contracts on migration to schema 18. A missing NHL salary, a depth assignment or a two-way pay rate never triggers reclassification. Of 245 original depth rows without NHL terms, 211 still lack enough information after removing 25 verified AHL deals, eight departures and one alias. The seed 47 supplied career uses 116 simulated depth contracts, unchanged by this feature. No reduction in the 211 remaining evidence gaps is claimed.
- AHL employment uses the affiliate roster. Known pay flows into the user organization's player cash expenses. Unknown pay is excluded and displayed separately. Annual AHL pay for generated hires is simulated at $80,000 plus $5,000 per overall point above 60, for eligible generated free agents aged 21 and up with overall at most 71. The game targets 30 affiliate depth players for new hires. This is a management choice. It never blocks NHL assignments and has no effect on how many players dress.
- AHL-only players cannot be called up. An accepted NHL offer may use eligible two-way terms. Assignment at signing is blocked when waiver history for an imported AHL player is unavailable. Subsequent moves use the game's existing waiver checks, including its age and service fallback for incomplete histories. Outside NHL reserve rights are not independently reconstructed.

## Lineup eligibility left for integration

The [2026–27 AHL preview](https://theahl.com/news/storylines-to-watch-in-2026-27) and [commissioner's notes](https://theahl.com/news/notes-from-scott-howsons-annual-media-conference) describe a game lineup restriction. The current model lacks reliable opening-night qualifying service in the NHL, AHL and elite European leagues for imported players. It also lacks complete CHL rights and transfer records. No historical eligibility rule or automatic junior return is added here.

Regression cases for a future rule with verified inputs:

- In 2026–27, accept 12 dressed skaters with at most 260 qualifying games each and six with more than 320 who were at least 25 on July 1. Ignore goaltenders. Reject a seventh over 260. Check a July 1 birthday against a July 2 birthday. Freeze service at opening night so a player reaching 261 in December does not change slots.
- Use [the NHL's explanation of the first-round exception](https://www.nhl.com/news/ahl-notebook-nhl-west-conference-top-new-prospects) to check an eligible 19-year-old CHL first-rounder such as Braeden Cootes. A 19-year-old's age alone cannot establish eligibility. Test other rounds and players outside the CHL separately.

Run the AHL employment, two-way, opening refresh and preseason tests in tests/js. The disposable Electron preseason test signs a player, opens an NHL offer, checks the four exhibitions and reloads the affiliate after the regular-season opener. The optional supplied folder is read locally without screenshots.
