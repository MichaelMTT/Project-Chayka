# Employment decisions and club access (#156, #157)

Base 12f169bb0 with fcfc8ff for the existing public and private trade history helpers. The current game has generated rival managers, staff contracts and owner trust. It has no GM vacancy or dismissal decision store. A head coach losing a staff post does not dismiss the GM.

## Preview contract

The pure planner is unused by live careers. Its proposed version 1 appointment list is a separate test input. It does not add a save field. Require the full #247 save slot and a matching GM identity. Keep guest, legacy coach and ambiguous pre-slot careers playable under their existing single-club rules pending explicit migration. A launch profile cannot establish authority.

The owner system must supply the current outstanding decision with its unique ID, issue date and appointment scope. Never accept an owner decision constructed by the UI. An offer needs separate explicit acceptance before or on expiry. A dismissal must come from the current club on its effective date. No cash, trust threshold, clock or RNG creates a decision here. Each accepted change appends an appointment. Dismissal appends a vacancy with no access. Even a same-day return requires a fresh request. Reports are detached copies restricted to the active club. Public history keeps the recorded exchange without notes or scouting.

## Required before live transitions

- Finish #155. Recheck appointment and role permissions on every command, including queued staff actions, inbox links, affiliate actions and private reads. Close stale screens and bind PastTrades.tsx to the guarded reader.
- Persist authoritative offers, decisions, vacancies and tenure boundaries atomically with league changes. Revalidate the pending decision at commit. Keep the outgoing club's owner choices, staffing authority, protected lists, negotiations, promises, reports and assistant queues with that club. Restore the destination's own state. A synthetic change of League.user alone cannot do this.
- Record the exact game boundary for #247 and distinguish same-day changes and divergent restores. Do not assign historic games or scouting credit to the newest job. Define the unemployed league representation and migrate older identities before enabling the UI.

## Verification

Run Node tests for employment, pastTrades and rivals. The 15 focused tests passed, including synthetic A to B to A, dismissal, failed stale requests, matching save and GM, private reports, protected picks and JSON reload. A focused strict TypeScript check of employment.mts passed. Full integration, real offer generation, career persistence and user navigation remain pending.
