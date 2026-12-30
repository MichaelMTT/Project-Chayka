# Overseas placements (#162)

Built on merged #254 at 8cdc673. This is an optional playing agreement with an NHL exit clause. It does not convert a local roster listing into a contract.

- Open the profile of your unsigned draft pick during training camp, September 20 through October 6. The player must be 18–20 with no first contract, prior domestic career lines or games for another team this season. The user can confirm one seeded offer. There is no CPU assignment or automatic acceptance.
- A version 1 placement on the existing player records the team and season. The eight fictional clubs play 42 games each with the existing background simulation. Anonymous teammates fill out the teams. No desktop roster files, new talent model, guaranteed starts, implied professional skill bonus or development modifier.
- The current rights holder can sign through the existing contract flow. A rights trade changes the holder. Renunciation makes the player free to sign elsewhere without ending the overseas stay. A domestic signing ends the stay immediately. Standard entry assignments, eligibility, salary and waiver rules still apply. No new domestic cap charge before signing. Foreign salary and transfer fees are outside this model.
- Next camp clears the placement before normal rights expiry. Unsigned players who remain eligible resume the normal prospect path. The world archive keeps the team and results under the same player ID. Existing retirement retention applies. The background league is visible only for active stays or a current league table.
- Saves without placements need no backfill. Reject unknown versions, mismatched season or club, conflicting domestic status or contract, and mismatched current game lines. Older builds do not understand this optional field. Use a current build for placement saves.

## Checks

```sh
node --test --test-concurrency=1 --test-reporter=spec tests/js/abroad.test.cjs tests/js/world.test.cjs tests/js/worldAffiliation.test.cjs tests/js/worldProgress.test.cjs tests/js/unsignedPicks.test.cjs tests/js/prospectLists.test.cjs
npm run build:game
npx --no-install electron tests/electron/abroad.cjs
```

The generated Electron fixture accepts a placement through the player view, reopens the stored career, advances the saved background competition directly to February, and verifies the club and GP on Statistics. This isolates the new behavior from an entire NHL simulation. Unit checks use the real market signing, trade, release and camp advance functions. Long-term economics, veteran moves, active NHL contract loans, CPU recruitment and integration with external rosters remain outside this first slice.
