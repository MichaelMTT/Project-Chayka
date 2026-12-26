# Power plays on live 0.11.0

Run from the project root with Node 24.

~~~sh
node scripts/powerPlayLab.mjs 1200 8 --out=docs/validation/power-play-0.11.0.json
~~~

Each of 1,200 league matchups runs once per home formation using the same game setup and seed. The lab keeps staff, lineups and opponent tactics intact. Matchup indices start at 1 and advance by 17. Official power-play goals divided by opportunities give conversion across all strengths. For shot locations, only home 5-on-4 shot and goal events with coordinates count, including blocked and missed attempts. The coordinates rotate each period so the home team attacks towards positive x.

| Formation | Goals / opportunities | Conversion | 5-on-4 attempts | Point | Inside | Right side |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1-3-1 | 726 / 3,422 | 21.2% | 10,277 | 16.3% | 34.6% | 52.3% |
| Umbrella | 670 / 3,427 | 19.6% | 10,146 | 21.9% | 31.1% | 52.9% |
| Overload | 686 / 3,419 | 20.1% | 9,521 | 15.7% | 36.8% | 76.8% |

The point covers x from 25 up to 50 feet, excluding 50. Inside starts at x = 65 within 15 feet of the centre line in the attacking direction. Right means positive y. These are separate measures and need not sum to 100%.

The samples distinguish the formations. Overall conversion was 20.3%, above the 19% target. The 1-3-1 needs monitoring. Overload uses fixed flank coordinates, so its right-side concentration is a design limitation. These rates do not prove one formation wins more games.
