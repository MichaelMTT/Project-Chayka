# Match Centre review for Claude

Open this whole local worktree in Claude Code.

    C:\Users\Michael\Downloads\NHL 27\BlueLine-Match

The local branch is local/match-centre, based directly on v2.0.0 (e60c4bf). Keep the branch local. No upstream is configured. The existing Companion and JsimReview worktrees have separate changes and branches. A cloud-only session cannot see these local commits.

## Review a match

Open Watch Hockey.cmd or the built dist/Blue Line Match.html in a browser. Select Watch demo from the club picker for an unsaved game. In an existing career choose Watch match. The demo uses a fixed seed. Use the names toggle, Space on the page background, speed selector, chance and goal filters, play-by-play replays and scrubber. Record result only appears for a live career fixture at full time. The club schedule can replay recorded fixtures with stored tactics.

Run npm run match for local browser development or npm run standalone for the dedicated Electron window. The regular v2 setup and save picker also have a Standalone career button. These paths use different browser storage origins. Use Export career and Import career to move between them. Use npm ci on a new checkout. Generated dist files stay ignored.

## Code and verification

- src/renderer/career/standalone.mts owns the independent six-club schedule, tactics, generated contracts, line selection, game events, result validation and standings.
- playback.mts converts each possession into a timed segment and interpolates player and puck positions. Rink.tsx caches the ice canvas. Spectator.tsx drives the match clock, event feed and box score. Career.tsx owns persistence.
- npm run build builds both v2 and the offline page. node scripts/check-match.mjs checks offline script integrity and server-rendered React markup. npm run test:js runs the full JS suite, npm run test:match the focused subset.
- Check desktop animation, narrow layouts and offline save/reload manually. The authoring environment stopped Electron before window creation. Component rendering tests do not inspect live canvas pixels.

## Current limits

The viewer animates a precomputed original simulation. Passes and skating paths are interpolated around 10-second events. Player numbers are local roster indices. Shifts rotate automatically. Shootouts show the decider. Mid-game tactics, penalties and a physics simulation are future work. Replays require matching engine behaviour and saved tactics. Existing NHL 27 results lack tracking data and remain separate. No native saves or game assets are required.
