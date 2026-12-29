# Roster contract transfer (#172)

Base 4091512. Run the focused checks with
`node --test --test-name-pattern="roster JSON|roster files:|roster file from|roster exports|CSV accepts" tests/js/rosterClauses.test.cjs tests/js/franchise.test.cjs tests/js/ratingScale.test.cjs tests/js/playerSize.test.cjs`.

The seed 3 eight-club test failed before the fix because the JSON
export dropped every clause. All five checks passed after the fix,
including the repository's generated 0.1 ratings fixture and CSV checks.
The JSON round trip goes through readRosterFile and leagueFromFile.
NMC, NTC and modified NTC survive. A clause starting next season stays
out. Import notes identify unknown clause kinds and terms over eight
years. The latter still use the existing eight-year limit.

In built Linux Electron 45.8.2 at 1024×768, use the disposable seed 5
short bracket with a modified clause blocking two clubs and movement.
Continue → Settings → Export rosters. The button passed a center-point
hit test before scrolling. Read the downloaded JSON through the same
import functions. The new career had M-NTC, size 2 and noMove true.
No renderer errors. The file chooser and Windows were not tested.

Version 2 has no blocked club identities. Import warns that permission
must be requested before trading a player with a modified clause.
CSV has no clause column. Roster files omit future clauses, extensions
and retained salary. A new career can adjust payroll to league limits.

For an existing Blue Line career, export the career in Blue Line Settings
and choose Import a career on Project Chayka's start screen. This is a
manual transfer. No Blue Line installation or user save was accessed.
