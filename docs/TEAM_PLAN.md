# Team plan: Michael and jsim19

Working paper for the two of us. It is not part of the packaged game. What was done up to 0.5.4: [history](archive/TEAM_PLAN_TO_0.5.4.md).

The work is cut into **focused sessions**. A session looks at one thing, makes it work, and checks what that thing touches. When it is done you merge it and publish a beta. **Nobody waits for the other.**

- Michael's sessions start with **M**: real players, the ice, and the clubs' decisions.
- jsim19's sessions start with **J**: abilities, development, staff and the draft.
- Sessions have no version number. The next beta number is given when something is published, so being ahead or behind changes nothing.

## Pipeline after beta.4

Michael has completed M1 through M7. The current release task adds optional GitHub sign-in and checks on startup. Jsim19 completed M8 faceoff plays in [#67](https://github.com/MichaelMTT/Project-Chayka/pull/67). M9 ability measurements are next on live 0.13.0. The ratings issue [BL-001](https://github.com/MichaelMTT/Project-Chayka/issues/1) still needs a fresh comparison.

Jsim19 has delivered J1 through J12 and M16. Six historical starts, era rules and the playoff Home correction landed after beta.4. Keep those changes in the next Windows candidate.

Before publishing, run Publish on main with publication off. Both packaged smoke runs must find the GitHub button without credentials. Test a private account on Windows against a newer published version, including disconnect, cancellation, relaunch and an existing career. Publish the indexed SHA256SUMS.txt and matching portable ZIP together. CI requests just four ZIP header bytes from the previous release to detect broken range support. Verify a changed file, an addition and a deletion. Keep the installer for first installs. Beta.4 users need one manual upgrade.

## What the examination of 0.5.4-beta.1 found

Measured on 2026-12-25. These are the reasons for the order below.

| Area | Finding | Session |
| --- | --- | --- |
| Real players | Each player's attributes lie close together: 2 points around his average, against 4 to 6 for invented players. Defenders shoot 83, like forwards. Invented ones shoot 73 | M1 |
| Scoring | 6.54 goals a game with real lineups, 6.11 with invented ones, 400 games each. Two more points for goalies gives 6.10. Attributes shaped by position give 6.28 | M1 |
| Abilities | They follow the best attribute. Because real players are flat, luck decides: 37 real defenders have Quick release, against 1 invented one | J2 |
| Real players | Ceilings and contracts of real players are made up | M2 |
| Development | Forwards and defenders grow and fade in the same way. Aged 18 to 20 they gain about 7 points in five years, spread evenly over all attributes. Only the user's club can choose a training focus | J3, J4 |
| Goalies | One attribute decides everything | J5 |
| Tactics | Seven options had no measurable effect in 300 pairs of games: 1-3-1 and Left wing lock in the neutral zone, Overload on offence and on the power play, Umbrella, Diamond, Aggressive penalty kill | M4 to M7 |
| Tactics | Drop pass costs 5 shots a game. Shoot on sight wins 10 more games of 100, so everybody should use it | M3, M5 |
| Clubs | Other clubs draw their tactics at random when the league is made and never change them | M10 |
| Abilities | What they do in a game has no measurement in `scripts/effects.mjs` | M9 |

The numbers for tactics are in `docs/validation/effects-0.7.0.json`. "No measurable" means smaller than the noise of 300 pairs, not proven to be zero.

## Sessions

Take your own list from top to bottom. A session that turns out too big is split, and the rest becomes a new one.

### Stage 1: the players are right

| Session | One question | Done when |
| --- | --- | --- |
| **M1** Attribute calculation | Do a real player's attributes describe the player? | Attributes within a player differ as much as for invented ones, defenders shoot worse than forwards, overall ratings stay, goals are within 0.2 of invented lineups over 800 games |
| **J1** Shortlist draft | Does the assistant draft who I listed? | Take available prospects in shortlist order, skipping those already picked. Fall back to scouts when the list runs out. Verify manual picks and other clubs still work |
| **J2** Ability assignment | Does each player have abilities that fit him? | Abilities follow position and strengths for real and invented players, the best have the most, a career still gives and takes them each year |
| **M2** Ceilings and contracts of real players | Is the first day believable? | Young stars have room to grow, veterans do not, every club is under the cap, and nobody is paid far from his rating |

### Stage 2: how they grow, and how they play

| Session | One question | Done when |
| --- | --- | --- |
| **J3** Development of forwards | Do centres, wingers and types of forward grow differently? | Skill, power and defensive forwards end up different, ice time and focus matter, other clubs choose a focus too, line targets hold for 30 seasons |
| **J4** Development of defenders | Do defenders take longer, and grow in their own way? | The same for offensive and defensive defenders, with a later peak if measured data supports it |
| **J5** Development of goalies | Can a goalie be late, streaky or a sure thing? | Starters and backups stay at their level for 30 seasons, and late starters exist |
| **J6** Ceilings and camp | Do some fail and some surprise, for a reason? | Late rounds give nearer 30% of roster places, the number of stars is level |
| **M3** Plays out of the own zone | Does every breakout and entry have a use? | Each option helps in one way and costs in another. Drop pass is worth choosing sometimes |
| **M4** Forecheck and neutral zone | Can I see and measure each system? | Every option changes something measurable, and players stand where the system says |
| **M5** Plays in the attacking zone | Do cycle, overload, net-front and point play look different? | The same, and no shooting choice is best for everyone |
| **M6** Power play | Do 1-3-1, Umbrella and Overload differ? | Different shots from different places, success near 19% |
| **M7** Penalty kill | Do Box, Diamond, Wedge and Aggressive differ? | The same, and shorthanded goals fall towards 0.13 a game |
| **M8** Faceoff plays | Can a won draw become a play? | Set plays after draws in all three zones, faceoff ratings and Faceoff ace matter. Done by jsim19: [measurements](validation/faceoffs.md) |
| **M9** Abilities on the ice | Does each of the 16 do what its text says? | A measured effect for each one, none so strong that it decides games |

### Stage 3: the people who decide

| Session | One question | Done when |
| --- | --- | --- |
| **J7** Coaches and staff | Is a better coach worth the money? | Each staff role has a measured effect, shown to the user |
| **J8** Scouting | Do more scouting days give better picks? | Ranges get narrower where scouts work, and true ratings never show |
| **J9** Draft classes | Do classes differ in strength and position? | Classes differ, and the long-term targets hold |
| **J10** Morale and form | Do players react to what I do? | Every reason shown can be caused and fixed by the user |
| **M10** Clubs' coaches | Do other clubs play to their strengths? | Tactics and lines fit the roster, and change after a bad spell or a new coach |
| **M11** Trades | Would a real manager say yes? | No repeatable way to win trades, clubs get no worse |
| **M12** Contracts and free agency | Do pay, length and clauses follow the player? | Payroll and buyouts stay in their ranges for 30 seasons |

### Stage 4: the world, 0.6 and later

| Session | One question |
| --- | --- |
| **M13** Long careers | What slows a 32-club career after 20 seasons? |
| **M14** Leagues abroad, then **M15** moving abroad | Can players leave and come back? |
| **J11** Pages for the leagues abroad, photos of coaches, flags in lists | Can everybody be opened, and does Back return? |
| **M16** Rules by era, then **J12** scenarios | Do today's rules give the same results as before? Both done by jsim19: [scenarios](HISTORICAL_SCENARIOS.md). M16 does not have to be done again |

### Joint checks

At the end of each stage, each of us plays the newest beta by hand: Michael a whole season with real lineups, jsim19 one with invented players and an older career. Write what you find as issues. A bug found here comes before the next session.

## Whose files

Only the owner changes a file. If you need something in a file of the other one, leave it out of the session and write it down as a session for them.

| Owner | Files in `src/renderer` |
| --- | --- |
| Michael | `engine/`, `sim/engine/`, `sim/match/`, and in `sim/franchise`: `art`, `localRatings`, `create`, `lines`, `clubs`, `market`, `negotiate`, `restricted`, `lift`, `office`, `world` |
| jsim19 | In `sim/franchise`: `abilities`, `growth`, `form`, `morale`, `condition`, `scouting`, `totals`, `subjects`, `agenda`. The pages Scouting, Draft, Staff, Inbox, Calendar |
| Both, small changes only | `season`, `scale`, `types`, `core`, `storage`, `upgrade`, `sim.css`. Add lines, do not rearrange |

In `scale.mts` jsim19 owns `growth`, `draft`, `classMix`, `prospect` and `gifts`. Michael owns the rest. The draft class itself is made in `create.mts`. In J6 and J9 jsim19 may change `makeClass` there.

## How a session works

1. **Start.** Fetch, and branch from the newest `main`: `<you>/<session>-<topic>`, such as `jsim19/J2-abilities`.
2. **Look.** Before changing anything, measure how it is now and write the numbers in the pull request. If nothing is wrong, say so and close the session.
3. **Fix that one thing.** Add a test that fails without the change.
4. **Check what it touches.** See the table below.
5. **Write it down.** Add one new file to `changes/`, as its [README](../changes/README.md) says. Do not edit `CHANGELOG.md`, the version or this plan.
6. **Check for release.** Commit, then run `node scripts/release-check.mjs`. Fix every FAIL.
7. **Open the pull request**, titled `J2: Ability assignment`. When its checks are green, merge it yourself. A change to a file of the other one needs their yes first.
8. **Publish**: `gh workflow run release.yml -f level=beta`. Then start the next session.

| If you changed | Also check |
| --- | --- |
| Attributes or overall | `node scripts/tunelab.mjs` with goals, lines from `scripts/leaguelab.mjs`, salaries, abilities |
| Development or ceilings | `node scripts/supplylab.mjs`, `scripts/starlab.mjs`, then `scripts/leaguelab.mjs` for 30 seasons |
| Abilities | Pay and trade value, which read them, and the player page |
| Plays or the engine | `node scripts/effects.mjs`, `scripts/tunelab.mjs`, and watch a game. Freeze the released version first |
| Trades, contracts or clubs | `node scripts/clublab.mjs`, `scripts/careerlab.mjs` |
| What a career stores | `upgrade.mts`, export and import, and a career of the last release |
| A page | `npm run smoke`, and look at it at 1024 pixels |

## Publishing, and being ahead or behind

Both of us may publish betas. Michael publishes final versions. The job tests `main` as it is at that moment, gives it the next number, builds it, plays the built game and only then publishes. If two are started together, the second waits and then counts and tests again.

`scripts/release-check.mjs` looks at:

| Check | Stops a release | What it prevents |
| --- | --- | --- |
| Your branch has everything on `main` | Yes | You were behind and would lose the other's work |
| There is a change note since the last release | Yes | An empty release |
| Asset inventory before and after packaging | Yes | An incomplete installer or portable ZIP |
| Types, tests, build and smoke test | Yes | A broken game |
| Careers of the last three releases open and play on | Yes | Lost careers |
| The engine plays as released, or has a new number with the old one kept | Yes | Recorded games that no longer replay |
| Your work together with each other open pull request | Warning | You are ahead and will break the other's unfinished work |

A warning names the pull request and the files or tests. Tell the other one. They merge `main` into their branch and solve it there.

- **Behind?** `git fetch`, then `git merge origin/main` on your branch, and run the check again.
- **Ahead?** Go on with your next session. Nothing has to be held back.
- **A bad beta?** Do not delete it. Fix it in a new session and publish the next number.

GitHub cannot enforce this in a free private repository. Nothing stops a merge with red checks except us.

Every Windows build includes the verified Chayka Assets folder. Run `npm run assets` after `npm ci` in a fresh development checkout. See [asset setup](ASSETS.md#your-own-pictures).

**Never commit** credentials or personal paths.

## Prompt for Michael, in Codex

```text
You are working with Michael on Project Chayka, a hockey management game.
Do one focused session.

Read AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md and docs/TEAM_PLAN.md on the
newest main. Take the first M session that has no pull request yet. Read the
skill in .claude/skills for its area.

Follow "How a session works" in docs/TEAM_PLAN.md, step by step. Look at one
thing only. Measure before and after with the same seeds. Change only
Michael's files. Say what you could not test.

If the smoke test cannot start inside the sandbox, run it outside, or leave it
to the pull request's checks and say so. Do not call it passed.

Run node scripts/release-check.mjs before the pull request. When the checks are
green, ask Michael before you merge and before you publish the beta.
Add files to Git by name, never with "git add -A".
```

## Prompt for jsim19, in Codex or Claude Code

```text
You are working with jsim19 on Project Chayka, a hockey management game.
Do one focused session.

Read AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md and docs/TEAM_PLAN.md on the
newest main. Take the first J session that has no pull request yet. Read the
skill in .claude/skills for its area.

Follow "How a session works" in docs/TEAM_PLAN.md, step by step. Look at one
thing only. Measure before and after with the same seeds. Change only
jsim19's files. Say what you could not test. Never wait for Michael.

Run node scripts/release-check.mjs before the pull request. When the checks are
green, ask jsim19 before you merge and before you publish the beta.
Add files to Git by name, never with "git add -A".

If Codex and Claude Code run at the same time, give each its own clone and its
own session. Look at the open pull requests first, so both do not take the same.
```
