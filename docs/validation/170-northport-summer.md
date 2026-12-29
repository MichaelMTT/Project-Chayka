# Northport season and summer (#170, #177)

Built main 661c5d659e295fde5561de1f25009638fdab4347 with Vite. Linux headless Chromium, 1280×720, fresh browser profile, no artwork, no user files. Original Project Chayka players, seed 13480653 read from the saved career. New career → Your own rules → Northport Aurora. Eight clubs, 28 games, four playoff clubs, best of three, two draft rounds. Default injuries and trade deadline on. All decisions and advances used the built game controls.

## Playthrough

- Oct 7, 2026. Roster → Affiliate → Call up Tyler MacInnis correctly stopped at 23 players. Contracts → Extensions → Negotiate signed Aiden Morrissey (LW) for five years at $4.72M starting after his current deal. Saved manually.
- Advanced through the deadline to Apr 18. Northport finished first in the East at 17–9–2. Saved, reloaded and continued. With two players unavailable the MacInnis recall succeeded. Advanced playoffs and won the final 2–1 against Ridge City, winning Game 3 by 4–3.
- Opened Draft from the recap, shortlisted a goalie and advanced to June 26. Saved at pick 8, reloaded and continued. The first seven selections and pick 8 remained intact. Opened Ryan Desrosiers and returned to the same button. Drafted him at 8 and Samuel Lachance at 16. Sign your picks → Offer entry-level deal signed Desrosiers at $1.05M for three years and left Lachance unsigned.
- July 1. Payroll showed the Morrissey extension at five years. Signed Ryan Carruthers for one year at $3.92M in Transactions → Free agents. Saved and reopened. Advanced to the Sep 19 rights warning, then one day into camp. The new prospect list appeared. No console or page errors observed.

## Confirmed display defect

Open Scouting → Prospects on July 1 after retaining unsigned picks. The empty list says the next class arrives at training camp. Expected no class grade. The header rated the June 26 class weak at the top even though the pool was empty. This persisted on reload. The class calculation includes draft rights during selection. After the market opens those remaining rights alone cannot describe a class.

The page now shows the grade only with a nonempty prospect board. On the rebuilt page the July 1 backup restored through Earlier copies showed the empty state alone, including after another save and reload. Unsigned picks still showed Lachance with rights through Sep 20, 2030. The camp save displayed the 2028 class report. The rendered-page regression in draftPage.test.cjs uses seed 5 and advances from a completed draft into free agency.

## Follow-up

Check the intended term of a June 26 entry-level signing. Desrosiers showed two years left on July 1 before his first regular season. No contract logic changed. The deadline passed during bulk advance, so a manual deadline deal remains untested. No supplied rosters, installed Windows build, live viewer, other resolutions or full visual audit in this scenario.
