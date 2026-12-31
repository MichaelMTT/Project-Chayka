# Unofficial local league preview

Run **Launch Unofficial.cmd** inside the staged folder. Choose **New career → Next → Unofficial local leagues → Start career** with the supplied 32 NHL rosters. Then open **League → Other leagues → Local leagues**. The checkbox starts off. It is a new-career setting and remains attached to that career after reload. The launcher uses a separate private-profile directory and references the local artwork folder. Keep the build, Electron runtime and source folder in place.

The regular browser stays on its earlier 12 complete background club lists. The opt-in browser adds three directory fields and six event or exhibition fields. NHL and AHL retain the career model. The other 21 fields are read-only. A new season rebuilds each selected field from the current local roster, league ID, team IDs, seed and date. The dates and schedules are synthetic. No external participant receives a career contract, development rating or signing rights. Career prospects still use the existing career development system. Players with matching career biographies are excluded from the read-only simulation. Anonymous open slots can contribute goals without creating named people.

|Field|Teams|Local player rows before exclusions|Evidence|
|---|---:|---:|---|
|NHL|32|760|Local input before opening adjustments|
|AHL|32|749|Local input before opening adjustments|
|OHL|20|548|Local|
|WHL|23|551|Local|
|QMJHL|18|375|Local|
|SHL|14|365|Local|
|Liiga|17|534|Local|
|HockeyAllsvenskan|14|326|Local|
|DEL|14|358|Local|
|Czech Extraliga|14|361|Local|
|ICE Hockey League|14|330|Local|
|Swiss National League|14|404|Local|
|ECHL|30|686|Local|
|PWHL|12|213|Local|
|NCAA men's Division I|62|0|Scoring directory only|
|USHL|16|0|Club directory only|
|Mestis|9|0|Club directory only|
|Champions Hockey League|5|116|Partial event sample|
|Spengler Cup|6|20|Partial event sample|
|IIHF World Junior Championship|10|99|Separate local sample, independent of the career event|
|IIHF World Championship|16|73|Partial event sample|
|IIHF Women's World Championship|14|330|Partial event sample|
|International|24|156|Exhibition group|

430 entries and 7,354 source listings include recurring clubs and countries. They are not unique people or a claim of verified current competition fields. See [identity and source limitations](league-sources.md). Alumni, fantasy, custom, All-Star and placeholder categories are excluded. A logo alone creates no team or competition.

## Staging and testing

After a game build, use a new directory outside source control. No network or image copy is required.

~~~text
node scripts/stage-unofficial.mjs <asset-root> <fresh-output-directory> <electron-executable>
electron tests/electron/unofficialLauncher.cjs <output-directory>/pack.json
electron tests/electron/unofficialLeagues.cjs <asset-root> <output-directory>
electron tests/electron/realLeagues.cjs <asset-root>
~~~

The launcher reads pack.json. The generated fields are an audit of the staged inputs. The browser uses the original current tables. To link an optional companion, place artwork.json beside pack.json with one directory property containing the local reference pack path. Its schema 1 coverage.json must identify the same artwork root, local-only rights and identical team and player SHA-256 values. The launcher verifies the NHL Metadata folder and seeds the private art preference on first launch. Never commit this folder, private screenshots, absolute paths, reports or metadata. Reviewed photo aliases require the separate artwork code. Changes to inputs require staging a new pack.

The native tests use disposable profiles. The opt-in test simulates a week, checks every team label, captures individual screenshots and compares all 21 standings after Continue. The staging check verifies season-end games and deterministic standings for each field. These checks do not verify real-world schedules, live data or image licences.

The December 31 check on baseline 4e202bd passed type checking, formatting, startup smoke and 1,224 JavaScript tests. A separate seed 47 run with the lab quick engine completed all background schedules by March 30. It reached September 26, 2027 and passed checkLeague after a JSON round trip with the opt-in retained. The native week and native reload used the built app. Full-season live-engine play was not tested.
