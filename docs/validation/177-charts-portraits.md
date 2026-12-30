# Player chart and portrait verification

The integration starts at #249 (`ce18c3b`). Compare the initial combined UI at `e4efeb3` with the typography change here. The chart uses unchanged rating inputs, vertex order and scale. Only its presentation changed.

## Reproduce

1. In a disposable career, open Trades, select Fit on an opposing skater, then open Full profile. Inspect the six labels and values in both views. In a tall window, select a skater on Roster or Lines & Systems to inspect the sidebar chart. Short cards can omit a whole chart when there is no room. Unscouted prospects still use the existing scouting view.
2. Set 1024 by 768 at 125% zoom. Check player name, country, overall, chart, position and ice time. Test an eligible save from Plays and use Space to expand Ability effect. Run `electron tests/electron/abilityUI.cjs` after the renderer build for the keyboard, profile, chart bounds, bench spacing and recording checks.
3. Compare the same fixture at 1280 by 720, 1440 by 900, 1920 by 1080, 2560 by 1080 and 2560 by 1440. At 2560 by 1600 check compact cards. The extra chart on the compact card requires sufficient vertical space.
4. Look at Home, Roster, Lines & Systems, Scouting & Draft, Stats and Trades in a short window. Small secondary labels remain in the dense tables. This pass targets the chart, lineup position details, profile facts, trade comparison and on-ice rows.

## Measurements

Native Windows Electron using a disposable Boston career with supplied artwork. Measured the first label and value in CSS pixels, accounting for the SVG scale before the change. All six captions stayed in bounds in the tested profile and trade layouts.

| Screen | Window | Before | After |
| --- | --- | --- | --- |
| Profile | 1024 by 768 at 125% | 6.7 / 8.6 | 14 / 17.2 |
| Profile | 1440 by 900 | 9.3 / 12 | 17.3 / 21.3 |
| Profile | 2560 by 1080 | 10.3 / 13.2 | 19 / 23.4 |
| Trade | 1024 by 768 at 125% | 12.5 / 16 | 15.6 / 19.2 |
| Trade | 1440 by 900 | 15.3 / 19.7 | 19.2 / 23.6 |
| Trade | 2560 by 1080 | 16.9 / 21.7 | 21.1 / 26 |

## Portrait checks

The isolated fix at `c9beea9` raised the supplied Lindholm photo from 39 to 96 pixels tall in a 99-pixel header at 1280 by 720. Asset files are unchanged. In the historical 0.25 playoff fixture the first goal card at 5012.1 showed Heikkinen, Hartwick and Bancroft. All three generated faces matched the on-ice thumbnails at 1024 by 768, 1440 by 900, 2560 by 1080 and 125% zoom at 1024. A failed photograph used a named sweater. The integration keeps both the immediate cached portrait and #249's resize repaint. The regression in `tests/js/eventPortraits.test.cjs` covers identity matching and the shared event families.

These checks used hidden windows and fixture saves. Packaged installer behavior and every historical career combination were outside this UI pass.
