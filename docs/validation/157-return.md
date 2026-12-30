# Job change and reload checklist (#157)

Game revision 873289f. Run node --test tests/js/jobLegacy.test.cjs tests/js/jobTransfer.test.cjs tests/js/tenureCredit.test.cjs tests/js/careerBoardScope.test.cjs. The new fixture uses generated clubs, two synthetic summers and a checked JSON reload after each voluntary appointment. No production save or roster is needed.

- Former players. A retired skater linked to a scout keeps both identities and playing totals. The transferred skaters remain at their destination clubs. One recorded 12-game season line survives filing.
- Trades. The public exchange retains its participant IDs. The departing club's original scouting report and note are unavailable through the new club's report and edit APIs. On return after the review date, the original estimates and reason are intact, the note is locked and three goals plus four assists count once despite two follow-up passes.
- Rivals. The controlled club has no rival GM entry, the former club has one, the third executive remains consistent and the returning CPU club recovers its original identity. Repeat postseason series retain their results.
- History. The checked league preserves completed results on both moves. The companion tests cover title and draft credit, agent notes, owner trust, private reports, fresh staff permissions and the club filter.

The synthetic case verifies an existing player-to-staff link and controlled follow-up totals. The secondCareers and pastTrades suites exercise creation and report mechanics separately. Rival names and styles are deterministic club attributes, with no simulated executive mobility. The public exchange helper is data-level evidence. There is no new all-job trade browser. Unemployment and rehire remain outside the exercised path until M41 supports them.
